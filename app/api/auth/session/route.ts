export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { createLocalSessionToken } from '@/lib/auth/password'

/**
 * Synchronizes the client Firebase Auth session into an HttpOnly HMAC-signed `uday_session` cookie
 * so Next.js Proxy can enforce server-side page access control on direct URL navigation.
 */
export const POST = withApiGateway(
  {
    name: 'auth.session.sync',
    auth: 'USER',
    rateLimit: { bucket: 'auth_session_sync', max: 300, windowMs: 60_000, keyBy: 'actor' },
    auditAction: 'USER_SESSION_SYNC',
    cacheControl: 'no-store',
  },
  async ({ ctx }) => {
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

    const res = NextResponse.json({ success: true, uid: ctx.uid })
    res.cookies.set('uday_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 24 * 3600,
    })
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
