export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { DriverRosterRepository } from '@/lib/driver/driver-roster'

const UpsertDriverSchema = z.object({
  phone: z.string().min(10).max(20),
  driverName: z.string().trim().max(80).optional(),
  routeId: z
    .string()
    .refine((val): val is RouteId | 'ALL' => val === 'ALL' || val in ROUTES, {
      message: 'Route must be ALL, AHM_PUN, or PUN_AHM',
    })
    .default('ALL'),
  departureTime: z.string().trim().max(10).default('ANY'),
  busNumber: z.string().trim().max(40).optional(),
  travelDate: z.string().trim().max(10).optional(),
})

type UpsertDriverBody = z.infer<typeof UpsertDriverSchema>

export const GET = withApiGateway(
  {
    name: 'admin.driverRoster.list',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_driver_roster_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    cacheControl: 'no-store',
  },
  async () => {
    const drivers = await DriverRosterRepository.listAll()
    return NextResponse.json({ success: true, drivers })
  }
)

export const POST = withApiGateway<UpsertDriverBody>(
  {
    name: 'admin.driverRoster.upsert',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_driver_roster_post', max: 40, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: UpsertDriverSchema,
    auditAction: 'ADMIN_DRIVER_ROSTER_UPDATED',
  },
  async ({ ctx }) => {
    try {
      const authorization = await DriverRosterRepository.upsertAuthorization(ctx.body)
      return NextResponse.json({
        success: true,
        message: `Authorized driver ${authorization.phone} for /driver portal login.`,
        authorization,
      })
    } catch (err: any) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_DRIVER_PHONE',
            message: err?.message || 'Enter a valid 10-digit driver mobile number.',
          },
        },
        { status: 400 }
      )
    }
  }
)

export const DELETE = withApiGateway(
  {
    name: 'admin.driverRoster.delete',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_driver_roster_del', max: 40, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_DRIVER_ROSTER_REMOVED',
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id') || ''
    if (!id) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Driver authorization id is required' } },
        { status: 400 }
      )
    }
    await DriverRosterRepository.removeAuthorization(id)
    return NextResponse.json({ success: true, removedId: id })
  }
)
