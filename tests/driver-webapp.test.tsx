import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('next/navigation', () => ({
  useParams: () => ({ token: 'sample-token' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

import {
  createDriverToken,
  verifyDriverToken,
  evaluateDriverAccessWindow,
} from '@/lib/driver/driver-token'
import { POST as generateDriverLinkHandler } from '@/app/api/admin/driver-link/route'
import {
  GET as driverManifestGetHandler,
  PATCH as driverManifestPatchHandler,
} from '@/app/api/driver/manifest/route'
import { GET as routePassengersGetHandler } from '@/app/api/admin/route-passengers/route'
import { POST as manualBookingHandler } from '@/app/api/admin/manual-booking/route'
import { SeatsRepository } from '@/lib/data/seats.repo'
import DriverPortalRestrictedPage from '@/app/driver/page'

describe('Admin-Only Driver Webapp Link & 1-Hour Unlock Window', () => {
  it('signs and verifies admin driver tokens and rejects tampered tokens', () => {
    const token = createDriverToken({
      tripId: 'trip_AHM_PUN_0630_20261203',
      routeId: 'AHM_PUN',
      travelDate: '2026-12-03',
      departureTime: '06:30',
      busNumber: 'MH 16 DP 4951',
      driverName: 'Rajesh Pawar',
    })

    const decoded = verifyDriverToken(token)
    expect(decoded).not.toBeNull()
    expect(decoded?.tripId).toBe('trip_AHM_PUN_0630_20261203')
    expect(decoded?.driverName).toBe('Rajesh Pawar')

    expect(verifyDriverToken(`${token}tamper`)).toBeNull()
    expect(verifyDriverToken('invalid.token')).toBeNull()
  })

  it('unlocks driver access strictly 1 hour before trip start (or on admin preview)', () => {
    const payload = {
      travelDate: '2026-12-03',
      departureTime: '06:30',
      adminPreview: false,
    }

    // 61 minutes before 06:30 IST -> 05:29 IST -> TOO_EARLY
    const atTMinus61 = new Date('2026-12-03T05:29:00+05:30')
    const earlyEval = evaluateDriverAccessWindow(payload, atTMinus61)
    expect(earlyEval.status).toBe('TOO_EARLY')
    expect(earlyEval.effectiveUnlocked).toBe(false)
    expect(earlyEval.unlockTimeLabel).toBe('05:30 AM')

    // Exactly 60 minutes (1 hour) before 06:30 IST -> 05:30 IST -> ACTIVE
    const atTMinus60 = new Date('2026-12-03T05:30:00+05:30')
    const activeEval = evaluateDriverAccessWindow(payload, atTMinus60)
    expect(activeEval.status).toBe('ACTIVE')
    expect(activeEval.effectiveUnlocked).toBe(true)

    // Admin Preview bypasses TOO_EARLY wait
    const previewEval = evaluateDriverAccessWindow({ ...payload, adminPreview: true }, atTMinus61)
    expect(previewEval.effectiveUnlocked).toBe(true)
  })

  it('generates driver dispatch links from /api/admin/driver-link and enforces auth + 1-hour gate on /api/driver/manifest', async () => {
    // Unauthenticated request blocked
    const unauthRes = await driverManifestGetHandler(
      new Request('http://localhost:3000/api/driver/manifest')
    )
    expect(unauthRes.status).toBe(401)

    // Generate link for a future date >1 hour away -> driverUrl stays locked, previewUrl works
    const futureDate = '2026-12-20'
    const adminReq = new Request('http://localhost:3000/api/admin/driver-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tripId: `trip_AHM_PUN_0630_${futureDate.replace(/-/g, '')}`,
        routeId: 'AHM_PUN',
        date: futureDate,
        departureTime: '06:30',
        busNumber: 'MH 16 DP 4951',
        driverName: 'Suresh Shinde',
      }),
    })
    const adminRes = await generateDriverLinkHandler(adminReq)
    expect(adminRes.status).toBe(200)
    const adminJson = await adminRes.json()
    expect(adminJson.driverUrl).toContain('/driver/')
    expect(adminJson.previewUrl).toContain('/driver/')

    // Driver token before 1 hour -> 403 LOCKED_BEFORE_WINDOW with zero passenger leak
    const earlyDriverRes = await driverManifestGetHandler(
      new Request(`http://localhost:3000/api/driver/manifest?token=${adminJson.driverToken}`)
    )
    expect(earlyDriverRes.status).toBe(403)
    const earlyJson = await earlyDriverRes.json()
    expect(earlyJson.locked).toBe(true)
    expect(earlyJson.manifest).toBeUndefined()
    expect(earlyJson.error.code).toBe('LOCKED_BEFORE_WINDOW')

    // Admin preview token -> 200 unlocked manifest
    const previewRes = await driverManifestGetHandler(
      new Request(`http://localhost:3000/api/driver/manifest?token=${adminJson.previewToken}`)
    )
    expect(previewRes.status).toBe(200)
    const previewJson = await previewRes.json()
    expect(previewJson.locked).toBe(false)
    expect(previewJson.manifest).toBeDefined()
    expect(Array.isArray(previewJson.manifest.passengers)).toBe(true)
  })

  it('keeps Driver Portal hidden from public nav drawers while preserving admin backend driver-link API', () => {
    const restrictedHtml = renderToString(<DriverPortalRestrictedPage />)
    expect(restrictedHtml).toContain('Admin Dispatch Link Required')
    expect(restrictedHtml).toContain('1 hour before departure')

    const driverLinkApi = fs.readFileSync(
      path.join(process.cwd(), 'app/api/admin/driver-link/route.ts'),
      'utf-8'
    )
    expect(driverLinkApi).toContain('withApiGateway')

    const navDrawerSrc = fs.readFileSync(
      path.join(process.cwd(), 'components/navigation/NavDrawer.tsx'),
      'utf-8'
    )
    const homeSrc = fs.readFileSync(path.join(process.cwd(), 'app/page.tsx'), 'utf-8')
    expect(navDrawerSrc).not.toContain('/driver')
    expect(homeSrc).not.toContain('/driver')
  })

  it('syncs grouped passengers, boarded state, and driver/admin cancel (Coming vs Not Coming) in real time', async () => {
    const travelDate = '2026-12-28'
    const tripId = 'AHM_PUN_0630'

    // 1. Book a group of 2 co-passengers together on one ticket
    const bookRes = await manualBookingHandler(
      new Request('http://localhost:3000/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          travelDate,
          tripId,
          busNumber: 'MH 16 DP 4951',
          isFamily: true,
          pickup: { name: 'Office', pickupTime: '06:30' },
          drop: { name: 'Wakadewadi' },
          passengers: [
            { seat: 'A1', name: 'Suresh Kale', age: 34, gender: 'male' },
            { seat: 'A2', name: 'Sunita Kale', age: 30, gender: 'female' },
          ],
          contactMobile: '9890011122',
          paymentMethod: 'CASH',
          farePerSeat: 200,
        }),
      })
    )
    expect(bookRes.status).toBe(200)
    const bookJson = await bookRes.json()
    const ticketNo = bookJson.ticketNo

    // 2. Generate admin preview token for Driver portal
    const linkRes = await generateDriverLinkHandler(
      new Request('http://localhost:3000/api/admin/driver-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId,
          routeId: 'AHM_PUN',
          date: travelDate,
          departureTime: '06:30',
          busNumber: 'MH 16 DP 4951',
        }),
      })
    )
    const linkJson = await linkRes.json()
    const driverToken = linkJson.previewToken

    // 3. Driver marks seat A1 Boarded and cancels seat A2 (Not Coming)
    const boardRes = await driverManifestPatchHandler(
      new Request('http://localhost:3000/api/driver/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: driverToken,
          action: 'BOARDING',
          seatNo: 'A1',
          ticketNo,
          boarded: true,
        }),
      })
    )
    expect(boardRes.status).toBe(200)

    const cancelRes = await driverManifestPatchHandler(
      new Request('http://localhost:3000/api/driver/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: driverToken,
          action: 'CANCEL_PASSENGER',
          seatNo: 'A2',
          ticketNo,
        }),
      })
    )
    expect(cancelRes.status).toBe(200)

    // 4. Both Driver manifest AND Admin route-passengers reflect A1 (COMING + boarded, Group) and A2 (NOT_COMING)
    const driverGet = await driverManifestGetHandler(
      new Request(`http://localhost:3000/api/driver/manifest?token=${driverToken}`)
    )
    const driverJson = await driverGet.json()
    expect(driverJson.manifest.totalBooked).toBe(1)
    expect(driverJson.manifest.boardedCount).toBe(1)
    expect(driverJson.manifest.cancelledCount).toBe(1)
    const dA1 = driverJson.manifest.passengers.find((p: any) => p.seatNo === 'A1')
    const dA2 = driverJson.manifest.passengers.find((p: any) => p.seatNo === 'A2')
    expect(dA1.srNo).toBe(1)
    expect(dA1.isGroupBooking).toBe(true)
    expect(dA1.boarded).toBe(true)
    expect(dA1.status).toBe('COMING')
    expect(dA2.status).toBe('NOT_COMING')

    const adminGet = await routePassengersGetHandler(
      new Request(`http://localhost:3000/api/admin/route-passengers?route=AHM_PUN&date=${travelDate}`)
    )
    const adminJson = await adminGet.json()
    const aA1 = adminJson.passengers.find((p: any) => p.seatNo === 'A1')
    const aA2 = adminJson.passengers.find((p: any) => p.seatNo === 'A2')
    expect(aA1.isGroupBooking).toBe(true)
    expect(aA1.boarded).toBe(true)
    expect(aA1.status).toBe('COMING')
    expect(aA2.status).toBe('NOT_COMING')

    // 5. Verify seat A2 is released back to AVAILABLE
    const busSeats = await SeatsRepository.getBusSeats(tripId, travelDate)
    expect(busSeats.seats['A2']?.state).toBe('AVAILABLE')

    // 6. Verify Driver Panel TSX source contains upside Pickup Point counts & 1-tap Boarded / Not Boarded controls
    const driverPageSrc = fs.readFileSync(
      path.join(process.cwd(), 'app/driver/[token]/page.tsx'),
      'utf-8'
    )
    expect(driverPageSrc).toContain('Pickup Points · Passenger Count')
    expect(driverPageSrc).toContain('Boarded')
    expect(driverPageSrc).toContain('Not Boarded')
    expect(driverPageSrc).toContain('tel:')
  })
})
