export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { DriverRosterRepository, normalizeDriverPhone } from '@/lib/driver/driver-roster'

const DriverPhoneLoginSchema = z.object({
  phone: z.string().min(10, 'Enter your 10-digit driver mobile number').max(20),
})

type DriverPhoneLoginBody = z.infer<typeof DriverPhoneLoginSchema>

export const POST = withApiGateway<DriverPhoneLoginBody>(
  {
    name: 'driver.phone.login',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'driver_phone_login', max: 25, windowMs: 5 * 60_000, keyBy: 'ip' },
    bodySchema: DriverPhoneLoginSchema,
    auditAction: 'DRIVER_PHONE_LOGIN',
    cacheControl: 'no-store',
  },
  async ({ ctx }) => {
    const normalized = normalizeDriverPhone(ctx.body.phone)
    if (!normalized) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_PHONE',
            message: 'Please enter a valid 10-digit mobile number.',
          },
        },
        { status: 400 }
      )
    }

    const resolved = await DriverRosterRepository.resolveDriverTripForPhone(normalized)
    if (!resolved.authorized) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'DRIVER_NOT_AUTHORIZED',
            message:
              'This mobile number is not authorized for Driver Access. Please ask Admin to add your mobile number.',
          },
        },
        { status: 403 }
      )
    }

    return NextResponse.json({
      success: true,
      phone: resolved.phone,
      driverName: resolved.driverName,
      status: resolved.status,
      driverToken: resolved.driverToken,
      tripInfo: resolved.tripInfo,
      window: resolved.window,
      assignmentsCount: resolved.assignments.length,
    })
  }
)
