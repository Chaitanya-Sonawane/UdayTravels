import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import { createLocalSessionToken } from '@/lib/auth/password'
import { verifyHoldToken } from '@/lib/domain/seats/hold'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { GET as overviewGET } from '@/app/api/admin/overview/route'
import { GET as routePassengersGET } from '@/app/api/admin/route-passengers/route'
import { GET as cancellationsGET } from '@/app/api/admin/cancellations/route'
import { GET as scheduleGET } from '@/app/api/admin/schedule/route'
import { POST as manualBookingPOST } from '@/app/api/admin/manual-booking/route'
import { POST as overrideCancelPOST } from '@/app/api/admin/override-cancel/route'
import { GET as manifestGET } from '@/app/api/admin/manifest/route'
import { GET as manifestPdfGET } from '@/app/api/admin/manifest/pdf/route'
import { GET as adminPaymentsGET } from '@/app/api/admin/payments/route'
import { GET as adminTicketsGET } from '@/app/api/admin/tickets/route'
import { POST as adminLoginPOST } from '@/app/api/admin/auth/login/route'
import { GET as adminSessionGET } from '@/app/api/admin/auth/session/route'
import { POST as adminLogoutPOST } from '@/app/api/admin/auth/logout/route'
import { POST as devCreateOrderPOST } from '@/app/api/create-order/route'
import { POST as devVerifyPaymentPOST } from '@/app/api/verify-payment/route'
import { GET as ticketDetailGET } from '@/app/api/tickets/[ticketNo]/route'
import { GET as bookingsGET } from '@/app/api/bookings/route'

describe('API Gateway Runtime Enforcement & Security Controls', () => {
  const origEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...origEnv }
  })

  it('locks down all admin routes against unauthenticated access and blocks admin email-substring privilege escalation', async () => {
    process.env.ADMIN_AUTH_REQUIRED = 'true'
    process.env.ADMIN_SECRET_KEY = 'prod_strong_admin_secret_key_998877'

    const adminChecks: Array<Promise<Response>> = [
      overviewGET(new Request('http://localhost/api/admin/overview')),
      routePassengersGET(new Request('http://localhost/api/admin/route-passengers')),
      cancellationsGET(new Request('http://localhost/api/admin/cancellations')),
      scheduleGET(new Request('http://localhost/api/admin/schedule')),
      manualBookingPOST(
        new Request('http://localhost/api/admin/manual-booking', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
      ),
      overrideCancelPOST(
        new Request('http://localhost/api/admin/override-cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticketNo: 'UT-TEST' }),
        })
      ),
      manifestGET(new Request('http://localhost/api/admin/manifest?tripId=AHM_PUN_0600')),
      manifestPdfGET(new Request('http://localhost/api/admin/manifest/pdf?tripId=AHM_PUN_0600')),
      adminPaymentsGET(new Request('http://localhost/api/admin/payments')),
      adminTicketsGET(new Request('http://localhost/api/admin/tickets?q=test')),
    ]

    const responses = await Promise.all(adminChecks)
    for (const res of responses) {
      expect(res.status).toBe(401)
      expect(res.headers.get('X-Request-Id')).toBeTruthy()
      expect(res.headers.get('X-Gateway-Policy')).toBeTruthy()
    }

    // Privilege escalation check: an attacker with "admin" inside their email must receive 403
    const attackerToken = createLocalSessionToken('u_attacker_99', {
      email: 'attackeradmin@gmail.com',
      mobile: '9876500001',
    })
    const escRes = await overviewGET(
      new Request('http://localhost/api/admin/overview', {
        headers: { Authorization: `Bearer ${attackerToken}` },
      })
    )
    expect(escRes.status).toBe(403)
  })

  it('issues HttpOnly admin cookie via /api/admin/auth/login, unlocks admin routes, and clears on logout', async () => {
    process.env.ADMIN_AUTH_REQUIRED = 'true'
    process.env.ADMIN_SECRET_KEY = 'super_secure_admin_passkey_2026'

    const badLogin = await adminLoginPOST(
      new Request('http://localhost/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passkey: 'wrong_key' }),
      })
    )
    expect(badLogin.status).toBe(401)

    const goodLogin = await adminLoginPOST(
      new Request('http://localhost/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passkey: 'super_secure_admin_passkey_2026' }),
      })
    )
    expect(goodLogin.status).toBe(200)
    const setCookie = goodLogin.headers.get('set-cookie') || ''
    expect(setCookie).toContain('uday_admin_token=')
    expect(setCookie).toContain('HttpOnly')

    const cookiePair = setCookie.split(';')[0]!
    const sessionRes = await adminSessionGET(
      new Request('http://localhost/api/admin/auth/session', {
        headers: { Cookie: cookiePair },
      })
    )
    const sessionJson = await sessionRes.json()
    expect(sessionJson.authenticated).toBe(true)

    const ticketsRes = await adminTicketsGET(
      new Request('http://localhost/api/admin/tickets?q=NO_MATCH', {
        headers: { Cookie: cookiePair },
      })
    )
    expect(ticketsRes.status).toBe(200)

    const logoutRes = await adminLogoutPOST(
      new Request('http://localhost/api/admin/auth/logout', { method: 'POST' })
    )
    expect(logoutRes.status).toBe(200)
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0')
  })

  it('disables dev/test payment endpoints and dev_/mock_ hold-token bypasses strictly in production', async () => {
    ;(process.env as any).NODE_ENV = 'production'
    delete process.env.VITEST
    process.env.HOLD_SIGNING_SECRET = 'prod_hold_secret_key_min_length_32'

    expect(verifyHoldToken('dev_forged_token', 'hold_123', 'u_1', ['A1'], Date.now() + 60_000)).toBe(
      false
    )
    expect(verifyHoldToken('mock_forged_token', 'hold_123', 'u_1', ['A1'], Date.now() + 60_000)).toBe(
      false
    )

    const devOrderRes = await devCreateOrderPOST(
      new Request('https://udaytravels.com/api/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: 100 }),
      })
    )
    expect(devOrderRes.status).toBe(404)

    const devVerifyRes = await devVerifyPaymentPOST(
      new Request('https://udaytravels.com/api/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
    )
    expect(devVerifyRes.status).toBe(404)

    const proxyBlockedRes = proxy(new NextRequest('https://udaytravels.com/api/create-order', { method: 'POST' }))
    expect(proxyBlockedRes.status).toBe(404)
  })

  it('prevents ticket PII IDOR/enumeration across bookings and tickets APIs', async () => {
    const ticketNo = `UT-SEC-${Date.now()}`
    await TicketsRepository.saveTicket({
      ticketNo,
      pnr: ticketNo,
      grp: `grp_${Date.now()}`,
      uid: 'u_owner_real',
      route: {
        routeId: 'AHM_PUN',
        name: 'Ahilyanagar -> Pune',
        origin: 'Ahilyanagar',
        destination: 'Pune',
        distanceKm: 120,
      },
      tripId: 'AHM_PUN_0600',
      travelDate: '2026-12-10',
      departureTime: '06:00',
      arrivalTime: '08:45',
      bus: { busId: 'b1', busName: 'Uday Bus', busNumber: 'MH 16 DP 4951', seatLayout: '2+3' },
      pickup: { pointId: 'p1', name: 'Office', pickupTime: '06:00' },
      drop: { pointId: 'd1', name: 'Wakadewadi' },
      passengers: [{ seat: 'L1', name: 'Private Passenger', age: 30, gender: 'male' }],
      contact: { mobile: '9822098765', email: 'owner@example.com' },
      fare: { perSeatPaise: 20000, seatsCount: 1, totalPaise: 20000, walletDebitPaise: 0, razorpayPaise: 20000 },
      payment: { paymentId: 'pay_1', orderId: 'ord_1', status: 'CAPTURED', paidAt: new Date().toISOString() },
      status: 'CONFIRMED',
      qrToken: 'signed_qr_token_secret_123',
      bookedAt: new Date().toISOString(),
      schemaVersion: 1,
    } as any)

    // 1. Unauthenticated /api/tickets/[ticketNo] blocked
    const anonTicket = await ticketDetailGET(
      new Request(`http://localhost/api/tickets/${ticketNo}`),
      { params: Promise.resolve({ ticketNo }) }
    )
    expect(anonTicket.status).toBe(403)

    // 2. Wrong user Bearer blocked
    const wrongToken = createLocalSessionToken('u_stranger_2')
    const wrongTicket = await ticketDetailGET(
      new Request(`http://localhost/api/tickets/${ticketNo}`, {
        headers: { Authorization: `Bearer ${wrongToken}` },
      }),
      { params: Promise.resolve({ ticketNo }) }
    )
    expect(wrongTicket.status).toBe(403)

    // 3. Unauthenticated /api/bookings?ticketNo= blocked
    const anonSearch = await bookingsGET(
      new Request(`http://localhost/api/bookings?ticketNo=${ticketNo}`)
    )
    expect(anonSearch.status).toBe(401)

    // 4. Stranger searching ticketNo sees empty array (no leak)
    const strangerSearch = await bookingsGET(
      new Request(`http://localhost/api/bookings?ticketNo=${ticketNo}`, {
        headers: { Authorization: `Bearer ${wrongToken}` },
      })
    )
    expect(strangerSearch.status).toBe(200)
    expect((await strangerSearch.json()).tickets).toEqual([])

    // 5. Real owner succeeds
    const ownerToken = createLocalSessionToken('u_owner_real')
    const ownerTicket = await ticketDetailGET(
      new Request(`http://localhost/api/tickets/${ticketNo}`, {
        headers: { Authorization: `Bearer ${ownerToken}` },
      }),
      { params: Promise.resolve({ ticketNo }) }
    )
    expect(ownerTicket.status).toBe(200)

    // 6. Scoped mobile lookup also succeeds
    const mobileLookup = await ticketDetailGET(
      new Request(`http://localhost/api/tickets/${ticketNo}?mobile=9822098765`),
      { params: Promise.resolve({ ticketNo }) }
    )
    expect(mobileLookup.status).toBe(200)

    // 7. Scoped QR token lookup (used by Admin Open Ticket & share links) succeeds
    const tokenLookup = await ticketDetailGET(
      new Request(`http://localhost/api/tickets/${ticketNo}?token=signed_qr_token_secret_123`),
      { params: Promise.resolve({ ticketNo }) }
    )
    expect(tokenLookup.status).toBe(200)

    // 8. Admin manual-booked TicketDoc schema (contactMobile at root + uday_admin_token cookie) succeeds
    const manualTicketNo = 'UT-AP-ADM99'
    await TicketsRepository.saveTicket({
      ticketNo: manualTicketNo,
      grp: 'manual_grp_1',
      uid: 'admin_manual_booking',
      status: 'CONFIRMED',
      route: { from: 'Ahilyanagar', to: 'Pune', routeId: 'AHM_PUN' },
      travelDate: '2026-12-25',
      tripId: 'AHM_PUN_0600',
      busName: 'Uday Bus',
      busNumber: 'MH 16 DP 4951',
      seatLayout: '3+2 Seater',
      pickup: { name: 'Office', time: '06:00', pickupTime: '06:00' },
      drop: { name: 'Wakadewadi' },
      passengers: [{ seat: 'A1', title: '', name: 'Test Admin Pax', age: 28, gender: 'male' }],
      contactMobile: '9890011223',
      fare: { perSeatPaise: 20000, seats: 1, totalPaise: 20000, taxesPaise: 0 },
      payment: { method: 'Cash at Counter', walletDebitPaise: 0, razorpayPaise: 20000, paidAt: new Date().toISOString() },
      bookedAt: new Date().toISOString(),
      qrToken: 'qr_manual_tok_99',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 1,
    })

    const manualMobileLookup = await ticketDetailGET(
      new Request(`http://localhost/api/tickets/${manualTicketNo}?mobile=9890011223`),
      { params: Promise.resolve({ ticketNo: manualTicketNo }) }
    )
    expect(manualMobileLookup.status).toBe(200)
  })

  it('enforces CSRF cross-site rejection and payload byte ceiling inside gateway', async () => {
    const crossSiteRes = await overrideCancelPOST(
      new Request('https://udaytravels.com/api/admin/override-cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-phishing.example.com',
        },
        body: JSON.stringify({ ticketNo: 'UT-1' }),
      })
    )
    expect(crossSiteRes.status).toBe(403)

    const hugePayload = JSON.stringify({ ticketNo: 'A'.repeat(600 * 1024) })
    const largeRes = await overrideCancelPOST(
      new Request('http://localhost/api/admin/override-cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(hugePayload)),
        },
        body: hugePayload,
      })
    )
    expect(largeRes.status).toBe(413)
  })
})
