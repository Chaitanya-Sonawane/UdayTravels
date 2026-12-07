export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { isProductionRuntime } from '@/lib/server/env'

export const POST = withApiGateway(
  {
    name: 'admin.auth.logout',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'admin_logout', max: 30, windowMs: 5 * 60_000, keyBy: 'ip' },
    auditAction: 'ADMIN_LOGOUT',
  },
  async () => {
    const res = NextResponse.json({ success: true, authenticated: false })
    res.cookies.set('uday_admin_token', '', {
      httpOnly: true,
      secure: isProductionRuntime(),
      sameSite: 'strict',
      path: '/',
      maxAge: 0,
    })
    return res
  }
)
