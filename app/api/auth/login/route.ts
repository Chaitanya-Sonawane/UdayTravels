export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { UsersRepository } from '@/lib/data/users.repo'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import {
  verifyPassword,
  createLocalSessionToken,
  SESSION_TTL_SECONDS,
  getSessionEpoch,
} from '@/lib/auth/password'
import { getAdminAuth } from '@/lib/firebase/admin'
import { checkDistributedRateLimit, getClientIp, sanitizeUserProfile } from '@/lib/server/rate-limit'
import type { UserProfile } from '@/lib/schema/account'

async function verifyViaFirebasePasswordRest(email: string, password: string): Promise<{ uid: string } | null> {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_WEB_API_KEY
  if (!apiKey || apiKey === 'fake-api-key' || process.env.VITEST) {
    return null
  }
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    )
    if (!res.ok) return null
    const json = await res.json().catch(() => null)
    if (json?.localId) {
      return { uid: String(json.localId) }
    }
  } catch {
    // Ignore transient REST verification error
  }
  return null
}

const LoginSchema = z.object({
  identifier: z.string().trim().min(1, 'Mobile number or email is required').max(120),
  password: z.string().min(1, 'Password is required').max(128),
})

export const POST = withApiGateway(
  {
    name: 'auth.login',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'auth_login_ip', max: 250, windowMs: 15 * 60_000, keyBy: 'ip' },
    maxBodyBytes: 32 * 1024,
    auditAction: 'USER_LOGIN',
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

    const parseResult = LoginSchema.safeParse(body)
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

    const { identifier, password } = parseResult.data
    const ip = getClientIp(req)
    const rateCheck = await checkDistributedRateLimit({
      key: `login:${ip}:${identifier.toLowerCase()}`,
      max: 10,
      windowMs: 5 * 60 * 1000,
    })
    if (!rateCheck.allowed) return rateCheck.response

  try {
    // 1. Look up all matching user accounts by mobile or email (handles mobile -> real email login)
    const candidates = await UsersRepository.findUsersByMobileOrEmail(identifier)
    let matchedUser: UserProfile | null = null

    for (const candidate of candidates) {
      if (candidate.passwordHash && verifyPassword(password, candidate.passwordHash)) {
        matchedUser = candidate
        break
      }
      if (candidate.email) {
        const fbVerified = await verifyViaFirebasePasswordRest(candidate.email, password)
        if (fbVerified) {
          matchedUser = candidate
          break
        }
      }
    }

    // 1b. If user exists in Firebase Auth by email but Firestore profile was missing, recover seamlessly
    if (!matchedUser && identifier.includes('@')) {
      const fbVerified = await verifyViaFirebasePasswordRest(identifier.trim().toLowerCase(), password)
      if (fbVerified) {
        const existingByUid = await UsersRepository.getUser(fbVerified.uid)
        if (existingByUid) {
          matchedUser = existingByUid
        } else {
          try {
            const fbUser = await getAdminAuth().getUser(fbVerified.uid)
            const derivedMobile =
              fbUser.phoneNumber?.replace(/\D/g, '').slice(-10) ||
              (identifier.split('@')[0]?.replace(/\D/g, '').slice(-10) || '9000000000')
            matchedUser = await UsersRepository.createUser(fbVerified.uid, {
              name: fbUser.displayName || 'Traveler',
              mobile: /^[6-9]\d{9}$/.test(derivedMobile) ? derivedMobile : '9000000000',
              age: 25,
              gender: 'Male',
              email: fbUser.email || identifier.trim().toLowerCase(),
            })
          } catch {}
        }
      }
    }

    if (!matchedUser) {
      return NextResponse.json(
        {
          error: {
            code: 'auth/invalid-credential',
            message: 'Invalid mobile number, email, or password.',
          },
        },
        { status: 401 }
      )
    }

    // 2. Ensure wallet exists
    try {
      await WalletsRepository.getWallet(matchedUser.uid)
    } catch {
      // Non-fatal wallet initialization
    }

    // 3. Mint Firebase Custom Token when live Firebase Auth is configured so client SDK syncs cleanly across devices
    let customToken: string | undefined
    const isOfflineMode =
      Boolean(process.env.VITEST) ||
      process.env.FIREBASE_OFFLINE === 'true' ||
      process.env.USE_DEV_DB === 'true'
    if (!isOfflineMode) {
      try {
        const adminAuth = getAdminAuth()
        try {
          await adminAuth.getUser(matchedUser.uid)
        } catch (getErr: any) {
          if (getErr?.code === 'auth/user-not-found') {
            await adminAuth
              .createUser({
                uid: matchedUser.uid,
                email: matchedUser.email || `${matchedUser.mobile}@udaytravel.in`,
                password,
                displayName: matchedUser.name,
              })
              .catch(() => {})
          }
        }
        customToken = await adminAuth.createCustomToken(matchedUser.uid)
      } catch {
        // Non-fatal: HMAC session token remains valid
      }
    }

    // 4. Generate HMAC-SHA256 persistent session token (30d rolling TTL) & strip passwordHash
    const token = createLocalSessionToken(matchedUser.uid, {
      email: matchedUser.email,
      mobile: matchedUser.mobile,
    })
    const safeProfile = sanitizeUserProfile(matchedUser as any)

    const response = NextResponse.json({
      success: true,
      token,
      epoch: getSessionEpoch(),
      ...(customToken ? { customToken } : {}),
      user: {
        uid: matchedUser.uid,
        email: matchedUser.email || `${matchedUser.mobile}@udaytravel.in`,
        phoneNumber: `+91${matchedUser.mobile}`,
        displayName: matchedUser.name,
        isAnonymous: false,
      },
      profile: safeProfile,
      message: 'Logged in successfully',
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
          message: 'Failed to authenticate user',
        },
      },
      { status: 500 }
    )
  }
})
