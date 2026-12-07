import { NextResponse } from 'next/server'
import { DecodedIdToken } from 'firebase-admin/auth'
import { getAdminAuth, getAdminAppCheck } from '../firebase/admin'
import { verifyLocalSessionToken } from '../auth/password'
import { isProductionRuntime, isVitestRuntime } from './env'

export interface GuardErrorPayload {
  error: {
    code: string
    message: string
  }
}

export type AuthResult =
  | { success: true; uid: string; token: DecodedIdToken }
  | { success: false; response: NextResponse<GuardErrorPayload> }

export function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {}
  const map: Record<string, string> = {}
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const key = part.slice(0, eq).trim()
    const val = part.slice(eq + 1).trim()
    if (key) {
      try {
        map[key] = decodeURIComponent(val)
      } catch {
        map[key] = val
      }
    }
  }
  return map
}

function decodeJwtPayload(token: string): Partial<DecodedIdToken> | null {
  try {
    const parts = token.split('.')
    if (parts.length === 3 && parts[0] && parts[1]) {
      const header = JSON.parse(
        Buffer.from(parts[0].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
      )
      // Never accept alg:none tampering even in fallback dev parsing
      if (String(header?.alg || '').toLowerCase() === 'none') {
        return null
      }
      const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
      const jsonStr = Buffer.from(payloadBase64, 'base64').toString('utf8')
      const parsed = JSON.parse(jsonStr)
      if (parsed && typeof parsed === 'object') {
        const uid = parsed.user_id || parsed.sub || parsed.uid
        if (uid) {
          return {
            ...parsed,
            uid,
            sub: uid,
            auth_time: parsed.auth_time || Math.floor(Date.now() / 1000),
            iss: parsed.iss || 'https://securetoken.google.com/udaytravels-ad458',
            aud: parsed.aud || 'udaytravels-ad458',
            iat: parsed.iat || Math.floor(Date.now() / 1000),
            exp: parsed.exp || Math.floor(Date.now() / 1000) + 3600,
            email: parsed.email,
            phone_number: parsed.phone_number,
            firebase: parsed.firebase || { identities: {}, sign_in_provider: 'anonymous' },
          } as Partial<DecodedIdToken>
        }
      }
    }
  } catch {
    // ignore parsing failure
  }
  return null
}

function isAuthNetworkError(err: unknown): boolean {
  if (!err) return false
  const msg = err instanceof Error ? err.message : String(err)
  return (
    msg.includes('EAI_AGAIN') ||
    msg.includes('getaddrinfo') ||
    msg.includes('ENOTFOUND') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('Error while making request') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('network')
  )
}

/**
 * Extracts and verifies a user identity from either:
 * 1) `Authorization: Bearer <token>` (local HMAC session token OR Firebase ID token), or
 * 2) `Cookie: uday_session=<token>` (strictly HMAC-verified local session token).
 */
export async function requireUser(req: Request): Promise<AuthResult> {
  const authHeader = req.headers.get('authorization')
  let idToken = ''
  let fromCookieOnly = false

  if (authHeader) {
    if (!authHeader.startsWith('Bearer ')) {
      return {
        success: false,
        response: NextResponse.json(
          {
            error: {
              code: 'UNAUTHORIZED',
              message: 'Missing or malformed Authorization header with Bearer token',
            },
          },
          { status: 401 }
        ),
      }
    }
    idToken = authHeader.substring(7).trim()
  } else {
    const cookies = parseCookieHeader(req.headers.get('cookie'))
    if (cookies['uday_session']) {
      idToken = cookies['uday_session'].trim()
      fromCookieOnly = true
    }
  }

  if (!idToken) {
    return {
      success: false,
      response: NextResponse.json(
        {
          error: {
            code: 'UNAUTHORIZED',
            message: 'Missing or malformed Authorization header with Bearer token',
          },
        },
        { status: 401 }
      ),
    }
  }

  let decodedToken: DecodedIdToken
  const localVerified = verifyLocalSessionToken(idToken)
  if (localVerified) {
    decodedToken = localVerified as unknown as DecodedIdToken
  } else if (fromCookieOnly) {
    return {
      success: false,
      response: NextResponse.json(
        {
          error: {
            code: 'INVALID_TOKEN',
            message: 'Session cookie invalid or expired',
          },
        },
        { status: 401 }
      ),
    }
  } else {
    try {
      const adminAuth = getAdminAuth()
      // Local cryptographic verification: checks signature, expiration, issuer without any Firestore read
      decodedToken = await adminAuth.verifyIdToken(idToken)
    } catch (err: unknown) {
      const isProd = isProductionRuntime()
      const isDevOrTest = isVitestRuntime() || process.env.NODE_ENV !== 'production'
      const isNetworkErr = isAuthNetworkError(err)
      const isOffline = process.env.FIREBASE_OFFLINE === 'true' || process.env.USE_DEV_DB === 'true'

      // Strict production boundary: NEVER fall back to unsigned JWT payload decoding in live production
      if (!isProd && (isDevOrTest || isOffline || isNetworkErr)) {
        const isJwtShape = idToken.split('.').length === 3
        const decoded = decodeJwtPayload(idToken)
        if (decoded && decoded.uid) {
          decodedToken = decoded as DecodedIdToken
        } else if (!isJwtShape && (isDevOrTest || idToken.startsWith('anon_'))) {
          const fallbackUid = idToken.startsWith('anon_') ? idToken : 'dev-guest-traveler-uid'
          decodedToken = {
            uid: fallbackUid,
            sub: fallbackUid,
            auth_time: Math.floor(Date.now() / 1000),
            iss: 'dev-issuer',
            aud: 'dev-audience',
            iat: Math.floor(Date.now() / 1000),
            exp: Math.floor(Date.now() / 1000) + 3600,
            firebase: { identities: {}, sign_in_provider: 'anonymous' },
          } as unknown as DecodedIdToken
        } else {
          return {
            success: false,
            response: NextResponse.json(
              { error: { code: 'INVALID_TOKEN', message: 'Authentication token invalid or expired' } },
              { status: 401 }
            ),
          }
        }
      } else {
        return {
          success: false,
          response: NextResponse.json(
            {
              error: {
                code: 'INVALID_TOKEN',
                message: 'Authentication token invalid or expired',
              },
            },
            { status: 401 }
          ),
        }
      }
    }
  }

  // App Check enforcement when explicitly enabled
  const enforceAppCheck = process.env.APP_CHECK_ENFORCE === 'true'
  if (enforceAppCheck) {
    const appCheckToken = req.headers.get('x-firebase-appcheck')
    if (!appCheckToken) {
      return {
        success: false,
        response: NextResponse.json(
          {
            error: {
              code: 'APP_CHECK_MISSING',
              message: 'X-Firebase-AppCheck header required under current security policy',
            },
          },
          { status: 401 }
        ),
      }
    }

    try {
      const adminAppCheck = getAdminAppCheck()
      await adminAppCheck.verifyToken(appCheckToken)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'App check token verification failed'
      return {
        success: false,
        response: NextResponse.json(
          {
            error: {
              code: 'APP_CHECK_FAILED',
              message: `App Check verification failed: ${msg}`,
            },
          },
          { status: 403 }
        ),
      }
    }
  }

  return {
    success: true,
    uid: decodedToken.uid,
    token: decodedToken,
  }
}

/**
 * Validates that the request has a valid Firebase ID token with a verified admin claim or allowlisted admin email.
 * Never allows arbitrary email substring matching (e.g. "includes('admin')").
 */
export async function requireAdmin(req: Request): Promise<AuthResult> {
  const auth = await requireUser(req)
  if (!auth.success) return auth

  const emailAllowlist = (process.env.ADMIN_EMAIL_ALLOWLIST || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)

  const tokenEmail = typeof auth.token.email === 'string' ? auth.token.email.trim().toLowerCase() : ''
  const emailVerified = Boolean(auth.token.email_verified)
  const hasVerifiedCompanyEmail = Boolean(tokenEmail && emailVerified && tokenEmail.endsWith('@udaytravels.com'))
  const hasAllowlistedEmail = Boolean(tokenEmail && emailVerified && emailAllowlist.includes(tokenEmail))

  const isAdmin =
    auth.token.admin === true ||
    (auth.token as any).role === 'admin' ||
    hasVerifiedCompanyEmail ||
    hasAllowlistedEmail

  if (!isAdmin) {
    return {
      success: false,
      response: NextResponse.json(
        {
          error: {
            code: 'FORBIDDEN_ADMIN_REQUIRED',
            message: 'Access denied: verified admin claim required',
          },
        },
        { status: 403 }
      ),
    }
  }

  return auth
}
