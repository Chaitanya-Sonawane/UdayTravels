import { NextResponse } from 'next/server'
import { z } from 'zod'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import { checkDistributedRateLimit, getClientIp } from './rate-limit'
import { requireUser, type AuthResult } from './guard'
import { requireAdmin } from './admin-guard'
import { verifyDriverToken, type DriverDispatchPayload } from '@/lib/driver/driver-token'
import { verifyWebhookSignature } from '@/lib/payments/signature'
import { isProductionRuntime } from './env'
import { recordSecurityAudit } from './audit'
import { inspectRequestForThreat, isIpQuarantined } from '@/lib/security/barrier'
import { recordSecurityAlert } from './security-alerts'

export type GatewayAuthTier =
  | 'PUBLIC_READ'
  | 'PUBLIC_WRITE'
  | 'PUBLIC_STREAM'
  | 'PUBLIC_SCOPED'
  | 'USER'
  | 'DRIVER'
  | 'ADMIN'
  | 'ADMIN_OR_DRIVER'
  | 'WEBHOOK'
  | 'DEV_ONLY'

export interface GatewayRateLimitRule {
  bucket: string
  max: number
  windowMs: number
  keyBy?: 'ip' | 'actor' | 'ip+actor'
}

export interface GatewayPolicy<TBody = unknown, TQuery = unknown> {
  name: string
  auth: GatewayAuthTier
  rateLimit?: GatewayRateLimitRule
  maxBodyBytes?: number
  csrf?: boolean
  cacheControl?: 'no-store' | 'public-short' | 'stream' | 'none'
  bodySchema?: z.ZodType<TBody>
  querySchema?: z.ZodType<TQuery>
  auditAction?: string
}

export interface GatewayContext<TBody = unknown, TQuery = unknown, TParams = Record<string, string>> {
  requestId: string
  ip: string
  actorId?: string
  actorRole: 'anonymous' | 'user' | 'driver' | 'admin' | 'webhook'
  uid?: string
  userToken?: Extract<AuthResult, { success: true }>['token']
  adminId?: string
  driver?: DriverDispatchPayload
  rawBody?: string
  body: TBody
  query: TQuery
  params: TParams
}

const DEFAULT_MAX_BODY_BYTES = 512 * 1024 // 512 KB default API JSON ceiling
const SENSITIVE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

const ALLOWED_CORS_ORIGINS = [
  'https://uday-travels.vercel.app',
  'https://udaytravels.com',
  'https://www.udaytravels.com',
  'https://localhost',
  'capacitor://localhost',
]

function isAllowedBrowserOrigin(origin: string, reqUrl: string): boolean {
  try {
    const reqOrigin = new URL(reqUrl).origin
    if (origin === reqOrigin) return true
  } catch {
    // Ignore malformed request URL in mocked unit requests
  }
  if (!isProductionRuntime()) {
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      return true
    }
  }
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()
  const allowset = new Set([...ALLOWED_CORS_ORIGINS, ...extra, ...(appUrl ? [appUrl] : [])])
  return allowset.has(origin)
}

function attachGatewayHeaders(
  res: Response,
  params: {
    requestId: string
    policyName: string
    cacheMode: 'no-store' | 'public-short' | 'stream' | 'none'
  }
): Response {
  const headers = new Headers(res.headers)
  headers.set('X-Request-Id', params.requestId)
  headers.set('X-Gateway-Policy', params.policyName)
  headers.set('X-Content-Type-Options', 'nosniff')

  if (!headers.has('Cache-Control')) {
    if (params.cacheMode === 'no-store') {
      headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
      headers.set('Pragma', 'no-cache')
    } else if (params.cacheMode === 'public-short') {
      headers.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=30')
    }
  }

  return new NextResponse(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  })
}

function defaultCacheMode(auth: GatewayAuthTier, explicit?: GatewayPolicy['cacheControl']) {
  if (explicit) return explicit
  if (auth === 'PUBLIC_STREAM') return 'stream'
  if (auth === 'PUBLIC_READ') return 'none'
  return 'no-store'
}

/**
 * Central Server API Gateway wrapper enforcing environment locks, CSRF/origin checks,
 * payload limits, distributed rate limiting, RBAC/HMAC authentication, Zod validation,
 * normalized AppError responses, and security audit logging across all /api routes.
 */
export function withApiGateway<
  TBody = unknown,
  TQuery = unknown,
  TParams extends Record<string, string> = Record<string, string>,
>(
  policy: GatewayPolicy<TBody, TQuery>,
  handler: (args: {
    req: Request
    ctx: GatewayContext<TBody, TQuery, TParams>
  }) => Promise<Response> | Response
) {
  return async function gatewayHandler(
    req: Request,
    routeContext?: { params: Promise<TParams> }
  ): Promise<Response> {
    const requestId = req.headers.get('x-request-id') || crypto.randomUUID()
    const ip = getClientIp(req)
    const method = req.method.toUpperCase()
    const cacheMode = defaultCacheMode(policy.auth, policy.cacheControl)
    const maxBodyBytes = policy.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES

    const finalize = (res: Response) =>
      attachGatewayHeaders(res, {
        requestId,
        policyName: policy.name,
        cacheMode,
      })

    try {
    // 0. Perimeter IP Quarantine check (blocks auto-banned/admin-blocked IPs before touching handlers)
    const quarantined = isIpQuarantined(ip)
    if (quarantined) {
      void recordSecurityAlert({
        severity: 'HIGH',
        category: 'BARRIER_QUARANTINED',
        title: 'Quarantined IP Blocked by API Barrier',
        message: `Blocked IP (${quarantined.reason}) attempted ${method} on ${policy.name}`,
        route: policy.name,
        method,
        ip,
        statusCode: 403,
        blocked: true,
      })
      return finalize(
        NextResponse.json(
          {
            error: {
              code: 'SECURITY_BARRIER_BLOCKED',
              message: 'Access blocked by perimeter security barrier.',
            },
          },
          { status: 403 }
        )
      )
    }

    // 1. Environment lock: block dev/test-only routes in production
    if (policy.auth === 'DEV_ONLY' && isProductionRuntime()) {
      void recordSecurityAudit({
        requestId,
        route: policy.name,
        method,
        action: 'DEV_ONLY_BLOCKED',
        outcome: 'DENIED',
        status: 404,
        ip,
      })
      return finalize(
        NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Endpoint not available in production' } },
          { status: 404 }
        )
      )
    }

    // 2. Origin / CSRF defense for browser state-changing requests
    const csrfEnabled = policy.csrf ?? policy.auth !== 'WEBHOOK'
    if (csrfEnabled && SENSITIVE_METHODS.has(method)) {
      const origin = req.headers.get('origin')
      if (origin && !isAllowedBrowserOrigin(origin, req.url)) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'CSRF_ORIGIN_DENIED',
          outcome: 'DENIED',
          status: 403,
          ip,
          reason: origin,
        })
        return finalize(
          NextResponse.json(
            { error: { code: 'CSRF_FORBIDDEN', message: 'Cross-origin mutation denied by gateway' } },
            { status: 403 }
          )
        )
      }
      const secFetchSite = req.headers.get('sec-fetch-site')
      const hasBearer = Boolean(req.headers.get('authorization')?.startsWith('Bearer '))
      if (secFetchSite === 'cross-site' && !hasBearer) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'CSRF_SEC_FETCH_DENIED',
          outcome: 'DENIED',
          status: 403,
          ip,
        })
        return finalize(
          NextResponse.json(
            { error: { code: 'CSRF_FORBIDDEN', message: 'Cross-site request rejected by gateway' } },
            { status: 403 }
          )
        )
      }
    }

    // 3. Payload size check before touching heavy handlers or JSON parsing
    let rawBody: string | undefined
    if (SENSITIVE_METHODS.has(method)) {
      const contentLength = Number(req.headers.get('content-length') || 0)
      if (contentLength > maxBodyBytes) {
        return finalize(
          NextResponse.json(
            {
              error: {
                code: 'PAYLOAD_TOO_LARGE',
                message: `Request payload exceeds ${maxBodyBytes} byte limit`,
              },
            },
            { status: 413 }
          )
        )
      }

      try {
        // Clone so legacy handlers calling req.json()/req.text() directly continue working safely
        const text = await req.clone().text()
        if (Buffer.byteLength(text, 'utf8') > maxBodyBytes) {
          return finalize(
            NextResponse.json(
              {
                error: {
                  code: 'PAYLOAD_TOO_LARGE',
                  message: `Request payload exceeds ${maxBodyBytes} byte limit`,
                },
              },
              { status: 413 }
            )
          )
        }
        rawBody = text
      } catch {
        // Non-readable or empty body stream
      }
    }

    // 3.5 Perimeter Threat Inspection (header spoofing, injection payloads, scanner probes)
    const detectedThreat = inspectRequestForThreat(req, rawBody)
    if (detectedThreat) {
      void recordSecurityAlert({
        severity: detectedThreat.severity,
        category: detectedThreat.category,
        title: detectedThreat.title,
        message: detectedThreat.reason,
        route: policy.name,
        method,
        ip,
        userAgent: detectedThreat.userAgent,
        statusCode: 403,
        blocked: true,
        quarantineImmediately: detectedThreat.quarantineImmediately,
      })
      return finalize(
        NextResponse.json(
          {
            error: {
              code: 'SECURITY_BARRIER_BLOCKED',
              message: 'Request blocked by security barrier.',
            },
          },
          { status: 403 }
        )
      )
    }

    // 4. Pre-auth IP rate limit check (protects auth/admin/public routes from brute-force)
    if (policy.rateLimit && (policy.rateLimit.keyBy ?? 'ip') === 'ip') {
      const rl = await checkDistributedRateLimit({
        key: `gw:${policy.rateLimit.bucket}:${ip}`,
        max: policy.rateLimit.max,
        windowMs: policy.rateLimit.windowMs,
      })
      if (!rl.allowed) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'RATE_LIMITED',
          outcome: 'DENIED',
          status: 429,
          ip,
        })
        return finalize(rl.response)
      }
    }

    // 5. Authentication & RBAC tier resolution
    let actorId: string | undefined
    let actorRole: GatewayContext['actorRole'] = 'anonymous'
    let uid: string | undefined
    let userToken: GatewayContext['userToken']
    let adminId: string | undefined
    let driver: DriverDispatchPayload | undefined

    if (policy.auth === 'USER') {
      const auth = await requireUser(req)
      if (!auth.success) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'USER_AUTH_FAILED',
          outcome: 'DENIED',
          status: auth.response.status,
          ip,
        })
        return finalize(auth.response)
      }
      uid = auth.uid
      userToken = auth.token
      actorId = auth.uid
      actorRole = 'user'
    } else if (policy.auth === 'ADMIN') {
      const adminAuth = await requireAdmin(req)
      if (!adminAuth.success) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'ADMIN_AUTH_FAILED',
          outcome: 'DENIED',
          status: adminAuth.response.status,
          ip,
        })
        return finalize(adminAuth.response)
      }
      adminId = adminAuth.adminId || 'admin_panel'
      actorId = adminId
      actorRole = 'admin'
    } else if (policy.auth === 'DRIVER') {
      const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
      const headerToken = req.headers.get('x-driver-token')?.trim()
      const urlToken = new URL(req.url, 'http://localhost').searchParams.get('token')?.trim()
      let bodyToken = ''
      if (!bearer && !headerToken && !urlToken && rawBody) {
        try {
          const parsedJson = JSON.parse(rawBody)
          if (typeof parsedJson?.token === 'string') bodyToken = parsedJson.token.trim()
        } catch {}
      }
      const driverToken = headerToken || bearer || urlToken || bodyToken || ''
      const payload = verifyDriverToken(driverToken)
      if (!payload) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'DRIVER_AUTH_FAILED',
          outcome: 'DENIED',
          status: 401,
          ip,
        })
        return finalize(
          NextResponse.json(
            { error: { code: 'UNAUTHORIZED_DRIVER', message: 'Valid Admin-issued driver link required.' } },
            { status: 401 }
          )
        )
      }
      driver = payload
      actorId = `driver:${payload.tripId}`
      actorRole = 'driver'
    } else if (policy.auth === 'ADMIN_OR_DRIVER') {
      const driverToken = req.headers.get('x-driver-token')?.trim()
      const payload = driverToken ? verifyDriverToken(driverToken) : null
      if (payload) {
        driver = payload
        actorId = `driver:${payload.tripId}`
        actorRole = 'driver'
      } else {
        const adminAuth = await requireAdmin(req)
        if (!adminAuth.success) {
          void recordSecurityAudit({
            requestId,
            route: policy.name,
            method,
            action: 'ADMIN_OR_DRIVER_AUTH_FAILED',
            outcome: 'DENIED',
            status: adminAuth.response.status,
            ip,
          })
          return finalize(adminAuth.response)
        }
        adminId = adminAuth.adminId || 'admin_panel'
        actorId = adminId
        actorRole = 'admin'
      }
    } else if (policy.auth === 'WEBHOOK') {
      const signature = req.headers.get('x-razorpay-signature')?.trim() || ''
      const bodyStr = rawBody ?? ''
      const isDevMock =
        !isProductionRuntime() && signature.includes('mock_webhook_signature')
      if (!signature || (!isDevMock && !verifyWebhookSignature({ rawBody: bodyStr, signature }))) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'WEBHOOK_SIGNATURE_FAILED',
          outcome: 'DENIED',
          status: 400,
          ip,
        })
        return finalize(
          NextResponse.json(
            { error: { code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature' } },
            { status: 400 }
          )
        )
      }
      actorId = 'razorpay_webhook'
      actorRole = 'webhook'
    }

    // 6. Actor-scoped rate limit check (when keyBy includes 'actor')
    if (policy.rateLimit && policy.rateLimit.keyBy && policy.rateLimit.keyBy !== 'ip') {
      const key =
        policy.rateLimit.keyBy === 'actor'
          ? `gw:${policy.rateLimit.bucket}:${actorId || ip}`
          : `gw:${policy.rateLimit.bucket}:${ip}:${actorId || 'anon'}`
      const rl = await checkDistributedRateLimit({
        key,
        max: policy.rateLimit.max,
        windowMs: policy.rateLimit.windowMs,
      })
      if (!rl.allowed) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: 'RATE_LIMITED_ACTOR',
          outcome: 'DENIED',
          status: 429,
          actorId,
          actorRole,
          ip,
        })
        return finalize(rl.response)
      }
    }

    // 7. Optional Zod query & body validation
    let parsedQuery = undefined as unknown as TQuery
    if (policy.querySchema) {
      const url = new URL(req.url, 'http://localhost')
      const rawQuery = Object.fromEntries(url.searchParams.entries())
      const qResult = policy.querySchema.safeParse(rawQuery)
      if (!qResult.success) {
        return finalize(
          NextResponse.json(
            {
              error: {
                code: 'INVALID_INPUT',
                message: qResult.error.issues.map((i) => i.message).join(', '),
              },
            },
            { status: 400 }
          )
        )
      }
      parsedQuery = qResult.data
    }

    let parsedBody = undefined as unknown as TBody
    if (policy.bodySchema) {
      let jsonCandidate: unknown
      try {
        jsonCandidate = rawBody ? JSON.parse(rawBody) : {}
      } catch {
        return finalize(
          NextResponse.json(
            { error: { code: 'INVALID_INPUT', message: 'Malformed JSON payload' } },
            { status: 400 }
          )
        )
      }
      const bResult = policy.bodySchema.safeParse(jsonCandidate)
      if (!bResult.success) {
        return finalize(
          NextResponse.json(
            {
              error: {
                code: 'INVALID_INPUT',
                message: bResult.error.issues.map((i) => i.message).join(', '),
              },
            },
            { status: 400 }
          )
        )
      }
      parsedBody = bResult.data
    }

      const resolvedParams = routeContext?.params ? await routeContext.params : ({} as TParams)

      const res = await handler({
        req,
        ctx: {
          requestId,
          ip,
          actorId,
          actorRole,
          uid,
          userToken,
          adminId,
          driver,
          rawBody,
          body: parsedBody,
          query: parsedQuery,
          params: resolvedParams,
        },
      })

      if (policy.auditAction || (policy.auth === 'ADMIN' && SENSITIVE_METHODS.has(method))) {
        void recordSecurityAudit({
          requestId,
          route: policy.name,
          method,
          action: policy.auditAction || `${policy.name}:${method}`,
          outcome: res.status >= 400 ? 'DENIED' : 'ALLOWED',
          status: res.status,
          actorId,
          actorRole,
          ip,
        })
      }

      return finalize(res)
    } catch (err: unknown) {
      const appErr = AppError.fromUnknown(err)
      void recordSecurityAudit({
        requestId,
        route: policy.name,
        method,
        action: policy.auditAction || `${policy.name}:${method}`,
        outcome: 'ERROR',
        status: appErr.statusCode,
        actorId: undefined,
        actorRole: 'anonymous',
        ip,
        reason: appErr.message,
      })

      if (isProductionRuntime() && appErr.statusCode >= 500) {
        return finalize(
          new AppError(ErrorCodes.INTERNAL_ERROR, 'An unexpected internal error occurred').toResponse()
        )
      }
      return finalize(appErr.toResponse())
    }
  }
}
