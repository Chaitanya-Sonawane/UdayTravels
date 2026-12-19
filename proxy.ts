import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { verifyLocalSessionToken, safeConstantTimeEqual } from '@/lib/auth/password'
import { getExpectedAdminToken, isValidAdminSecret } from '@/lib/server/admin-guard'
import { verifyDriverToken } from '@/lib/driver/driver-token'
import {
  extractBarrierClientIp,
  inspectRequestForThreat,
  isIpQuarantined,
} from '@/lib/security/barrier'
import { recordSecurityAlert } from '@/lib/server/security-alerts'

const MAX_API_BODY_BYTES = 1024 * 1024 // 1 MB ceiling for API requests

const DEFAULT_ALLOWED_ORIGINS = [
  'https://uday-travels.vercel.app',
  'https://udaytravels.com',
  'https://www.udaytravels.com',
  'https://localhost',
  'capacitor://localhost',
]

const SPOOFABLE_INTERNAL_HEADERS = [
  'x-uid',
  'x-admin-id',
  'x-user-role',
  'x-actor-id',
  'x-gateway-verified',
]

const NO_STORE_API_PREFIXES = [
  '/api/admin/',
  '/api/account',
  '/api/wallet',
  '/api/payments/',
  '/api/driver/',
  '/api/bookings',
  '/api/tickets/',
  '/api/auth/session',
]

const USER_PROTECTED_PAGE_PREFIXES = [
  '/bookings',
  '/wallet',
  '/profile',
  '/passengers',
  '/seats',
  '/booking',
  '/review',
  '/payment',
]

function isOriginAllowed(origin: string | null, req: NextRequest): boolean {
  if (!origin) return true // Same-origin navigations / curl / server-to-server webhooks
  if (origin === req.nextUrl.origin) return true

  if (process.env.NODE_ENV !== 'production') {
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      return true
    }
  }

  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()
  const allowlist = new Set([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...configured,
    ...(appUrl ? [appUrl] : []),
  ])

  return allowlist.has(origin)
}

function hasValidUserSessionCookie(request: NextRequest): boolean {
  try {
    const sessionCookie = request.cookies.get('uday_session')?.value?.trim()
    if (sessionCookie && verifyLocalSessionToken(sessionCookie)) {
      return true
    }
    const fallbackCookie = request.cookies.get('uday_auth_token')?.value?.trim()
    if (fallbackCookie && verifyLocalSessionToken(fallbackCookie)) {
      return true
    }
  } catch {
    return false
  }
  return false
}

function hasValidAdminSessionCookie(request: NextRequest): boolean {
  try {
    const adminCookie = request.cookies.get('uday_admin_token')?.value?.trim()
    if (!adminCookie) return false
    const expected = getExpectedAdminToken()
    return safeConstantTimeEqual(adminCookie, expected) || isValidAdminSecret(adminCookie)
  } catch {
    return false
  }
}

function applySecurityHeaders(response: NextResponse, noStore = false): NextResponse {
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('X-Security-Barrier', 'active')
  if (noStore) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
  }
  return response
}

function redirectToLogin(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  const hadStaleSession = Boolean(
    request.cookies.get('uday_session')?.value?.trim() ||
      request.cookies.get('uday_auth_token')?.value?.trim()
  )
  const loginUrl = new URL('/login', request.url)
  loginUrl.searchParams.set('redirect', `${pathname}${search}`)
  if (hadStaleSession) {
    loginUrl.searchParams.set('reauth', '1')
  }
  const res = applySecurityHeaders(NextResponse.redirect(loginUrl), true)
  if (hadStaleSession) {
    res.cookies.set('uday_session', '', { path: '/', maxAge: 0, httpOnly: true, sameSite: 'lax' })
    res.cookies.set('uday_auth_token', '', { path: '/', maxAge: 0, sameSite: 'lax' })
  }
  return res
}

function buildBarrierBlockedResponse(isApi: boolean, reason: string): NextResponse {
  if (isApi) {
    return applySecurityHeaders(
      NextResponse.json(
        {
          error: {
            code: 'SECURITY_BARRIER_BLOCKED',
            message: 'Access blocked by perimeter security barrier.',
            reason,
          },
        },
        { status: 403 }
      ),
      true
    )
  }
  return applySecurityHeaders(
    new NextResponse('Forbidden: Blocked by Uday Travels Security Barrier', { status: 403 }),
    true
  )
}

export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl
  const isProd = process.env.NODE_ENV === 'production'
  const ip = extractBarrierClientIp(request)
  const isApiPath = pathname.startsWith('/api/')
  const isAdminSession = hasValidAdminSessionCookie(request)

  // 0. Perimeter Security Barrier: Block quarantined attacker IPs & inspect external threats BEFORE touching the system
  // Allow authenticated Admins on /admin and /api/admin/security-alerts so an admin can inspect & unblock IPs cleanly
  const isAdminManagementPath =
    isAdminSession && (pathname.startsWith('/admin') || pathname.startsWith('/api/admin/'))

  if (!isAdminManagementPath) {
    const quarantined = isIpQuarantined(ip)
    if (quarantined) {
      void recordSecurityAlert({
        severity: 'HIGH',
        category: 'BARRIER_QUARANTINED',
        title: 'Quarantined IP Stopped at Security Barrier',
        message: `Blocked IP attempted ${request.method} "${pathname}" (${quarantined.reason})`,
        route: pathname,
        method: request.method.toUpperCase(),
        ip,
        userAgent: (request.headers.get('user-agent') || '').slice(0, 200),
        statusCode: 403,
        blocked: true,
      })
      return buildBarrierBlockedResponse(isApiPath, quarantined.reason)
    }

    const threat = inspectRequestForThreat(request)
    if (threat) {
      void recordSecurityAlert({
        severity: threat.severity,
        category: threat.category,
        title: threat.title,
        message: threat.reason,
        route: threat.path,
        method: threat.method,
        ip: threat.ip,
        userAgent: threat.userAgent,
        statusCode: 403,
        blocked: true,
        quarantineImmediately: threat.quarantineImmediately,
      })
      return buildBarrierBlockedResponse(isApiPath, threat.reason)
    }
  }

  // 1. Minimize attack surface: block debug/test routes & standalone payment test APIs in production
  if (
    isProd &&
    (pathname.startsWith('/razorpay-test') ||
      pathname.startsWith('/api/create-order') ||
      pathname.startsWith('/api/verify-payment'))
  ) {
    void recordSecurityAlert({
      severity: 'MEDIUM',
      category: 'DEV_ROUTE_PROBE',
      title: 'Blocked Probe to Production-Disabled Test Route',
      message: `External request tried to access disabled endpoint "${pathname}"`,
      route: pathname,
      method: request.method.toUpperCase(),
      ip,
      userAgent: (request.headers.get('user-agent') || '').slice(0, 200),
      statusCode: 404,
      blocked: true,
    })
    return new NextResponse('Not Found', { status: 404 })
  }

  // 2. Request size guard & strict CORS enforcement for /api/*
  if (isApiPath) {
    const contentLength = Number(request.headers.get('content-length') || 0)
    if (contentLength > MAX_API_BODY_BYTES) {
      return NextResponse.json(
        { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds 1 MB limit' } },
        { status: 413 }
      )
    }

    const origin = request.headers.get('origin')
    if (origin && !isOriginAllowed(origin, request)) {
      void recordSecurityAlert({
        severity: 'HIGH',
        category: 'CSRF_VIOLATION',
        title: 'Disallowed External Origin Blocked by API Barrier',
        message: `Blocked origin "${origin}" on ${pathname}`,
        route: pathname,
        method: request.method.toUpperCase(),
        ip,
        userAgent: (request.headers.get('user-agent') || '').slice(0, 200),
        statusCode: 403,
        blocked: true,
      })
      return NextResponse.json(
        { error: { code: 'CORS_FORBIDDEN', message: 'Origin not allowed' } },
        { status: 403 }
      )
    }

    if (request.method === 'OPTIONS') {
      const preflight = new NextResponse(null, { status: 204 })
      if (origin) {
        preflight.headers.set('Access-Control-Allow-Origin', origin)
        preflight.headers.set('Access-Control-Allow-Credentials', 'true')
        preflight.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS')
        preflight.headers.set(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Firebase-AppCheck, X-Driver-Token'
        )
        preflight.headers.set('Vary', 'Origin')
      }
      return preflight
    }

    const requestId = request.headers.get('x-request-id') || crypto.randomUUID()
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-request-id', requestId)
    for (const h of SPOOFABLE_INTERNAL_HEADERS) {
      requestHeaders.delete(h)
    }

    const response = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    })
    response.headers.set('X-Request-Id', requestId)
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('X-Security-Barrier', 'active')

    if (NO_STORE_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
      response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
    }

    if (origin && isOriginAllowed(origin, request)) {
      response.headers.set('Access-Control-Allow-Origin', origin)
      response.headers.set('Access-Control-Allow-Credentials', 'true')
      response.headers.set('Vary', 'Origin')
    }

    return response
  }

  // 3. Enforce strict server-side login & link-tampering protection across protected pages
  const appClient = request.headers.get('x-app-client')?.toLowerCase().trim()
  if (appClient === 'uday-customer' && (pathname.startsWith('/admin') || pathname.startsWith('/driver'))) {
    return applySecurityHeaders(NextResponse.redirect(new URL('/', request.url)), true)
  }
  if (appClient === 'uday-driver' && pathname.startsWith('/admin')) {
    return applySecurityHeaders(NextResponse.redirect(new URL('/driver', request.url)), true)
  }

  const isAdmin = isAdminSession
  const isUser = isAdmin || hasValidUserSessionCookie(request)

  if (pathname.startsWith('/razorpay-test')) {
    if (!isAdmin) {
      return applySecurityHeaders(NextResponse.redirect(new URL('/admin', request.url)), true)
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  if (pathname.startsWith('/driver/')) {
    const token = pathname.slice('/driver/'.length).split('/')[0]
    let validDriverToken = false
    try {
      validDriverToken = Boolean(token && verifyDriverToken(decodeURIComponent(token)))
    } catch {
      validDriverToken = false
    }
    if (!isAdmin && !validDriverToken) {
      void recordSecurityAlert({
        severity: 'HIGH',
        category: 'DRIVER_PROBE',
        title: 'Invalid Driver Portal Direct Link Blocked',
        message: `Unauthorized attempt to open ${pathname}`,
        route: pathname,
        method: request.method.toUpperCase(),
        ip,
        statusCode: 307,
        blocked: true,
      })
      return applySecurityHeaders(NextResponse.redirect(new URL('/driver', request.url)), true)
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  if (
    USER_PROTECTED_PAGE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
  ) {
    if (!isUser) {
      return redirectToLogin(request)
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  if (pathname.startsWith('/ticket/')) {
    const hasScopedToken = Boolean(searchParams.get('token')?.trim() && searchParams.get('token')!.trim().length >= 8)
    const mobileDigits = (searchParams.get('mobile') || '').replace(/\D/g, '')
    const hasScopedMobile = mobileDigits.length >= 10
    const isCancelSubroute = pathname.endsWith('/cancel')
    const allowedTicketView = isUser || hasScopedToken || (!isCancelSubroute && hasScopedMobile)

    if (!allowedTicketView) {
      return redirectToLogin(request)
    }
    return applySecurityHeaders(NextResponse.next(), true)
  }

  return applySecurityHeaders(NextResponse.next(), true)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|images/|icons/|manifest\\.webmanifest|sw\\.js|\\.well-known/).*)',
  ],
}
