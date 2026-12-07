export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import {
  getExpectedAdminToken,
  isValidAdminSecret,
  requireAdmin,
} from '@/lib/server/admin-guard'
import { isProductionRuntime } from '@/lib/server/env'

const AdminLoginSchema = z
  .object({
    passkey: z.string().min(1).max(256).optional(),
    firebaseIdToken: z.string().min(10).max(8192).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.passkey || data.firebaseIdToken), {
    message: 'Admin passkey or Firebase ID token is required',
  })

export const POST = withApiGateway(
  {
    name: 'admin.auth.login',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'admin_login', max: 10, windowMs: 15 * 60_000, keyBy: 'ip' },
    maxBodyBytes: 32 * 1024,
    bodySchema: AdminLoginSchema,
    auditAction: 'ADMIN_LOGIN_ATTEMPT',
  },
  async ({ ctx }) => {
    let adminId: string | undefined

    if (ctx.body.passkey) {
      if (isValidAdminSecret(ctx.body.passkey)) {
        adminId = 'admin_passkey'
      }
    }

    if (!adminId && ctx.body.firebaseIdToken) {
      const syntheticReq = new Request('http://internal/api/admin/auth/login', {
        headers: { Authorization: `Bearer ${ctx.body.firebaseIdToken}` },
      })
      const fbAuth = await requireAdmin(syntheticReq)
      if (fbAuth.success) {
        adminId = fbAuth.adminId || 'firebase_admin'
      }
    }

    if (!adminId) {
      return NextResponse.json(
        {
          error: {
            code: 'UNAUTHORIZED_ADMIN',
            message: 'Invalid admin passkey or unauthorized Google/Firebase account.',
          },
        },
        { status: 401 }
      )
    }

    const sessionToken = getExpectedAdminToken()
    const res = NextResponse.json({
      success: true,
      authenticated: true,
      adminId,
    })

    res.cookies.set('uday_admin_token', sessionToken, {
      httpOnly: true,
      secure: isProductionRuntime(),
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 3600, // 8-hour shift session
    })

    return res
  }
)
