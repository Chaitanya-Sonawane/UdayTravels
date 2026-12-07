export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { TicketRetentionService } from '@/lib/admin/ticket-retention'

const CleanupBodySchema = z.object({
  retainDays: z.coerce.number().int().min(1).max(90).optional(),
  autoCleanup: z.boolean().optional(),
  runCleanup: z.boolean().optional(),
})

type CleanupBody = z.infer<typeof CleanupBodySchema>

export const GET = withApiGateway(
  {
    name: 'admin.tickets.cleanup.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_tickets_cleanup_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    cacheControl: 'no-store',
  },
  async () => {
    const config = await TicketRetentionService.getConfig()
    return NextResponse.json({ success: true, config })
  }
)

export const POST = withApiGateway<CleanupBody>(
  {
    name: 'admin.tickets.cleanup.post',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_tickets_cleanup_post', max: 15, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: CleanupBodySchema,
    auditAction: 'ADMIN_TICKETS_RETENTION_CLEANUP',
  },
  async ({ ctx }) => {
    const { retainDays, autoCleanup, runCleanup } = ctx.body
    const updatedConfig = await TicketRetentionService.saveConfig({
      ...(retainDays !== undefined ? { retainDays } : {}),
      ...(autoCleanup !== undefined ? { autoCleanup } : {}),
    })

    if (runCleanup === false) {
      return NextResponse.json({
        success: true,
        config: updatedConfig,
        message: `Updated booking retention to ${updatedConfig.retainDays} days.`,
      })
    }

    const result = await TicketRetentionService.summarizeAndPurgeOldBookings({
      retainDays: updatedConfig.retainDays,
    })

    return NextResponse.json({
      success: true,
      config: await TicketRetentionService.getConfig(),
      ...result,
      message:
        result.purgedTicketsCount > 0
          ? `Summarized ${result.archivedSummariesCount} route day(s) & purged ${result.purgedTicketsCount} old ticket(s) before ${result.cutoffDate}.`
          : `Checked retention (${result.retainDays} days) — no bookings older than ${result.cutoffDate} to purge.`,
    })
  }
)
