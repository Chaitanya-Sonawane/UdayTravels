export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { releaseSeatInRtdb } from '@/lib/firebase/rtdb'
import { AppError } from '@/lib/errors/app-error'

const ReleaseSeatSchema = z.object({
  tripId: z.string().min(1),
  date: z.string().min(1),
  seatIds: z.array(z.string().min(1)).min(1),
  grp: z.string().min(1),
})

export const POST = withApiGateway(
  {
    name: 'seats.release',
    auth: 'USER',
    rateLimit: { bucket: 'seats_release', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: ReleaseSeatSchema,
    auditAction: 'SEAT_HOLD_RELEASED',
  },
  async ({ ctx }) => {
    try {
      const { tripId, date, seatIds, grp } = ctx.body
      const uid = ctx.uid!

      await SeatsRepository.releaseHold(tripId, date, seatIds, uid, grp)

      // Sync release to Realtime Database
      try {
        await Promise.all(
          seatIds.map((seatId: string) =>
            releaseSeatInRtdb({
              tripId,
              seatId,
              userId: uid,
            })
          )
        )
      } catch {
        // Non-blocking RTDB release sync
      }

      return NextResponse.json({ success: true, released: seatIds }, { status: 200 })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
