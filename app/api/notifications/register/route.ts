export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { registerDevicePushToken } from '@/lib/notifications/push'

const RegisterCustomerPushSchema = z.object({
  fcmToken: z.string().min(20, 'Valid FCM registration token required').max(4096),
  appId: z.string().min(3).max(128).default('com.udaytravels.customer'),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
})

type RegisterCustomerPushBody = z.infer<typeof RegisterCustomerPushSchema>

export const POST = withApiGateway<RegisterCustomerPushBody>(
  {
    name: 'notifications.customer.register',
    auth: 'USER',
    rateLimit: { bucket: 'customer_push_register', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: RegisterCustomerPushSchema,
    auditAction: 'CUSTOMER_PUSH_TOKEN_REGISTERED',
    cacheControl: 'no-store',
  },
  async ({ ctx }) => {
    const uid = ctx.uid!
    const record = await registerDevicePushToken({
      actorKey: uid,
      role: 'customer',
      fcmToken: ctx.body.fcmToken,
      appId: ctx.body.appId,
      platform: ctx.body.platform,
    })

    return NextResponse.json({
      success: true,
      tokenId: record.id,
      role: 'customer',
      updatedAt: record.updatedAt,
    })
  }
)
