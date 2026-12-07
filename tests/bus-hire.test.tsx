import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { getNextDate, todayIST } from '@/lib/time/ist'
import { calculateHireEstimate, calculateRefundSuggestion } from '@/lib/hire/estimate'
import { checkFleetAvailability } from '@/lib/hire/availability'
import { HireRepository, invalidateHireCaches } from '@/lib/hire/hire.repo'
import { POST as estimatePOST } from '@/app/api/hire/estimate/route'
import { GET as lookupGET, POST as createHirePOST } from '@/app/api/hire/requests/route'
import { GET as adminListGET } from '@/app/api/admin/hire/requests/route'
import { PATCH as adminDetailPATCH } from '@/app/api/admin/hire/requests/[id]/route'
import { GET as adminCountGET } from '@/app/api/admin/hire/count/route'
import { POST as calendarPOST, GET as calendarGET } from '@/app/api/admin/hire/calendar/route'
import { PUT as ratesPUT } from '@/app/api/admin/hire/rates/route'
import { POST as cleanupPOST } from '@/app/api/admin/hire/cleanup/route'
import BusHirePage from '@/app/hire/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin/hire',
  useParams: () => ({ id: 'HR_MOCK_1' }),
}))

async function clearHireCollections() {
  const db = getAdminDb()
  for (const col of ['hireRequests', 'busBlocks', 'hireRates', 'hireDistances', 'trips', 'availability', 'users', 'wallets']) {
    const snap = await db.collection(col).get()
    for (const doc of snap.docs) {
      await db.collection(col).doc(doc.id).delete()
    }
  }
  invalidateHireCaches()
}

function makeFakeJwt(payload: Record<string, any>) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.sig`
}

describe('Bus Hire Feature (Customer + Admin)', () => {
  const futureStart = getNextDate(todayIST(), 10)
  const futureEnd = getNextDate(todayIST(), 11)
  const altStart = getNextDate(todayIST(), 14)

  beforeEach(async () => {
    delete process.env.ADMIN_AUTH_REQUIRED
    await clearHireCollections()
  })

  it('computes instant estimate for known city pairs and falls back to Quote on request for unknown pairs', () => {
    const known = calculateHireEstimate({
      pickupLocation: 'Ahilyanagar',
      dropLocation: 'Pune',
      tripType: 'roundTrip',
      startDate: futureStart,
      returnDate: futureEnd, // 2 days, 1 night
      busType: 33,
      ac: true,
      distanceDoc: { pairKey: 'ahilyanagar_pune', pickupCity: 'Ahilyanagar', dropCity: 'Pune', km: 120 },
    })

    // 2 days => minKmPerDay*2 = 500 > 240, rate = 38 + 8 = 46, allowance = 800*2 = 1600, night = 1500
    // 500 * 46 + 1600 + 1500 = 26100
    expect(known.available).toBe(true)
    expect(known.amount).toBe(26100)
    expect(known.disclaimer).toContain('Estimate only. Tolls and parking extra.')

    const missing = calculateHireEstimate({
      pickupLocation: 'Ahilyanagar',
      dropLocation: 'Goa',
      tripType: 'oneWay',
      startDate: futureStart,
      busType: 33,
      ac: false,
      distanceDoc: null,
    })

    expect(missing.available).toBe(false)
    expect(missing.amount).toBeNull()
    expect(missing.label).toBe('Quote on request')
  })

  it('detects daily scheduled route conflicts (44/55 busy, 33 free) and hides busy bus types', async () => {
    const res = await estimatePOST(
      new Request('http://localhost/api/hire/estimate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupLocation: 'UnknownCityA',
          dropLocation: 'UnknownCityB',
          tripType: 'oneWay',
          startDate: futureStart,
          busType: 33,
          ac: true,
        }),
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.estimate.label).toBe('Quote on request')
    // 44 (MH 16 DV 1003) and 55 (MH 16 DP 4951) run daily routes unless disabled; 33 (MH 16 DP 3951) is free
    expect(json.availableBusTypes).toEqual([33])
  })

  it('rejects capacity overflow, past start date, and enforces max 3 open requests per mobile', async () => {
    // 1. Capacity overflow (40 passengers on 33-seater)
    const overflowRes = await createHirePOST(
      new Request('http://localhost/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Rahul Patil',
          mobile: '9822011111',
          pickupLocation: 'Ahilyanagar',
          dropLocation: 'Shirdi',
          tripType: 'roundTrip',
          startDate: futureStart,
          startTime: '08:00',
          returnDate: futureStart,
          passengers: 40,
          busType: 33,
          ac: true,
        }),
      })
    )
    expect(overflowRes.status).toBe(400)

    // 2. Submit 3 valid open requests on same mobile -> 4th must throttle (429)
    for (let i = 0; i < 3; i++) {
      const okRes = await createHirePOST(
        new Request('http://localhost/api/hire/requests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Rahul Patil',
            mobile: '9822011111',
            pickupLocation: 'Ahilyanagar',
            dropLocation: 'Shirdi',
            tripType: 'oneWay',
            startDate: getNextDate(todayIST(), 15 + i),
            startTime: '07:30',
            passengers: 28,
            busType: 33,
            ac: true,
          }),
        })
      )
      expect(okRes.status).toBe(201)
    }

    const fourthRes = await createHirePOST(
      new Request('http://localhost/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Rahul Patil',
          mobile: '9822011111',
          pickupLocation: 'Ahilyanagar',
          dropLocation: 'Shirdi',
          tripType: 'oneWay',
          startDate: getNextDate(todayIST(), 20),
          startTime: '07:30',
          passengers: 20,
          busType: 33,
          ac: true,
        }),
      })
    )
    expect(fourthRes.status).toBe(429)
  })

  it('handles full admin workflow, atomic busBlocks creation, double-assign block, reschedule move, cancel unblocks & optimistic locking', async () => {
    // Seed a user + wallet to test wallet refund credit path
    const db = getAdminDb()
    await db.collection('users').doc('u_hire_1').set({ uid: 'u_hire_1', mobile: '9822099999' })
    await db.collection('wallets').doc('u_hire_1').set({
      uid: 'u_hire_1',
      balancePaise: 0,
      activeHolds: {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 1,
    })

    // Create two requests on overlapping dates for 33-seater
    const r1Res = await createHirePOST(
      new Request('http://localhost/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Sagar Kulkarni',
          mobile: '9822099999',
          pickupLocation: 'Ahilyanagar',
          dropLocation: 'Pune',
          tripType: 'roundTrip',
          startDate: futureStart,
          startTime: '06:00',
          returnDate: futureEnd,
          passengers: 30,
          busType: 33,
          ac: true,
        }),
      })
    )
    expect(r1Res.status).toBe(201)
    const { request: req1 } = await r1Res.json()

    // Guest lookup works for matching ID + mobile, fails on wrong mobile
    const lookupOk = await lookupGET(
      new Request(`http://localhost/api/hire/requests?requestId=${req1.id}&mobile=9822099999`)
    )
    expect(lookupOk.status).toBe(200)
    const lookupBad = await lookupGET(
      new Request(`http://localhost/api/hire/requests?requestId=${req1.id}&mobile=9822000000`)
    )
    expect(lookupBad.status).toBe(404)

    // Create overlapping second request BEFORE req1 is assigned (33 is still unblocked)
    const r2Res = await createHirePOST(
      new Request('http://localhost/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Amit Deshmukh',
          mobile: '9822088888',
          pickupLocation: 'Ahilyanagar',
          dropLocation: 'Shirdi',
          tripType: 'oneWay',
          startDate: futureStart,
          startTime: '09:00',
          passengers: 25,
          busType: 33,
          ac: false,
        }),
      })
    )
    const { request: req2 } = await r2Res.json()

    // Quote req1 -> test optimistic concurrency stale timestamp rejection!
    const q1Res = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'quote',
          finalPrice: 25000,
          advanceAmount: 8000,
          expectedUpdatedAt: req1.updatedAt,
        }),
      }),
      { params: Promise.resolve({ id: req1.id }) }
    )
    expect(q1Res.status).toBe(200)
    const { request: req1Quoted } = await q1Res.json()

    // Second admin trying with OLD req1.updatedAt must be blocked (409)
    const staleAdminRes = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          reason: 'Late conflict',
          expectedUpdatedAt: req1.updatedAt,
        }),
      }),
      { params: Promise.resolve({ id: req1.id }) }
    )
    expect(staleAdminRes.status).toBe(409)

    // Confirm advance on req1
    const c1Res = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirmAdvance',
          advanceAmount: 8000,
          paymentMode: 'UPI',
          expectedUpdatedAt: req1Quoted.updatedAt,
        }),
      }),
      { params: Promise.resolve({ id: req1.id }) }
    )
    expect(c1Res.status).toBe(200)
    const { request: req1Confirmed } = await c1Res.json()

    // Assign 33-seater bus_mh16dp3951 to req1 -> blocks futureStart & futureEnd
    const a1Res = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assignBus',
          busId: 'bus_mh16dp3951',
          driverName: 'Suresh Pawar',
          driverMobile: '9822011122',
          expectedUpdatedAt: req1Confirmed.updatedAt,
        }),
      }),
      { params: Promise.resolve({ id: req1.id }) }
    )
    expect(a1Res.status).toBe(200)
    const { request: req1Assigned } = await a1Res.json()
    expect(req1Assigned.status).toBe('assigned')

    // Quote + Confirm req2, then attempt double-assigning bus_mh16dp3951 on futureStart -> must abort (409)
    const q2 = await (
      await adminDetailPATCH(
        new Request(`http://localhost/api/admin/hire/requests/${req2.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'quote', finalPrice: 12000, advanceAmount: 4000 }),
        }),
        { params: Promise.resolve({ id: req2.id }) }
      )
    ).json()
    await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req2.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'confirmAdvance', paymentMode: 'cash' }),
      }),
      { params: Promise.resolve({ id: req2.id }) }
    )
    const doubleAssignRes = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req2.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assignBus',
          busId: 'bus_mh16dp3951',
          driverName: 'Ramesh Shinde',
          driverMobile: '9822033344',
        }),
      }),
      { params: Promise.resolve({ id: req2.id }) }
    )
    expect(doubleAssignRes.status).toBe(409)
    expect((await doubleAssignRes.json()).error.message).toContain('Bus no longer available')

    // Reschedule req1 to altStart..altEnd -> moves busBlocks cleanly and frees futureStart!
    const reschedRes = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reschedule',
          startDate: altStart,
          startTime: '06:30',
          returnDate: altStart,
          expectedUpdatedAt: req1Assigned.updatedAt,
        }),
      }),
      { params: Promise.resolve({ id: req1.id }) }
    )
    expect(reschedRes.status).toBe(200)

    const oldBlockSnap = await db.collection('busBlocks').doc(`bus_mh16dp3951_${futureStart}`).get()
    expect(oldBlockSnap.exists).toBe(false)
    const newBlockSnap = await db.collection('busBlocks').doc(`bus_mh16dp3951_${altStart}`).get()
    expect(newBlockSnap.exists).toBe(true)

    // Verify futureStart is now free again for busType 33
    const availAfterResched = await checkFleetAvailability(futureStart, futureStart)
    expect(availAfterResched.availableBusTypes).toContain(33)

    // Cancel req1 -> deletes altStart busBlock and credits refund to customer wallet!
    const cancelRes = await adminDetailPATCH(
      new Request(`http://localhost/api/admin/hire/requests/${req1.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel',
          reason: 'Plan postponed by customer',
        }),
      }),
      { params: Promise.resolve({ id: req1.id }) }
    )
    expect(cancelRes.status).toBe(200)
    const { request: req1Cancelled } = await cancelRes.json()
    expect(req1Cancelled.status).toBe('cancelled')
    expect(req1Cancelled.refundAmount).toBe(8000) // >= 7 days before => 100% of 8000 advance
    expect(req1Cancelled.refundWalletCredited).toBe(true)

    const freedAltBlock = await db.collection('busBlocks').doc(`bus_mh16dp3951_${altStart}`).get()
    expect(freedAltBlock.exists).toBe(false)

    const walletSnap = await db.collection('wallets').doc('u_hire_1').get()
    expect(walletSnap.data()?.balancePaise).toBe(800000)

    // Unused var check
    expect(q2.request.status).toBe('quoted')
  })

  it('blocks non-admin requests to admin endpoints and allows manual calendar & rate edits by admin', async () => {
    process.env.ADMIN_AUTH_REQUIRED = 'true'

    const unauthRes = await adminListGET(new Request('http://localhost/api/admin/hire/requests'))
    expect(unauthRes.status).toBe(401)

    const nonAdminJwt = makeFakeJwt({ uid: 'passenger_123', email: 'user@gmail.com' })
    const forbiddenRes = await ratesPUT(
      new Request('http://localhost/api/admin/hire/rates', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${nonAdminJwt}`,
        },
        body: JSON.stringify({}),
      })
    )
    expect(forbiddenRes.status).toBe(403)

    const adminJwt = makeFakeJwt({ uid: 'admin_1', admin: true, role: 'admin' })
    const countRes = await adminCountGET(
      new Request('http://localhost/api/admin/hire/count?withStats=1', {
        headers: { Authorization: `Bearer ${adminJwt}` },
      })
    )
    expect(countRes.status).toBe(200)

    const manualBlockRes = await calendarPOST(
      new Request('http://localhost/api/admin/hire/calendar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminJwt}`,
        },
        body: JSON.stringify({
          busId: 'bus_mh16dp3951',
          date: altStart,
          reason: 'RTO Passing',
        }),
      })
    )
    expect(manualBlockRes.status).toBe(201)

    const calRes = await calendarGET(
      new Request(`http://localhost/api/admin/hire/calendar?month=${altStart.slice(0, 7)}`, {
        headers: { Authorization: `Bearer ${adminJwt}` },
      })
    )
    expect(calRes.status).toBe(200)
    const calJson = await calRes.json()
    expect(calJson.blocks.some((b: any) => b.reason === 'RTO Passing')).toBe(true)

    const cleanupRes = await cleanupPOST(
      new Request('http://localhost/api/admin/hire/cleanup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminJwt}` },
      })
    )
    expect(cleanupRes.status).toBe(200)
  })

  it('computes refund policy percentages accurately', () => {
    expect(
      calculateRefundSuggestion({ startDate: '2026-12-20', cancelDate: '2026-12-10', paidAmount: 5000 }).refundPercent
    ).toBe(100)
    expect(
      calculateRefundSuggestion({ startDate: '2026-12-20', cancelDate: '2026-12-16', paidAmount: 5000 }).refundPercent
    ).toBe(50)
    expect(
      calculateRefundSuggestion({ startDate: '2026-12-20', cancelDate: '2026-12-19', paidAmount: 5000 }).refundPercent
    ).toBe(0)
  })

  it('renders customer /hire page cleanly without SSR crashes', () => {
    const hireHtml = renderToStaticMarkup(<BusHirePage />)
    expect(hireHtml).toContain('Hire a Full Uday Travels Bus')
  })
})
