export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import {
  listSecurityAlertsDashboard,
  updateSecurityAlertStatus,
  resolveAllSecurityAlerts,
  blockIpManually,
  unblockIpAddress,
} from '@/lib/server/security-alerts'

export const GET = withApiGateway(
  {
    name: 'admin.security-alerts.list',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_sec_alerts', max: 120, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async () => {
    const data = await listSecurityAlertsDashboard()
    return NextResponse.json({ success: true, ...data }, { status: 200 })
  }
)

const SecurityActionSchema = z.object({
  action: z
    .enum(['set_status', 'resolve_all', 'block_ip', 'unblock_ip'])
    .optional(),
  alertId: z.string().min(1).optional(),
  alertStatus: z.enum(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']).optional(),
  ip: z.string().min(3).max(64).optional(),
  reason: z.string().max(240).optional(),
})

export const PATCH = withApiGateway(
  {
    name: 'admin.security-alerts.action',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_sec_alerts_mut', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    bodySchema: SecurityActionSchema,
    auditAction: 'ADMIN_SECURITY_BARRIER_UPDATED',
  },
  async ({ ctx }) => {
    const { action, alertId, alertStatus, ip, reason } = ctx.body
    const actor = ctx.adminId || 'admin_panel'

    if (action === 'resolve_all') {
      const resolvedCount = await resolveAllSecurityAlerts(actor)
      const data = await listSecurityAlertsDashboard()
      return NextResponse.json({ success: true, resolvedCount, ...data }, { status: 200 })
    }

    if (action === 'block_ip' && ip) {
      await blockIpManually(ip, reason || 'Blocked from Admin Security Barrier', actor)
      const data = await listSecurityAlertsDashboard()
      return NextResponse.json({ success: true, ...data }, { status: 200 })
    }

    if (action === 'unblock_ip' && ip) {
      await unblockIpAddress(ip)
      const data = await listSecurityAlertsDashboard()
      return NextResponse.json({ success: true, ...data }, { status: 200 })
    }

    if (alertId && alertStatus) {
      const updated = await updateSecurityAlertStatus(alertId, alertStatus, actor)
      if (!updated) {
        return NextResponse.json(
          { success: false, error: 'Security alert not found' },
          { status: 404 }
        )
      }
      const data = await listSecurityAlertsDashboard()
      return NextResponse.json({ success: true, updated, ...data }, { status: 200 })
    }

    return NextResponse.json(
      { success: false, error: 'Invalid security alert action payload' },
      { status: 400 }
    )
  }
)
