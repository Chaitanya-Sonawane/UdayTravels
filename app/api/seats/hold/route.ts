export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { SeatHoldRequestSchema } from '@/lib/schemas/booking.schema'
import { placeSeatHold } from '@/lib/domain/seats/hold'
import { AppError } from '@/lib/errors/app-error'

export const POST = withApiGateway(
  {
    name: 'seats.hold',
    auth: 'USER',
    rateLimit: { bucket: 'seats_hold', max: 20, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    maxBodyBytes: 64 * 1024,
    bodySchema: SeatHoldRequestSchema,
    auditAction: 'SEAT_HOLD_CREATED',
  },
  async ({ ctx }) => {
    try {
      const holdResult = await placeSeatHold({
        uid: ctx.uid!,
        routeId: ctx.body.routeId as any,
        date: ctx.body.date,
        tripId: ctx.body.tripId,
        grp: ctx.body.grp,
        seatIds: ctx.body.seatIds,
        family: ctx.body.family,
        acceptAdjacent: ctx.body.acceptAdjacent,
        deviceId: ctx.body.deviceId,
        passengers: ctx.body.passengers,
      })

      return NextResponse.json(holdResult, { status: 200 })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
