import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

const MAX_API_BODY_BYTES = 1024 * 1024 // 1 MB ceiling for API requests

const DEFAULT_ALLOWED_ORIGINS = [
  'https://uday-travels.vercel.app',
  'https://udaytravels.com',
  'https://www.udaytravels.com',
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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const isProd = process.env.NODE_ENV === 'production'

  // 1. Minimize attack surface: block debug/test routes & standalone payment test APIs in production
  if (
    isProd &&
    (pathname.startsWith('/razorpay-test') ||
      pathname.startsWith('/api/create-order') ||
      pathname.startsWith('/api/verify-payment'))
  ) {
    return new NextResponse('Not Found', { status: 404 })
  }

  // 2. Request size guard & strict CORS enforcement for /api/*
  if (pathname.startsWith('/api/')) {
    const contentLength = Number(request.headers.get('content-length') || 0)
    if (contentLength > MAX_API_BODY_BYTES) {
      return NextResponse.json(
        { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds 1 MB limit' } },
        { status: 413 }
      )
    }

    const origin = request.headers.get('origin')
    if (origin && !isOriginAllowed(origin, request)) {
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

  if (NO_STORE_API_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate')
  }

  const origin = request.headers.get('origin')
  if (pathname.startsWith('/api/') && origin && isOriginAllowed(origin, request)) {
    response.headers.set('Access-Control-Allow-Origin', origin)
    response.headers.set('Access-Control-Allow-Credentials', 'true')
    response.headers.set('Vary', 'Origin')
  }

  return response
}

export const config = {
  matcher: ['/api/:path*', '/razorpay-test/:path*'],
}
