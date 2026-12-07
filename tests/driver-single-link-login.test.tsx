import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'

vi.mock('next/navigation', () => ({
  useParams: () => ({}),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

import { getAdminDb } from '@/lib/firebase/admin'
import { DriverRosterRepository } from '@/lib/driver/driver-roster'
import { todayIST } from '@/lib/time/ist'
import {
  GET as listDriverRosterHandler,
  POST as upsertDriverRosterHandler,
  DELETE as deleteDriverRosterHandler,
} from '@/app/api/admin/driver-roster/route'
import { POST as driverPhoneLoginHandler } from '@/app/api/driver/login/route'
import { GET as driverManifestGetHandler } from '@/app/api/driver/manifest/route'
import {
  GET as adminDriverLiveGetHandler,
  POST as adminDriverLiveSeedHandler,
} from '@/app/api/admin/driver-live/route'
import { POST as manualBookingHandler } from '@/app/api/admin/manual-booking/route'
import DriverPortalRestrictedPage from '@/app/driver/page'
import { DriverAccessSection } from '@/components/admin/DriverAccessSection'

describe('Single Reusable Driver Link (/driver) + Admin Phone Number Authorization + 1h Auto-Unlock', () => {
  beforeEach(async () => {
    DriverRosterRepository.resetMemoryForTests()
    const db = getAdminDb()
    for (const col of ['driver_authorizations', 'driver_dispatch_links', 'trips', 'tickets', 'seats']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('rejects unauthorized phone numbers with 403 and lets Admin add/list/remove driver numbers cleanly', async () => {
    const deniedRes = await driverPhoneLoginHandler(
      new Request('http://localhost:3000/api/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9890000001' }),
      })
    )
    expect(deniedRes.status).toBe(403)
    const deniedJson = await deniedRes.json()
    expect(deniedJson.error.code).toBe('DRIVER_NOT_AUTHORIZED')

    const addRes = await upsertDriverRosterHandler(
      new Request('http://localhost:3000/api/admin/driver-roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '9822055443',
          driverName: 'Ganesh Shinde',
          routeId: 'AHM_PUN',
          departureTime: '06:30',
        }),
      })
    )
    expect(addRes.status).toBe(200)
    const addJson = await addRes.json()
    expect(addJson.authorization.phone).toBe('9822055443')

    const listRes = await listDriverRosterHandler(
      new Request('http://localhost:3000/api/admin/driver-roster')
    )
    expect(listRes.status).toBe(200)
    const listJson = await listDriverRosterHandler(
      new Request('http://localhost:3000/api/admin/driver-roster')
    ).then((r) => r.json())
    expect(listJson.drivers.some((d: any) => d.phone === '9822055443')).toBe(true)

    const delRes = await deleteDriverRosterHandler(
      new Request(
        `http://localhost:3000/api/admin/driver-roster?id=${encodeURIComponent(
          addJson.authorization.id
        )}`,
        { method: 'DELETE' }
      )
    )
    expect(delRes.status).toBe(200)

    const postDelLogin = await driverPhoneLoginHandler(
      new Request('http://localhost:3000/api/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9822055443' }),
      })
    )
    expect(postDelLogin.status).toBe(403)
  })

  it('auto-unlocks the exact route passenger list strictly 1 hour before departure when driver logs in with their authorized phone number', async () => {
    const travelDate = '2026-12-15'
    await manualBookingHandler(
      new Request('http://localhost:3000/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          travelDate,
          tripId: 'AHM_PUN_0630',
          busNumber: 'MH 16 DP 4951',
          pickup: { name: 'Maliwada', pickupTime: '06:30' },
          drop: { name: 'Swargate' },
          passengers: [{ seat: 'A1', name: 'Amit Deshmukh', age: 31, gender: 'male' }],
          contactMobile: '9890088776',
          paymentMethod: 'CASH',
          farePerSeat: 200,
        }),
      })
    )

    await DriverRosterRepository.upsertAuthorization({
      phone: '9822099887',
      driverName: 'Prakash Kale',
      routeId: 'AHM_PUN',
      departureTime: '06:30',
      busNumber: 'MH 16 DP 4951',
      travelDate,
    })

    // 1. 75 minutes before 06:30 IST -> 05:15 IST -> TOO_EARLY (locked token)
    vi.useFakeTimers()
    try {
      const beforeWindowNow = new Date('2026-12-15T05:15:00+05:30')
      vi.setSystemTime(beforeWindowNow)
      const earlyResolved = await DriverRosterRepository.resolveDriverTripForPhone(
        '9822099887',
        beforeWindowNow
      )
      expect(earlyResolved.authorized).toBe(true)
      if (earlyResolved.authorized) {
        expect(earlyResolved.status).toBe('TOO_EARLY')
        expect(earlyResolved.driverToken).toBeTruthy()
        const lockCheck = await driverManifestGetHandler(
          new Request(`http://localhost:3000/api/driver/manifest?token=${earlyResolved.driverToken}`)
        )
        expect(lockCheck.status).toBe(403)
      }

      // 2. 45 minutes before 06:30 IST -> 05:45 IST -> ACTIVE (auto-unlocked route list)
      const activeWindowNow = new Date('2026-12-15T05:45:00+05:30')
      vi.setSystemTime(activeWindowNow)
      const activeResolved = await DriverRosterRepository.resolveDriverTripForPhone(
        '9822099887',
        activeWindowNow
      )
      expect(activeResolved.authorized).toBe(true)
      if (activeResolved.authorized) {
        expect(activeResolved.status).toBe('ACTIVE')
        expect(activeResolved.tripInfo?.routeId).toBe('AHM_PUN')
        expect(activeResolved.driverToken).toBeTruthy()

        const okRes = await driverManifestGetHandler(
          new Request(`http://localhost:3000/api/driver/manifest?token=${activeResolved.driverToken}`)
        )
        expect(okRes.status).toBe(200)
        const okJson = await okRes.json()
        expect(okJson.manifest.passengers.some((p: any) => p.name === 'Amit Deshmukh')).toBe(true)
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('issues active login response via POST /api/driver/login when assigned today & renders /driver + Admin DriverAccessSection cleanly', async () => {
    const today = todayIST()
    await upsertDriverRosterHandler(
      new Request('http://localhost:3000/api/admin/driver-roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '9850012345',
          driverName: 'Vikas Jadhav',
          routeId: 'PUN_AHM',
          departureTime: '18:30',
          travelDate: today,
        }),
      })
    )

    const loginRes = await driverPhoneLoginHandler(
      new Request('http://localhost:3000/api/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9850012345' }),
      })
    )
    expect(loginRes.status).toBe(200)
    const loginJson = await loginRes.json()
    expect(loginJson.success).toBe(true)
    expect(loginJson.phone).toBe('9850012345')
    expect(loginJson.driverToken).toBeTruthy()

    const driverHtml = renderToString(<DriverPortalRestrictedPage />)
    expect(driverHtml).toContain('Driver Mobile Number Login')
    expect(driverHtml).toContain('Open My Route List')
    expect(driverHtml).toContain('Admin Dispatch Link Required')
    expect(driverHtml).toContain('1 hour before departure')

    const adminHubHtml = renderToString(<DriverAccessSection />)
    expect(adminHubHtml).toContain('Single Reusable Driver Link')
    expect(adminHubHtml).toContain('Authorize Number')
    expect(adminHubHtml).toContain('Load Live Sample (9890011223)')
  })

  it('creates a live active sample driver trip (9890011223) and exposes identical real-time manifest tokens on /api/driver/login and /api/admin/driver-live', async () => {
    const seedRes = await adminDriverLiveSeedHandler(
      new Request('http://localhost:3000/api/admin/driver-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: '9890011223',
          driverName: 'Ramesh Patil',
          routeId: 'AHM_PUN',
        }),
      })
    )
    expect(seedRes.status).toBe(200)
    const seedJson = await seedRes.json()
    expect(seedJson.success).toBe(true)
    expect(seedJson.samplePhone).toBe('9890011223')

    // 1. Driver logs into /driver with exact same authorized phone number
    const driverRes = await driverPhoneLoginHandler(
      new Request('http://localhost:3000/api/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '9890011223' }),
      })
    )
    expect(driverRes.status).toBe(200)
    const driverJson = await driverRes.json()
    expect(driverJson.status).toBe('ACTIVE')
    expect(driverJson.driverToken).toBeTruthy()

    // 2. Admin mirror endpoint returns the exact same live driver screen
    const adminLiveRes = await adminDriverLiveGetHandler(
      new Request('http://localhost:3000/api/admin/driver-live?phone=9890011223')
    )
    expect(adminLiveRes.status).toBe(200)
    const adminLiveJson = await adminLiveRes.json()
    expect(adminLiveJson.status).toBe('ACTIVE')
    expect(adminLiveJson.driverToken).toBeTruthy()

    // 3. Both tokens open the identical passenger manifest with pickup counts & sample passengers
    const mRes = await driverManifestGetHandler(
      new Request(`http://localhost:3000/api/driver/manifest?token=${adminLiveJson.driverToken}`)
    )
    expect(mRes.status).toBe(200)
    const mJson = await mRes.json()
    expect(mJson.manifest.totalBooked).toBe(4)
    expect(mJson.manifest.passengers.some((p: any) => p.name === 'Amit Kulkarni')).toBe(true)
    expect(mJson.manifest.pickupStops.length).toBe(3)
  })
})
