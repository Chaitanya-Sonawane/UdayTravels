export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'

export const GET = withApiGateway<unknown, unknown, { id: string }>(
  {
    name: 'bookings.status',
    auth: 'USER',
    rateLimit: { bucket: 'bookings_status', max: 60, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
  },
  async ({ ctx }) => {
    const { id } = ctx.params
    if (!id) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Booking ID is required')
    }

    const order = await OrdersRepository.getOrder(id)
    if (!order) {
      throw new AppError(ErrorCodes.ORDER_NOT_FOUND, `Booking ${id} not found`)
    }

    if (order.uid && order.uid !== ctx.uid) {
      throw new AppError(ErrorCodes.FORBIDDEN, 'Access denied to another user booking status')
    }

    return NextResponse.json({
      bookingId: id,
      status: String(order.status || 'CREATED').toLowerCase(),
      ticketNo: order.ticketNo || null,
    })
  }
)
