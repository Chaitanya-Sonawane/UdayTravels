export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { requireAdmin } from '@/lib/server/admin-guard'

export const GET = withApiGateway(
  {
    name: 'admin.auth.session',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'admin_session_check', max: 60, windowMs: 60_000, keyBy: 'ip' },
    cacheControl: 'no-store',
  },
  async ({ req }) => {
    const check = await requireAdmin(req)
    if (!check.success) {
      return NextResponse.json({ authenticated: false })
    }
    return NextResponse.json({
      authenticated: true,
      adminId: check.adminId || 'admin_panel',
    })
  }
)
