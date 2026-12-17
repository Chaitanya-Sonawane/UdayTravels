import crypto from 'node:crypto'
import { resolveServerSecret } from '../server/env'

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_KEYLEN = 64

function getSessionSigningSecret(): string {
  return resolveServerSecret({
    envVars: ['SESSION_SECRET', 'ADMIN_SECRET_KEY', 'RAZORPAY_KEY_SECRET'],
    devFallback: 'uday-travels-dev-session-signing-key-2026',
    purpose: 'Customer session token signing',
  })
}

export function safeConstantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

/**
 * Hashes password using memory-hard scrypt KDF (OWASP compliant).
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P })
    .toString('hex')
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`
}

/**
 * Verifies password using constant-time comparison. Fails closed on missing/malformed hashes.
 */
export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!password || !storedHash || typeof storedHash !== 'string') {
    return false
  }

  // Modern scrypt format: scrypt$N$r$p$salt$hash
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$')
    if (parts.length !== 6) return false
    const n = Number(parts[1])
    const r = Number(parts[2])
    const p = Number(parts[3])
    const salt = parts[4]
    const expectedHex = parts[5]
    if (!salt || !expectedHex || !Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) {
      return false
    }
    try {
      const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, { N: n, r, p })
      const expected = Buffer.from(expectedHex, 'hex')
      if (derived.length !== expected.length) return false
      return crypto.timingSafeEqual(derived, expected)
    } catch {
      return false
    }
  }

  // Legacy PBKDF2 format backward compatibility: salt:hash
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, hashHex] = parts
  if (!salt || !hashHex) return false
  try {
    const calculated = crypto.pbkdf2Sync(password, salt, 1000, 32, 'sha256')
    const expected = Buffer.from(hashHex, 'hex')
    if (calculated.length !== expected.length) return false
    return crypto.timingSafeEqual(calculated, expected)
  } catch {
    return false
  }
}

export const SESSION_TTL_SECONDS = 30 * 24 * 3600 // 30-day persistent rolling session window

export function getSessionEpoch(): string {
  return process.env.SESSION_EPOCH?.trim() || 'v2'
}

export interface LocalSessionClaims {
  uid: string
  user_id: string
  sub: string
  email: string
  phone_number: string
  iat: number
  auth_time: number
  exp: number
  sv?: string
  iss: string
  aud: string
  firebase: { identities: Record<string, unknown>; sign_in_provider: string }
}

/**
 * Creates an HMAC-SHA256 signed persistent session token (30-day rolling TTL, epoch-scoped).
 */
export function createLocalSessionToken(
  uid: string,
  details?: { email?: string; mobile?: string }
): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const payload = Buffer.from(
    JSON.stringify({
      uid,
      user_id: uid,
      sub: uid,
      email: details?.email || `${uid}@udaytravel.in`,
      phone_number: details?.mobile || '',
      iat: now,
      auth_time: now,
      exp: now + SESSION_TTL_SECONDS,
      sv: getSessionEpoch(),
      iss: 'uday-travels-auth',
      aud: 'uday-travels-web',
      firebase: { identities: {}, sign_in_provider: 'password' },
    })
  ).toString('base64url')

  const signingInput = `${header}.${payload}`
  const signature = crypto
    .createHmac('sha256', getSessionSigningSecret())
    .update(signingInput)
    .digest('base64url')

  return `${signingInput}.${signature}`
}

/**
 * Verifies an HMAC-SHA256 local session token strictly (rejects alg:none, tampered payloads, expired or stale-epoch tokens).
 */
export function verifyLocalSessionToken(token: string): LocalSessionClaims | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [headerB64, payloadB64, sigB64] = parts
    if (!headerB64 || !payloadB64 || !sigB64) return null

    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'))
    if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') {
      return null
    }

    const expectedSig = crypto
      .createHmac('sha256', getSessionSigningSecret())
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url')

    if (!safeConstantTimeEqual(sigB64, expectedSig)) {
      return null
    }

    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as LocalSessionClaims
    const now = Math.floor(Date.now() / 1000)
    if (
      !claims?.uid ||
      claims.iss !== 'uday-travels-auth' ||
      !claims.exp ||
      claims.exp <= now ||
      claims.sv !== getSessionEpoch()
    ) {
      return null
    }

    return claims
  } catch {
    return null
  }
}
