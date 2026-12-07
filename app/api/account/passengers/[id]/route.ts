export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { UsersRepository } from '@/lib/data/users.repo'

export const DELETE = withApiGateway<unknown, unknown, { id: string }>(
  {
    name: 'account.passengers.delete',
    auth: 'USER',
    rateLimit: { bucket: 'account_passengers_del', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'SAVED_PASSENGER_REMOVED',
  },
  async ({ ctx }) => {
    const { id } = ctx.params
    if (!id) {
      return NextResponse.json(
        { error: { code: 'INVALID_ID', message: 'Passenger ID is required' } },
        { status: 400 }
      )
    }

    try {
      const updatedList = await UsersRepository.removeSavedPassenger(ctx.uid!, id)
      return NextResponse.json(
        {
          success: true,
          savedPassengers: updatedList,
        },
        { status: 200 }
      )
    } catch (err: unknown) {
      console.error('[Passengers API] Error removing passenger:', err)
      return NextResponse.json(
        { error: { code: 'DELETE_FAILED', message: 'Failed to delete passenger' } },
        { status: 500 }
      )
    }
  }
)
