import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { todayIST } from '@/lib/time/ist'
import AdminPage from '@/app/admin/page'
import { BusHiringSection } from '@/components/admin/BusHiringSection'
import { QuickOperationsDrawer } from '@/components/admin/QuickOperationsDrawer'
import { POST as createPublicHireRequest } from '@/app/api/hire/requests/route'
import { GET as listAdminHireRequests } from '@/app/api/admin/hire/requests/route'
import {
  GET as getAdminHireDetail,
  PATCH as patchAdminHireDetail,
} from '@/app/api/admin/hire/requests/[id]/route'
import {
  GET as getHireCalendar,
  POST as blockHireCalendar,
  DELETE as unblockHireCalendar,
} from '@/app/api/admin/hire/calendar/route'
import {
  GET as getHireRates,
  PUT as updateHireRates,
  POST as upsertHireDistance,
  DELETE as deleteHireDistance,
} from '@/app/api/admin/hire/rates/route'

function addDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + delta)).toISOString().slice(0, 10)
}

describe('Admin Section 5: Interactive Bus Hiring Desk (Lifecycle, Calendar & Rates)', () => {
  beforeEach(async () => {
    const db = getAdminDb()
    for (const col of ['hireRequests', 'busBlocks', 'hireRates', 'hireDistances', 'availability']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('renders 5. Bus Hiring Desk on /admin and interactive controls inside BusHiringSection & QuickOperationsDrawer', () => {
    const adminHtml = renderToString(<AdminPage />)
    expect(adminHtml).toContain('5. Bus Hiring Desk')

    const sec5Html = renderToString(<BusHiringSection />)
    expect(sec5Html).toContain('Section 5 · Interactive Bus Hiring Management Desk')
    expect(sec5Html).toContain('Requests &amp; Bookings')
    expect(sec5Html).toContain('Fleet Calendar')
    expect(sec5Html).toContain('Rates &amp; Distances')
    expect(sec5Html).toContain('Run Cleanup')

    const drawerHtml = renderToString(
      <QuickOperationsDrawer mode="hire" onClose={() => {}} onOpenFullHire={() => {}} />
    )
    expect(drawerHtml).toContain('Open Interactive Bus Hiring Desk')
  })

  it('completes full hire lifecycle (quote -> confirmAdvance -> assignBus -> complete) & calendar/rate admin actions', async () => {
    const startDate = addDaysYmd(todayIST(), 4)

    // 1. Public charter request created
    const createRes = await createPublicHireRequest(
      new Request('http://localhost/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Vikram Patil',
          mobile: '9822012345',
          pickupLocation: 'Ahilyanagar',
          dropLocation: 'Shirdi',
          tripType: 'oneWay',
          startDate,
          startTime: '08:00',
          passengers: 28,
          busType: 33,
          ac: true,
        }),
      })
    )
    expect(createRes.status).toBe(201)
    const createdJson = await createRes.json()
    const hireId = createdJson.request.id

    // 2. Admin list + detail check
    const listRes = await listAdminHireRequests(
      new Request('http://localhost/api/admin/hire/requests?status=requested')
    )
    expect(listRes.status).toBe(200)
    const listJson = await listRes.json()
    expect(listJson.items.some((r: any) => r.id === hireId)).toBe(true)

    const detailRes = await getAdminHireDetail(
      new Request(`http://localhost/api/admin/hire/requests/${hireId}`),
      { params: Promise.resolve({ id: hireId }) } as any
    )
    expect(detailRes.status).toBe(200)
    const detailJson = await detailRes.json()
    expect(detailJson.availability.buses.length).toBeGreaterThanOrEqual(3)

    // 3. Quote -> Confirm Advance -> Assign Bus -> Complete
    const quoteRes = await patchAdminHireDetail(
      new Request(`http://localhost/api/admin/hire/requests/${hireId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'quote',
          finalPrice: 14500,
          advanceAmount: 4500,
        }),
      }),
      { params: Promise.resolve({ id: hireId }) } as any
    )
    expect(quoteRes.status).toBe(200)
    expect((await quoteRes.json()).request.status).toBe('quoted')

    const advRes = await patchAdminHireDetail(
      new Request(`http://localhost/api/admin/hire/requests/${hireId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirmAdvance',
          advanceAmount: 4500,
          paymentMode: 'UPI',
        }),
      }),
      { params: Promise.resolve({ id: hireId }) } as any
    )
    expect(advRes.status).toBe(200)
    expect((await advRes.json()).request.status).toBe('confirmed')

    const assignRes = await patchAdminHireDetail(
      new Request(`http://localhost/api/admin/hire/requests/${hireId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assignBus',
          busId: 'bus_mh16dp3951',
          driverName: 'Suresh Pawar',
          driverMobile: '9822011122',
        }),
      }),
      { params: Promise.resolve({ id: hireId }) } as any
    )
    expect(assignRes.status).toBe(200)
    expect((await assignRes.json()).request.status).toBe('assigned')

    const completeRes = await patchAdminHireDetail(
      new Request(`http://localhost/api/admin/hire/requests/${hireId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete',
          actualKm: 260,
          collectedAmount: 14500,
        }),
      }),
      { params: Promise.resolve({ id: hireId }) } as any
    )
    expect(completeRes.status).toBe(200)
    expect((await completeRes.json()).request.status).toBe('completed')

    // 4. Calendar manual block + remove
    const blockDate = addDaysYmd(startDate, 2)
    const blockRes = await blockHireCalendar(
      new Request('http://localhost/api/admin/hire/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          busId: 'bus_mh16dp3951',
          date: blockDate,
          reason: 'Scheduled servicing',
        }),
      })
    )
    expect(blockRes.status).toBe(201)
    const blockJson = await blockRes.json()

    const calRes = await getHireCalendar(
      new Request(`http://localhost/api/admin/hire/calendar?month=${blockDate.slice(0, 7)}`)
    )
    expect(calRes.status).toBe(200)
    expect((await calRes.json()).blocks.some((b: any) => b.id === blockJson.block.id)).toBe(true)

    const unblockRes = await unblockHireCalendar(
      new Request(`http://localhost/api/admin/hire/calendar?blockId=${blockJson.block.id}`, {
        method: 'DELETE',
      })
    )
    expect(unblockRes.status).toBe(200)

    // 5. Hire rates & city distance updates
    const ratesRes = await getHireRates(new Request('http://localhost/api/admin/hire/rates'))
    expect(ratesRes.status).toBe(200)
    const ratesJson = await ratesRes.json()

    const putRatesRes = await updateHireRates(
      new Request('http://localhost/api/admin/hire/rates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...ratesJson.rates,
          driverAllowancePerDay: 950,
        }),
      })
    )
    expect(putRatesRes.status).toBe(200)
    expect((await putRatesRes.json()).rates.driverAllowancePerDay).toBe(950)

    const distRes = await upsertHireDistance(
      new Request('http://localhost/api/admin/hire/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickupCity: 'Ahilyanagar',
          dropCity: 'Satara',
          km: 195,
        }),
      })
    )
    expect(distRes.status).toBe(200)
    const distJson = await distRes.json()
    expect(distJson.distance.km).toBe(195)

    const delDistRes = await deleteHireDistance(
      new Request(`http://localhost/api/admin/hire/rates?pairKey=${distJson.distance.pairKey}`, {
        method: 'DELETE',
      })
    )
    expect(delDistRes.status).toBe(200)
  })
})
