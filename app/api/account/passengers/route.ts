export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { UsersRepository } from '@/lib/data/users.repo'
import { GenderEnum } from '@/lib/schema/account'

const AddPassengerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  age: z.coerce.number().int().min(1).max(120),
  gender: GenderEnum,
  isSelf: z.boolean().optional(),
})

export const GET = withApiGateway(
  {
    name: 'account.passengers.list',
    auth: 'USER',
    rateLimit: { bucket: 'account_passengers_get', max: 60, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
  },
  async ({ ctx }) => {
    try {
      const list = await UsersRepository.getSavedPassengers(ctx.uid!)
      return NextResponse.json({ savedPassengers: list }, { status: 200 })
    } catch (err: unknown) {
      console.error('[Passengers API] Error fetching saved passengers:', err)
      return NextResponse.json(
        { error: { code: 'FETCH_FAILED', message: 'Failed to retrieve saved passengers' } },
        { status: 500 }
      )
    }
  }
)

export const POST = withApiGateway(
  {
    name: 'account.passengers.add',
    auth: 'USER',
    rateLimit: { bucket: 'account_passengers_add', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: AddPassengerSchema,
    auditAction: 'SAVED_PASSENGER_ADDED',
  },
  async ({ ctx }) => {
    try {
      const updatedList = await UsersRepository.addSavedPassenger(ctx.uid!, ctx.body)
      return NextResponse.json(
        {
          success: true,
          savedPassengers: updatedList,
        },
        { status: 201 }
      )
    } catch (err: unknown) {
      console.error('[Passengers API] Error saving passenger:', err)
      return NextResponse.json(
        { error: { code: 'SAVE_FAILED', message: 'Failed to save passenger details' } },
        { status: 500 }
      )
    }
  }
)
