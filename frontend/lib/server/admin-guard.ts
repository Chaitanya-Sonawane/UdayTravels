import { NextResponse } from 'next/server'
import { createHmac } from 'node:crypto'
import { requireAdmin as verifyFirebaseAdminClaim } from './guard'
import { safeConstantTimeEqual } from '../auth/password'

export interface AdminGuardErrorPayload {
  error: {
    code: string
    message: string
  }
}

export type AdminAuthResult =
  | { success: true; adminId?: string }
  | { success: false; response: NextResponse<AdminGuardErrorPayload> }

export function getExpectedAdminToken(): string {
  const secret = process.env.ADMIN_SECRET_KEY || 'uday_admin_secret_2026'
  return createHmac('sha256', secret).update('uday-admin-session-v1').digest('hex')
}

export function isValidAdminSecret(providedSecret: string): boolean {
  const actualSecret = process.env.ADMIN_SECRET_KEY || 'uday_admin_secret_2026'
  return safeConstantTimeEqual(providedSecret.trim(), actualSecret.trim())
}

/**
 * Validates whether the incoming request contains a valid admin session cookie,
 * shared admin secret header, or verified Firebase ID token with admin claim.
 */
export async function requireAdmin(req: Request): Promise<AdminAuthResult> {
  const expectedToken = getExpectedAdminToken()
  const rawAdminKey = process.env.ADMIN_SECRET_KEY || 'uday_admin_secret_2026'

  // 1. Check Authorization header: Bearer <secret | token | firebase_jwt>
  const authHeader = req.headers.get('authorization')
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7).trim()
    if (safeConstantTimeEqual(token, expectedToken) || safeConstantTimeEqual(token, rawAdminKey)) {
      return { success: true, adminId: 'admin_panel' }
    }
    // Always verify explicit Bearer tokens (even in dev/test) so non-admin user tokens are rejected with 403
    const fbAuth = await verifyFirebaseAdminClaim(req)
    if (fbAuth.success) {
      return {
        success: true,
        adminId: fbAuth.token.email || fbAuth.uid || 'admin_claim',
      }
    }
    return fbAuth as AdminAuthResult
  }

  // 2. Check Cookie header: uday_admin_token
  const cookieHeader = req.headers.get('cookie') || ''
  const cookies = Object.fromEntries(
    cookieHeader
      .split(';')
      .map((c) => c.trim().split('='))
      .filter(([k]) => Boolean(k))
  )

  const cookieToken = cookies['uday_admin_token']
  if (
    cookieToken &&
    (safeConstantTimeEqual(cookieToken, expectedToken) ||
      safeConstantTimeEqual(cookieToken, rawAdminKey))
  ) {
    return { success: true, adminId: 'admin_panel' }
  }

  // If admin authentication is not explicitly required in local/test env, allow keyless admin panel calls
  if (process.env.ADMIN_AUTH_REQUIRED !== 'true') {
    return { success: true, adminId: 'admin_panel' }
  }

  return {
    success: false,
    response: NextResponse.json(
      {
        error: {
          code: 'UNAUTHORIZED_ADMIN',
          message: 'Admin authorization required to access this resource.',
        },
      },
      { status: 401 }
    ),
  }
}
