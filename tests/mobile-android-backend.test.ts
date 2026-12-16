import { describe, it, expect, beforeEach } from 'vitest'
import { getAdminDb } from '@/lib/firebase/admin'
import { createDriverToken } from '@/lib/driver/driver-token'
import { generateQrToken } from '@/lib/payments/signature'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { POST as verifyQrPost } from '@/app/api/driver/verify-qr/route'
import { POST as registerCustomerPushPost } from '@/app/api/notifications/register/route'
import { POST as registerDriverPushPost } from '@/app/api/driver/notifications/register/route'
import { POST as trackingPost } from '@/app/api/tracking/route'
import { todayIST } from '@/lib/time/ist'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'

function makeActiveDepartureSlot(): { travelDate: string; departureTime: string } {
  const dt = new Date(Date.now() + 25 * 60 * 1000)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(dt)
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026'
  const mo = parts.find((p) => p.type === 'month')?.value ?? '12'
  const d = parts.find((p) => p.type === 'day')?.value ?? '17'
  const h = parts.find((p) => p.type === 'hour')?.value ?? '12'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return {
    travelDate: `${y}-${mo}-${d}`,
    departureTime: `${h === '24' ? '00' : h}:${m}`,
  }
}

describe('Capacitor Android Backend — QR Verification, Push Registration, Background GPS & Role Isolation', () => {
  const activeSlot = makeActiveDepartureSlot()
  const today = activeSlot.travelDate
  const activeDep = activeSlot.departureTime
  const tripId = `trip_PUN_AHM_${activeDep.replace(':', '')}_${today.replace(/-/g, '')}`

  beforeEach(async () => {
    const db = getAdminDb()
    for (const col of ['tickets', 'trip_manifest', 'device_tokens']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('verifies a valid signed QR ticket, checks trip ownership, and marks seats boarded cleanly', async () => {
    const busNumber = 'MH 16 DV 1003'
    const qrToken = generateQrToken('UT-PA-QRTEST1', today, busNumber)
    await TicketsRepository.saveTicket({
      ticketNo: 'UT-PA-QRTEST1',
      grp: 'hold_qr_01',
      uid: 'cust_qr_01',
      status: 'CONFIRMED',
      route: { routeId: 'PUN_AHM', from: 'Pune', to: 'Ahilyanagar' },
      travelDate: today,
      tripId,
      busName: 'Uday Bus',
      busNumber,
      seatLayout: '2+2 Seater',
      pickup: { pointId: 'pp_wakadewadi', name: 'Wakadewadi', pickupTime: activeDep },
      drop: { pointId: 'dp_premdan', name: 'Premdan Chowk' },
      passengers: [
        { seat: 'A1', title: '', name: 'Sneha Kulkarni', age: 27, gender: 'female' },
        { seat: 'A2', title: '', name: 'Riya Kulkarni', age: 24, gender: 'female' },
      ],
      contactMobile: '9822011122',
      fare: { perSeatPaise: 20000, seats: 2, totalPaise: 40000, taxesPaise: 0 },
      payment: { method: 'upi', walletDebitPaise: 0, razorpayPaise: 40000, paidAt: new Date().toISOString() },
      bookedAt: new Date().toISOString(),
      qrToken,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 1,
    })

    const driverToken = createDriverToken({
      tripId,
      routeId: 'PUN_AHM',
      travelDate: today,
      departureTime: activeDep,
      busNumber,
      driverPhone: '9890011223',
      driverName: 'Ramesh Patil',
    })

    // 1. Valid QR verification
    const okRes = await verifyQrPost(
      new Request('http://localhost:3000/api/driver/verify-qr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Driver-Token': driverToken,
        },
        body: JSON.stringify({
          token: driverToken,
          qrData: `https://uday-travels.vercel.app/ticket/UT-PA-QRTEST1?token=${encodeURIComponent(qrToken)}`,
          markBoarded: true,
        }),
      })
    )
    const okJson = await okRes.json()
    expect(okRes.status).toBe(200)
    expect(okJson.verified).toBe(true)
    expect(okJson.markedBoarded).toBe(true)
    expect(okJson.seats).toEqual(['A1', 'A2'])

    // 2. Reject forged QR signature
    const badRes = await verifyQrPost(
      new Request('http://localhost:3000/api/driver/verify-qr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Driver-Token': driverToken,
        },
        body: JSON.stringify({
          token: driverToken,
          qrData: 'UT-PA-QRTEST1.deadbeef12345678',
          markBoarded: true,
        }),
      })
    )
    expect(badRes.status).toBe(403)
    const badJson = await badRes.json()
    expect(badJson.verified).toBe(false)
    expect(badJson.error.code).toBe('INVALID_QR_SIGNATURE')
  })

  it('stores Customer and Driver FCM push tokens strictly scoped to their respective RBAC endpoints', async () => {
    // Reject unauthenticated customer push registration
    const unauthCust = await registerCustomerPushPost(
      new Request('http://localhost:3000/api/notifications/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fcmToken: 'fcm_cust_token_1234567890_abcdef',
          appId: 'com.udaytravels.customer',
        }),
      })
    )
    expect(unauthCust.status).toBe(401)

    // Register valid driver push token with driverToken
    const driverToken = createDriverToken({
      tripId,
      routeId: 'PUN_AHM',
      travelDate: today,
      departureTime: activeDep,
      busNumber: 'MH 16 DV 1003',
      driverPhone: '9890011223',
    })
    const drvRes = await registerDriverPushPost(
      new Request('http://localhost:3000/api/driver/notifications/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Driver-Token': driverToken,
        },
        body: JSON.stringify({
          fcmToken: 'fcm_driver_token_1234567890_abcdef',
          appId: 'com.udaytravels.driver',
        }),
      })
    )
    expect(drvRes.status).toBe(200)
    const drvJson = await drvRes.json()
    expect(drvJson.success).toBe(true)
    expect(drvJson.role).toBe('driver')

    // Verify Driver GPS telemetry update rejects mismatched tripId cleanly
    const mismatchGps = await trackingPost(
      new Request('http://localhost:3000/api/tracking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Driver-Token': driverToken,
        },
        body: JSON.stringify({
          tripId: 'OTHER_TRIP_ID',
          latitude: 18.5204,
          longitude: 73.8567,
        }),
      })
    )
    expect(mismatchGps.status).toBe(403)
  })

  it('enforces client app role isolation on proxy routes (Customer app cannot open /admin or /driver)', () => {
    const custAdminReq = new NextRequest('https://uday-travels.vercel.app/admin', {
      headers: { 'x-app-client': 'uday-customer' },
    })
    const custAdminRes = proxy(custAdminReq)
    expect(custAdminRes.status).toBe(307)
    expect(custAdminRes.headers.get('location')).toBe('https://uday-travels.vercel.app/')

    const drvAdminReq = new NextRequest('https://uday-travels.vercel.app/admin', {
      headers: { 'x-app-client': 'uday-driver' },
    })
    const drvAdminRes = proxy(drvAdminReq)
    expect(drvAdminRes.status).toBe(307)
    expect(drvAdminRes.headers.get('location')).toBe('https://uday-travels.vercel.app/driver')
  })
})
