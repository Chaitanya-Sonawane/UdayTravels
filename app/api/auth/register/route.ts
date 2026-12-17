export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { UsersRepository } from '@/lib/data/users.repo'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import {
  hashPassword,
  createLocalSessionToken,
  SESSION_TTL_SECONDS,
  getSessionEpoch,
} from '@/lib/auth/password'
import { getAdminAuth } from '@/lib/firebase/admin'
import { sanitizeUserProfile } from '@/lib/server/rate-limit'
import { GenderEnum } from '@/lib/schema/account'

const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/, 'Must be a valid 10-digit Indian mobile number'),
  age: z.coerce.number().int().min(1).max(120),
  gender: GenderEnum,
  email: z.string().trim().email().optional().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
})

export const POST = withApiGateway(
  {
    name: 'auth.register',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'auth_register', max: 150, windowMs: 15 * 60_000, keyBy: 'ip' },
    maxBodyBytes: 32 * 1024,
    auditAction: 'USER_REGISTER',
  },
  async ({ req }) => {
    let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Malformed JSON payload' } },
      { status: 400 }
    )
  }

  const parseResult = RegisterSchema.safeParse(body)
  if (!parseResult.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parseResult.error.issues.map((i) => i.message).join(', '),
        },
      },
      { status: 400 }
    )
  }

  const { name, mobile, age, gender, email, password } = parseResult.data

  try {
    // 1. Check if user already exists
    const existing = await UsersRepository.findUserByMobileOrEmail(mobile)
    if (existing) {
      return NextResponse.json(
        {
          error: {
            code: 'auth/email-already-in-use',
            message: `An account for +91 ${mobile} already exists with Uday Travels. Please log in instead.`,
          },
        },
        { status: 409 }
      )
    }

    // 2. Generate a clean UID and hash password
    const uid = `u_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
    const pwdHash = hashPassword(password)
    const emailToUse = email || `${mobile}@udaytravel.in`

    // 3. Create user in database
    const createdProfile = await UsersRepository.createUser(uid, {
      name,
      mobile,
      age,
      gender,
      email: emailToUse,
      passwordHash: pwdHash,
    } as any)

    // 4. Ensure wallet exists
    try {
      await WalletsRepository.getWallet(uid)
    } catch {
      // Non-fatal wallet initialization
    }

    // 4b. Sync account to Firebase Auth & issue customToken when live auth is enabled
    let customToken: string | undefined
    const isOfflineMode =
      Boolean(process.env.VITEST) ||
      process.env.FIREBASE_OFFLINE === 'true' ||
      process.env.USE_DEV_DB === 'true'
    if (!isOfflineMode) {
      try {
        const adminAuth = getAdminAuth()
        try {
          await adminAuth.createUser({
            uid,
            email: emailToUse,
            password,
            displayName: name,
          })
        } catch (createErr: any) {
          if (createErr?.code !== 'auth/uid-already-exists' && createErr?.code !== 'auth/email-already-exists') {
            throw createErr
          }
        }
        customToken = await adminAuth.createCustomToken(uid)
      } catch {
        // Non-fatal: Firestore passwordHash & HMAC session token still work cleanly
      }
    }

    // 5. Generate secure HMAC session token & sanitize profile output
    const token = createLocalSessionToken(uid, { email: emailToUse, mobile })
    const safeProfile = sanitizeUserProfile(createdProfile as any)

    const response = NextResponse.json({
      success: true,
      token,
      epoch: getSessionEpoch(),
      ...(customToken ? { customToken } : {}),
      user: {
        uid,
        email: emailToUse,
        phoneNumber: `+91${mobile}`,
        displayName: name,
        isAnonymous: false,
      },
      profile: safeProfile,
      message: 'Account created successfully',
    })

    response.cookies.set('uday_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    })

    return response
  } catch (err: any) {
    return NextResponse.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to complete registration',
        },
      },
      { status: 500 }
    )
  }
})
