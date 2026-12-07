import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import {
  createLocalSessionToken,
  hashPassword,
  verifyLocalSessionToken,
  verifyPassword,
} from '@/lib/auth/password'
import { requireUser } from '@/lib/server/guard'
import { checkRateLimit, sanitizeUserProfile } from '@/lib/server/rate-limit'
import { POST as loginPOST } from '@/app/api/auth/login/route'
import { POST as registerPOST } from '@/app/api/auth/register/route'
import { POST as verifyPaymentPOST } from '@/app/api/payments/verify/route'
import { POST as createOrderPOST } from '@/app/api/payments/create-order/route'
import { signHoldToken } from '@/lib/domain/seats/hold'
import { proxy } from '@/proxy'
import nextConfig from '../next.config.mjs'

function makeUnsignedAlgNoneJwt(payload: Record<string, any>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.`
}

describe('Production Website Security Controls (OWASP Top 10)', () => {
  const origEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...origEnv }
  })

  it('hashes passwords with scrypt, rejects missing/malformed hashes, and uses timing-safe comparison', () => {
    const hash = hashPassword('StrongPass#2026')
    expect(hash.startsWith('scrypt$')).toBe(true)
    expect(verifyPassword('StrongPass#2026', hash)).toBe(true)
    expect(verifyPassword('WrongPass#2026', hash)).toBe(false)
    expect(verifyPassword('anything', undefined)).toBe(false)
    expect(verifyPassword('anything', '')).toBe(false)
    expect(verifyPassword('anything', 'corrupt_hash_without_separator')).toBe(false)
  })

  it('signs local session tokens with HMAC-SHA256 and rejects tampered or alg:none tokens', () => {
    const token = createLocalSessionToken('u_sec_1', { mobile: '9822012345' })
    const claims = verifyLocalSessionToken(token)
    expect(claims?.uid).toBe('u_sec_1')

    // Tamper payload
    const [h, , s] = token.split('.')
    const forgedPayload = Buffer.from(JSON.stringify({ uid: 'admin_hacked', exp: 9999999999 })).toString('base64url')
    expect(verifyLocalSessionToken(`${h}.${forgedPayload}.${s}`)).toBeNull()

    // alg:none rejection
    const algNoneToken = makeUnsignedAlgNoneJwt({ uid: 'admin', admin: true })
    expect(verifyLocalSessionToken(algNoneToken)).toBeNull()
  })

  it('blocks unsigned/alg:none JWTs in production requireUser and strips passwordHash from auth responses', async () => {
    ;(process.env as any).NODE_ENV = 'production'
    delete process.env.FIREBASE_OFFLINE
    delete process.env.USE_DEV_DB
    delete process.env.VITEST

    const forged = makeUnsignedAlgNoneJwt({ uid: 'victim_uid', admin: true })
    const res = await requireUser(
      new Request('http://localhost/api/wallet', {
        headers: { Authorization: `Bearer ${forged}` },
      })
    )
    expect(res.success).toBe(false)
    if (!res.success) {
      expect(res.response.status).toBe(401)
    }

    // Restore test env for registration/login check
    ;(process.env as any).NODE_ENV = 'test'
    process.env.VITEST = 'true'

    const regRes = await registerPOST(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Security Tester',
          mobile: '9876501234',
          age: 28,
          gender: 'male',
          password: 'Password123',
        }),
      })
    )
    const regJson = await regRes.json()
    expect(regRes.status).toBe(200)
    expect(regJson.profile.passwordHash).toBeUndefined()
    expect(regRes.headers.get('set-cookie')).toContain('HttpOnly')

    const loginRes = await loginPOST(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '9876501234',
          password: 'Password123',
        }),
      })
    )
    const loginJson = await loginRes.json()
    expect(loginRes.status).toBe(200)
    expect(loginJson.profile.passwordHash).toBeUndefined()

    const badLoginRes = await loginPOST(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '9876501234',
          password: 'WrongPassword!',
        }),
      })
    )
    expect(badLoginRes.status).toBe(401)
    const badJson = await badLoginRes.json()
    expect(badJson.error.message).toBe('Invalid mobile number, email, or password.')
  })

  it('rejects Razorpay mock signatures strictly when NODE_ENV is production', async () => {
    ;(process.env as any).NODE_ENV = 'production'
    process.env.RAZORPAY_KEY_SECRET = 'live_secret_value_for_check'

    const res = await verifyPaymentPOST(
      new Request('http://localhost/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grp: 'grp_fake_1',
          razorpay_order_id: 'order_dev_123',
          razorpay_payment_id: 'pay_test_123',
          razorpay_signature: 'mock_signature_bypass_attempt',
        }),
      })
    )
    // Either order not found (404) or invalid signature (400), never 200 confirmed!
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('enforces CORS allowlist, payload size limit, and disables /razorpay-test in production proxy', async () => {
    ;(process.env as any).NODE_ENV = 'production'

    const testRouteRes = proxy(new NextRequest('https://uday-travels.vercel.app/razorpay-test'))
    expect(testRouteRes.status).toBe(404)

    const evilCorsRes = proxy(
      new NextRequest('https://uday-travels.vercel.app/api/bookings', {
        method: 'POST',
        headers: { origin: 'https://evil-attacker.example.com' },
      })
    )
    expect(evilCorsRes.status).toBe(403)

    const oversizedRes = proxy(
      new NextRequest('https://uday-travels.vercel.app/api/hire/requests', {
        method: 'POST',
        headers: { 'content-length': String(5 * 1024 * 1024) },
      })
    )
    expect(oversizedRes.status).toBe(413)

    const validOriginRes = proxy(
      new NextRequest('https://uday-travels.vercel.app/api/hire/meta', {
        headers: { origin: 'https://uday-travels.vercel.app' },
      })
    )
    expect(validOriginRes.headers.get('Access-Control-Allow-Origin')).toBe('https://uday-travels.vercel.app')
    expect(validOriginRes.headers.get('X-Request-Id')).toBeTruthy()
  })

  it('enforces rate-limit sliding window cleanly outside Vitest skip flag and sanitizes user profiles', () => {
    delete process.env.VITEST
    ;(process.env as any).NODE_ENV = 'production'

    const key = `test_rl_${Date.now()}`
    expect(checkRateLimit({ key, max: 2, windowMs: 60_000 }).allowed).toBe(true)
    expect(checkRateLimit({ key, max: 2, windowMs: 60_000 }).allowed).toBe(true)
    const blocked = checkRateLimit({ key, max: 2, windowMs: 60_000 })
    expect(blocked.allowed).toBe(false)
    if (!blocked.allowed) {
      expect(blocked.response.status).toBe(429)
    }

    expect(sanitizeUserProfile({ name: 'A', passwordHash: 'secret' })).toEqual({ name: 'A' })
  })

  it('configures hardened OWASP security headers and disables source maps / X-Powered-By in next.config.mjs', async () => {
    expect(nextConfig.poweredByHeader).toBe(false)
    expect(nextConfig.productionBrowserSourceMaps).toBe(false)
    const rules = await nextConfig.headers?.()
    expect(rules?.length).toBeGreaterThan(0)
    const headerMap = Object.fromEntries(rules![0]!.headers.map((h: any) => [h.key, h.value]))
    expect(headerMap['Strict-Transport-Security']).toContain('max-age=63072000')
    expect(headerMap['X-Content-Type-Options']).toBe('nosniff')
    expect(headerMap['X-Frame-Options']).toBe('DENY')
    expect(headerMap['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(headerMap['Permissions-Policy']).toContain('camera=()')
    expect(headerMap['Content-Security-Policy']).toContain("frame-ancestors 'none'")
    expect(headerMap['Content-Security-Policy']).toContain("object-src 'none'")
  })

  it('prevents order hijacking on create-order while safely transferring unconfirmed orders with valid cryptographic holdToken', async () => {
    const { OrdersRepository } = await import('@/lib/data/orders.repo')
    const now = Date.now()
    const grp = `hold_${now}_own`
    const seatIds = ['D1']
    const expiresAt = Number(grp.split('_')[1]) + 300000
    const validHoldToken = signHoldToken(grp, 'uid_guest_orig', seatIds, expiresAt)

    await OrdersRepository.createOrder({
      grp,
      uid: 'uid_guest_orig',
      routeId: 'AHM_PUN',
      tripId: 'AHM_PUN_0600',
      travelDate: '2026-12-03',
      busName: 'Uday Bus',
      seatIds,
      passengers: [{ seat: 'D1', name: 'Test User', age: 25, gender: 'male' }],
      pickup: { name: 'Office', pickupTime: '06:00' },
      drop: { name: 'Wakadewadi' },
      perSeatPaise: 20000,
      totalPaise: 20000,
      walletDebitPaise: 0,
      razorpayPaise: 20000,
      status: 'CREATED',
      razorpayOrderId: 'order_dev_existing',
      holdExpiresAt: now + 300000,
      holdExtended: true,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      schemaVersion: 1,
    })

    const attackerToken = createLocalSessionToken('uid_attacker')
    const attackerRes = await createOrderPOST(
      new Request('http://localhost/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${attackerToken}`,
        },
        body: JSON.stringify({
          grp,
          holdToken: 'dev_spoofed_token',
          useWallet: false,
          passengers: [{ seat: 'D1', name: 'Attacker', age: 28, gender: 'male' }],
          contactMobile: '9890066580',
        }),
      })
    )
    expect(attackerRes.status).toBe(403)
    const attackerBody = await attackerRes.json()
    expect(attackerBody.error?.message).toContain('Order belongs to another user')

    const ownerNewToken = createLocalSessionToken('uid_signed_in_user')
    const transferRes = await createOrderPOST(
      new Request('http://localhost/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ownerNewToken}`,
        },
        body: JSON.stringify({
          grp,
          holdToken: validHoldToken,
          useWallet: false,
          passengers: [{ seat: 'D1', name: 'Test User', age: 25, gender: 'male' }],
          contactMobile: '9890066580',
        }),
      })
    )
    expect(transferRes.status).toBe(200)
    const updatedOrder = await OrdersRepository.getOrder(grp)
    expect(updatedOrder?.uid).toBe('uid_signed_in_user')
  })

  it('allows logging in with mobile number even when registered under a custom email across devices', async () => {
    const regRes = await registerPOST(
      new Request('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Mobile Desktop Sync User',
          mobile: '9876512345',
          age: 26,
          gender: 'male',
          email: 'customuser@example.com',
          password: 'SyncPassword#1',
        }),
      })
    )
    expect(regRes.status).toBe(200)

    const mobileLoginRes = await loginPOST(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '9876512345',
          password: 'SyncPassword#1',
        }),
      })
    )
    expect(mobileLoginRes.status).toBe(200)
    const mobileLoginJson = await mobileLoginRes.json()
    expect(mobileLoginJson.profile?.email).toBe('customuser@example.com')
    expect(mobileLoginJson.profile?.passwordHash).toBeUndefined()

    const emailLoginRes = await loginPOST(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: 'customuser@example.com',
          password: 'SyncPassword#1',
        }),
      })
    )
    expect(emailLoginRes.status).toBe(200)
    const emailLoginJson = await emailLoginRes.json()
    expect(emailLoginJson.user?.uid).toBe(mobileLoginJson.user?.uid)
  })
})
