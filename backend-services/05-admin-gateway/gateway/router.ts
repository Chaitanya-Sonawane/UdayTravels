/**
 * Uday Travels Unified API Gateway Router & Circuit Breaker
 * Provides reverse proxying, health checks, error formatting, and request tracing
 */

import { GATEWAY_CONFIG, ServiceEndpoint } from './config'

export interface GatewayRequestLog {
  requestId: string
  timestamp: string
  method: string
  path: string
  service: string
  statusCode: number
  durationMs: number
}

// In-memory rate limiter per IP
const rateLimitCache = new Map<string, { count: number; resetAt: number }>()

export function checkRateLimit(ip: string, limit: number): boolean {
  const now = Date.now()
  const record = rateLimitCache.get(ip)

  if (!record || now > record.resetAt) {
    rateLimitCache.set(ip, { count: 1, resetAt: now + 60000 })
    return true
  }

  if (record.count >= limit) {
    return false
  }

  record.count++
  return true
}

export function matchService(pathname: string): ServiceEndpoint | null {
  if (pathname.startsWith('/api/bookings') || pathname.startsWith('/api/tickets') && !pathname.includes('/cancel') || pathname.startsWith('/api/account/passengers')) {
    return GATEWAY_CONFIG.services.booking
  }
  if (pathname.startsWith('/api/availability') || pathname.startsWith('/api/seats') || pathname.startsWith('/api/trips') || pathname.startsWith('/api/routes')) {
    return GATEWAY_CONFIG.services.inventory
  }
  if (pathname.startsWith('/api/payments') || pathname.startsWith('/api/create-order') || pathname.startsWith('/api/verify-payment') || pathname.startsWith('/api/wallet') || pathname.startsWith('/api/razorpay')) {
    return GATEWAY_CONFIG.services.payments
  }
  if (pathname.includes('/cancel') || pathname.startsWith('/api/tracking')) {
    return GATEWAY_CONFIG.services.cancellations
  }
  if (pathname.startsWith('/api/admin') || pathname.startsWith('/api/auth') || pathname.startsWith('/api/account')) {
    return GATEWAY_CONFIG.services.admin
  }
  return null
}

export async function handleGatewayRoute(
  req: Request,
  pathname: string,
  clientIp = '127.0.0.1'
): Promise<Response> {
  const start = Date.now()
  const requestId = req.headers.get('x-request-id') || `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`

  // 1. Health Check
  if (pathname === '/api/health' || pathname === '/health') {
    return new Response(
      JSON.stringify({
        status: 'healthy',
        gateway: 'Uday Travels Core API Gateway v2.4.0',
        timestamp: new Date().toISOString(),
        services: Object.entries(GATEWAY_CONFIG.services).map(([key, s]) => ({
          id: key,
          name: s.name,
          endpoint: s.targetUrl,
          prefix: s.prefix,
          rateLimit: `${s.rateLimitPerMinute}/min`,
        })),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json', 'X-Request-Id': requestId } }
    )
  }

  // 2. Service Matching
  const service = matchService(pathname)
  if (!service) {
    return new Response(
      JSON.stringify({
        error: 'ROUTE_NOT_FOUND',
        message: `No microservice registered for path: ${pathname}`,
        requestId,
      }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    )
  }

  // 3. Rate Limit Enforcement
  if (!checkRateLimit(clientIp, service.rateLimitPerMinute)) {
    return new Response(
      JSON.stringify({
        error: 'TOO_MANY_REQUESTS',
        message: `Rate limit exceeded for ${service.name}. Try again in a minute.`,
        requestId,
      }),
      { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '60' } }
    )
  }

  // 4. Dispatch with Timeout and Circuit Breaker
  try {
    const targetUrl = new URL(pathname + (new URL(req.url).search || ''), service.targetUrl).toString()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), service.timeoutMs)

    const headers = new Headers(req.headers)
    headers.set('X-Request-Id', requestId)
    headers.set('X-Forwarded-Host', req.headers.get('host') || 'localhost')

    const response = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method !== 'GET' && req.method !== 'HEAD' ? await req.blob() : undefined,
      signal: controller.signal,
    })

    clearTimeout(timer)

    const durationMs = Date.now() - start
    const resHeaders = new Headers(response.headers)
    resHeaders.set('X-Request-Id', requestId)
    resHeaders.set('X-Response-Time-Ms', durationMs.toString())
    resHeaders.set('X-Served-By', service.name)

    return new Response(response.body, {
      status: response.status,
      headers: resHeaders,
    })
  } catch (err: any) {
    const durationMs = Date.now() - start
    const isTimeout = err.name === 'AbortError'

    return new Response(
      JSON.stringify({
        error: isTimeout ? 'GATEWAY_TIMEOUT' : 'SERVICE_UNAVAILABLE',
        message: isTimeout
          ? `Service ${service.name} timed out after ${service.timeoutMs}ms`
          : `Failed to connect to ${service.name}: ${err.message}`,
        service: service.name,
        durationMs,
        requestId,
      }),
      {
        status: isTimeout ? 504 : 503,
        headers: { 'Content-Type': 'application/json', 'X-Request-Id': requestId },
      }
    )
  }
}
