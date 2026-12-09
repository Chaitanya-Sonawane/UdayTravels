import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import { createLocalSessionToken } from '@/lib/auth/password'
import { sanitizeRedirectPath } from '@/lib/auth/client-auth'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { BUS_TEMPLATES } from '@/lib/domain/seats/bus-templates'
import { seatBus } from '@/lib/server/realtime-bus'

describe('Link-Change Security Guard & 100-Concurrent-User Resilience', () => {
  const origEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...origEnv }
  })

  it('blocks direct link changes to protected customer, ticket, driver, and debug pages without login', () => {
    const protectedUrls = [
      'https://udaytravels.com/bookings',
      'https://udaytravels.com/wallet',
      'https://udaytravels.com/profile',
      'https://udaytravels.com/passengers?route=AHM_PUN&date=2026-12-20&tripId=trip_AHM_PUN_0600',
      'https://udaytravels.com/seats?route=AHM_PUN&date=2026-12-20&tripId=trip_AHM_PUN_0600',
      'https://udaytravels.com/booking/summary',
      'https://udaytravels.com/review',
      'https://udaytravels.com/payment',
      'https://udaytravels.com/ticket/UT-AP-999999',
      'https://udaytravels.com/ticket/UT-AP-999999/cancel',
      'https://udaytravels.com/ticket/UT-AP-999999/cancel?mobile=9890066580',
    ]

    for (const url of protectedUrls) {
      const res = proxy(new NextRequest(url))
      expect(res.status).toBe(307)
      const loc = res.headers.get('location') || ''
      expect(loc).toContain('/login?redirect=')
    }

    // Forged/tampered session cookie must also be rejected
    const forgedReq = new NextRequest('https://udaytravels.com/bookings', {
      headers: { Cookie: 'uday_session=forged.payload.sig' },
    })
    const forgedRes = proxy(forgedReq)
    expect(forgedRes.status).toBe(307)
    expect(forgedRes.headers.get('location')).toContain('/login?redirect=')

    // Tampered driver token link redirects cleanly to /driver
    const badDriverRes = proxy(new NextRequest('https://udaytravels.com/driver/forged_driver_token_xyz'))
    expect(badDriverRes.status).toBe(307)
    expect(badDriverRes.headers.get('location')).toBe('https://udaytravels.com/driver')

    // Valid HMAC session cookie unlocks protected pages with strict no-store & anti-clickjacking headers
    const validToken = createLocalSessionToken('u_valid_99', { mobile: '9890066580' })
    const okRes = proxy(
      new NextRequest('https://udaytravels.com/bookings', {
        headers: { Cookie: `uday_session=${validToken}` },
      })
    )
    expect(okRes.status).toBe(200)
    expect(okRes.headers.get('x-frame-options')).toBe('DENY')
    expect(okRes.headers.get('cache-control')).toContain('no-store')

    // Scoped QR token lookup still allows direct ticket viewing
    const scopedRes = proxy(
      new NextRequest('https://udaytravels.com/ticket/UT-AP-999999?token=qr_signed_token_12345')
    )
    expect(scopedRes.status).toBe(200)
  })

  it('prevents open-redirect URL tampering via sanitizeRedirectPath', () => {
    expect(sanitizeRedirectPath('/bookings?filter=UPCOMING')).toBe('/bookings?filter=UPCOMING')
    expect(sanitizeRedirectPath('/passengers?route=AHM_PUN')).toBe('/passengers?route=AHM_PUN')
    expect(sanitizeRedirectPath('https://evil.example.com/phish')).toBeNull()
    expect(sanitizeRedirectPath('//evil.example.com')).toBeNull()
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBeNull()
    expect(sanitizeRedirectPath('/\\evil.example.com')).toBeNull()
  })

  it('handles 100 concurrent seat-hold requests atomically with zero double-booking', async () => {
    const tripId = `trip_AHM_PUN_0600_load_${Date.now()}`
    const date = '2026-12-25'
    const template = BUS_TEMPLATES.BUS_55
    const allSeats = template.allSeatIds
    const expiresAt = Date.now() + 5 * 60_000

    // 100 concurrent users racing across the 55-seat bus (45 duplicate collisions + 55 distinct seats)
    const requests = Array.from({ length: 100 }, (_, i) => {
      const seatId = allSeats[i % allSeats.length]!
      const uid = `u_load_${i}`
      const grp = `hold_load_${i}`
      const gender: 'M' | 'F' = 'M'
      return SeatsRepository.placeHold(tripId, date, [seatId], uid, grp, expiresAt, {
        template,
        passengers: [{ seatId, gender, age: 26 }],
        deviceId: `dev_${i}`,
        departureAt: Date.now() + 24 * 3600_000,
      })
        .then(() => ({ ok: true as const, uid, seatId }))
        .catch((err) => ({ ok: false as const, uid, seatId, code: err?.code }))
    })

    const results = await Promise.all(requests)
    const winners = results.filter((r) => r.ok)
    const losers = results.filter((r) => !r.ok)

    // Strictly at most 1 winner per seat and every seat can be won cleanly without internal aborts
    expect(winners.length).toBe(allSeats.length)
    expect(losers.length).toBe(100 - allSeats.length)
    const wonSeats = new Set(winners.map((w) => w.seatId))
    expect(wonSeats.size).toBe(allSeats.length)

    // Authoritative bus_seats document matches exact 1:1 seat ownership
    const finalBus = await SeatsRepository.getBusSeats(tripId, date)
    for (const w of winners) {
      expect(finalBus.seats[w.seatId]?.state).toBe('HELD')
      expect(finalBus.seats[w.seatId]?.heldBy).toBe(w.uid)
    }
  })

  it('allows 100+ concurrent SSE realtime listeners without MaxListeners limit warnings', () => {
    expect(seatBus.getMaxListeners()).toBe(0)
  })
})
