export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { cancelBooking } from '@/lib/payments/cancel'
import { AppError } from '@/lib/errors/app-error'

const OverrideCancelSchema = z.object({
  ticketNo: z.string().min(1, 'Ticket number is required'),
  reason: z.string().default('Administrative cancellation override from dashboard'),
})

export const POST = withApiGateway(
  {
    name: 'admin.overrideCancel',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_override_cancel', max: 20, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: OverrideCancelSchema,
    auditAction: 'ADMIN_OVERRIDE_CANCEL',
  },
  async ({ ctx }) => {
    const { ticketNo, reason } = ctx.body

    try {
      // Note: callerUid is 'admin', which bypasses cutoff restrictions in cancelBooking
      const result = await cancelBooking({
        ticketNo,
        callerUid: 'admin',
        isAnonymous: false,
        reason,
      })

      return NextResponse.json({
        success: true,
        ticketNo: result.ticket.ticketNo,
        status: result.ticket.status,
        refund: result.refund,
        message: `Ticket ${ticketNo} successfully cancelled with Admin Override. Seats released back to inventory.`,
      })
    } catch (err: unknown) {
      console.error('[Admin Override Cancel API] Error:', err)
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
