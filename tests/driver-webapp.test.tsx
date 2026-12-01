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
import { GET as driverManifestGetHandler } from '@/app/api/driver/manifest/route'
import DriverPortalRestrictedPage from '@/app/driver/page'
import AdminPage from '@/app/admin/page'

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

  it('keeps Driver Portal hidden from public nav drawers and exposed inside Admin Panel', () => {
    const restrictedHtml = renderToString(<DriverPortalRestrictedPage />)
    expect(restrictedHtml).toContain('Admin Dispatch Link Required')
    expect(restrictedHtml).toContain('1 hour before departure')

    const adminHtml = renderToString(<AdminPage />)
    expect(adminHtml).toContain('Driver Webapp Link')

    const navDrawerSrc = fs.readFileSync(
      path.join(process.cwd(), 'components/navigation/NavDrawer.tsx'),
      'utf-8'
    )
    const homeSrc = fs.readFileSync(path.join(process.cwd(), 'app/page.tsx'), 'utf-8')
    expect(navDrawerSrc).not.toContain('/driver')
    expect(homeSrc).not.toContain('/driver')
  })
})
