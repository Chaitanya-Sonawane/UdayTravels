export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import {
  createLocalSessionToken,
  verifyLocalSessionToken,
  SESSION_TTL_SECONDS,
  getSessionEpoch,
} from '@/lib/auth/password'

function readCookieFromHeader(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return ''
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const k = part.slice(0, idx).trim()
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return ''
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  }
}

/**
 * Checks persistent session cookie health, performs rolling 30-day renewal,
 * and signals `forceReauth: true` when a stale/expired session or major epoch bump occurs.
 */
export const GET = withApiGateway(
  {
    name: 'auth.session.check',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'auth_session_check', max: 300, windowMs: 60_000, keyBy: 'ip' },
    cacheControl: 'no-store',
  },
  async ({ req }) => {
    const epoch = getSessionEpoch()
    const url = new URL(req.url, 'http://localhost')
    const clientEpoch = url.searchParams.get('epoch')?.trim() || ''
    const cookieHeader = req.headers.get('cookie')
    const sessionCookie = readCookieFromHeader(cookieHeader, 'uday_session')
    const fallbackCookie = readCookieFromHeader(cookieHeader, 'uday_auth_token')
    const authHeader = req.headers.get('authorization')
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''

    if (clientEpoch && clientEpoch !== epoch) {
      const res = NextResponse.json({
        authenticated: false,
        forceReauth: true,
        epoch,
      })
      res.cookies.set('uday_session', '', { ...cookieOptions(), maxAge: 0 })
      res.cookies.set('uday_auth_token', '', { path: '/', maxAge: 0, sameSite: 'lax' })
      return res
    }

    if (sessionCookie) {
      const claims = verifyLocalSessionToken(sessionCookie)
      if (!claims) {
        const res = NextResponse.json({
          authenticated: false,
          forceReauth: true,
          epoch,
        })
        res.cookies.set('uday_session', '', { ...cookieOptions(), maxAge: 0 })
        res.cookies.set('uday_auth_token', '', { path: '/', maxAge: 0, sameSite: 'lax' })
        return res
      }

      const now = Math.floor(Date.now() / 1000)
      const res = NextResponse.json({
        authenticated: true,
        forceReauth: false,
        uid: claims.uid,
        epoch,
      })
      // Rolling renewal once every 12 hours while user actively visits
      if (now - (claims.iat || 0) >= 12 * 3600) {
        const renewed = createLocalSessionToken(claims.uid, {
          email: claims.email,
          mobile: claims.phone_number,
        })
        res.cookies.set('uday_session', renewed, cookieOptions())
      }
      return res
    }

    const altToken = bearer || fallbackCookie
    if (altToken) {
      const claims = verifyLocalSessionToken(altToken)
      if (claims) {
        const renewed = createLocalSessionToken(claims.uid, {
          email: claims.email,
          mobile: claims.phone_number,
        })
        const res = NextResponse.json({
          authenticated: true,
          forceReauth: false,
          uid: claims.uid,
          epoch,
        })
        res.cookies.set('uday_session', renewed, cookieOptions())
        return res
      }
    }

    return NextResponse.json({
      authenticated: false,
      forceReauth: false,
      epoch,
    })
  }
)

/**
 * Synchronizes the client Firebase Auth session into a persistent HttpOnly HMAC-signed `uday_session` cookie
 * so Next.js Proxy keeps authenticated users signed in seamlessly for 30 days.
 */
export const POST = withApiGateway(
  {
    name: 'auth.session.sync',
    auth: 'USER',
    rateLimit: { bucket: 'auth_session_sync', max: 300, windowMs: 60_000, keyBy: 'actor' },
    auditAction: 'USER_SESSION_SYNC',
    cacheControl: 'no-store',
  },
  async ({ req, ctx }) => {
    const epoch = getSessionEpoch()
    const body = await req.json().catch(() => ({}))
    const clientEpoch = typeof body?.epoch === 'string' ? body.epoch.trim() : ''

    if (clientEpoch && clientEpoch !== epoch) {
      const res = NextResponse.json(
        { error: { code: 'SESSION_EPOCH_CHANGED', message: 'Major site refresh requires sign in again.' }, forceReauth: true, epoch },
        { status: 401 }
      )
      res.cookies.set('uday_session', '', { ...cookieOptions(), maxAge: 0 })
      return res
    }

    const provider = String(ctx.userToken?.firebase?.sign_in_provider || '')
    const isAnon = provider === 'anonymous' || ctx.uid?.startsWith('anon_') || ctx.uid === 'dev-guest-traveler-uid'
    if (!ctx.uid || isAnon) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Full account authentication required' } },
        { status: 401 }
      )
    }

    const token = createLocalSessionToken(ctx.uid, {
      email: typeof ctx.userToken?.email === 'string' ? ctx.userToken.email : undefined,
      mobile: typeof ctx.userToken?.phone_number === 'string' ? ctx.userToken.phone_number : undefined,
    })

    const res = NextResponse.json({ success: true, uid: ctx.uid, epoch })
    res.cookies.set('uday_session', token, cookieOptions())
    return res
  }
)

export const DELETE = withApiGateway(
  {
    name: 'auth.session.clear',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'auth_session_clear', max: 300, windowMs: 60_000, keyBy: 'ip' },
    auditAction: 'USER_SESSION_CLEAR',
    cacheControl: 'no-store',
  },
  async () => {
    const res = NextResponse.json({ success: true })
    const clearOpts = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/',
      maxAge: 0,
    }
    res.cookies.set('uday_session', '', clearOpts)
    res.cookies.set('uday_auth_token', '', { path: '/', maxAge: 0, sameSite: 'lax' })
    res.cookies.set('uday_account_created', '', { path: '/', maxAge: 0, sameSite: 'lax' })
    return res
  }
)
