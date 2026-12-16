export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { registerDevicePushToken } from '@/lib/notifications/push'
import { normalizeDriverPhone } from '@/lib/driver/driver-roster'

const RegisterDriverPushSchema = z.object({
  token: z.string().min(1).optional(),
  fcmToken: z.string().min(20, 'Valid FCM registration token required').max(4096),
  appId: z.string().min(3).max(128).default('com.udaytravels.driver'),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
})

type RegisterDriverPushBody = z.infer<typeof RegisterDriverPushSchema>

export const POST = withApiGateway<RegisterDriverPushBody>(
  {
    name: 'notifications.driver.register',
    auth: 'DRIVER',
    rateLimit: { bucket: 'driver_push_register', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: RegisterDriverPushSchema,
    auditAction: 'DRIVER_PUSH_TOKEN_REGISTERED',
    cacheControl: 'no-store',
  },
  async ({ ctx }) => {
    const driver = ctx.driver!
    const phone = normalizeDriverPhone(driver.driverPhone)
    const actorKey = phone || driver.tripId

    const record = await registerDevicePushToken({
      actorKey,
      role: 'driver',
      fcmToken: ctx.body.fcmToken,
      appId: ctx.body.appId,
      platform: ctx.body.platform,
      tripId: driver.tripId,
    })

    return NextResponse.json({
      success: true,
      tokenId: record.id,
      role: 'driver',
      actorKey,
      updatedAt: record.updatedAt,
    })
  }
)
