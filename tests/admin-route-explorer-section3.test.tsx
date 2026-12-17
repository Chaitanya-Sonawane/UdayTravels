import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'
import { todayIST } from '@/lib/time/ist'
import AdminPage from '@/app/admin/page'
import { RouteDailyExplorerSection } from '@/components/admin/RouteDailyExplorerSection'
import { QuickOperationsDrawer } from '@/components/admin/QuickOperationsDrawer'
import { POST as postManualBooking } from '@/app/api/admin/manual-booking/route'
import { GET as getOverview } from '@/app/api/admin/overview/route'
import { GET as getRoutePassengers } from '@/app/api/admin/route-passengers/route'
import { PATCH as patchManifest } from '@/app/api/admin/manifest/route'

describe('Admin Section 3: Any Date / Any Route Explorer, Money Audit & Quick Cancellations/Hire', () => {
  beforeEach(async () => {
    RouteDefaultsRepository.resetCache()
    const db = getAdminDb()
    for (const col of ['bus_seats', 'seat_public', 'tickets', 'bookings', 'availability', 'trip_manifest', 'settings']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('renders /admin header with Section 3 tab and persistent Cancellations + Bus Hiring buttons', () => {
    const html = renderToString(<AdminPage />)
    expect(html).toContain('1. Manual Office Booking')
    expect(html).toContain('2. Bus Schedule &amp; Seat Patterns')
    expect(html).toContain('3. Route, Seats &amp; Revenue')
    expect(html).toContain('Cancellations')
    expect(html).toContain('Bus Hiring')
  })

  it('renders RouteDailyExplorerSection cleanly without Section 3 eyebrow, with route pills, date controls & money breakdown', () => {
    const html = renderToString(<RouteDailyExplorerSection />)
    expect(html).not.toContain('Section 3 · Live Route, Seats, Passenger &amp; Money Explorer')
    expect(html).toContain('All Routes Daily Summary')
    expect(html).toContain('All Routes')
    expect(html).toContain('Ahilyanagar → Pune')
    expect(html).toContain('Pune → Ahilyanagar')
    expect(html).toContain('Seats &amp; Bus Fill')
    expect(html).toContain('Net Revenue')
    expect(html).toContain('Money Breakdown')
    expect(html).toContain('Counter Cash')
    expect(html).toContain('UPI / Online Gateway')
    expect(html).toContain('Passengers &amp; Boarding')
    expect(html).toContain('Export CSV')
    expect(html).toContain('Pickup Stop Headcount')
    expect(html).toContain('Route-Wise Passenger &amp; Money Sheet')
  })

  it('renders QuickOperationsDrawer in both cancellations and hire modes', () => {
    const cancelHtml = renderToString(
      <QuickOperationsDrawer mode="cancellations" onClose={() => {}} />
    )
    expect(cancelHtml).toContain('Ticket Cancellations &amp; Refunds')
    expect(cancelHtml).toContain('Cancel Ticket')
    expect(cancelHtml).toContain('User Online')
    expect(cancelHtml).toContain('Counter Override')

    const hireHtml = renderToString(<QuickOperationsDrawer mode="hire" onClose={() => {}} />)
    expect(hireHtml).toContain('Bus Hiring List')
    expect(hireHtml).toContain('New Requests')
    expect(hireHtml).toContain('Quoted')
    expect(hireHtml).toContain('Confirmed')
    expect(hireHtml).toContain('Assigned')
    expect(hireHtml).toContain('Completed')
  })

  it('tracks live route occupancy, passenger manifest, money total, and boarding state accurately via Admin APIs', async () => {
    const targetDate = todayIST()

    const bookReq = new Request('http://localhost/api/admin/manual-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        routeId: 'AHM_PUN',
        travelDate: targetDate,
        tripId: 'AHM_PUN_0630',
        busName: 'Uday Bus',
        busNumber: 'MH 16 DP 4951',
        seatLayout: '3+2 Seater',
        isFamily: true,
        pickup: { name: 'Ekvira Chowk', pickupTime: '06:30' },
        drop: { name: 'Wakadewadi' },
        passengers: [
          { seat: 'B1', name: 'Rohan Joshi', age: 29, gender: 'male' },
          { seat: 'B2', name: 'Sneha Joshi', age: 26, gender: 'female' },
        ],
        contactMobile: '9876543211',
        paymentMethod: 'CASH',
        farePerSeat: 250,
      }),
    })
    const bookRes = await postManualBooking(bookReq)
    expect(bookRes.status).toBe(200)
    const bookJson = await bookRes.json()
    const ticketNo = bookJson.ticket.ticketNo

    // 1. Overview API reflects booked seats & ₹500 revenue on AHM_PUN
    const ovRes = await getOverview(
      new Request(`http://localhost/api/admin/overview?date=${targetDate}`)
    )
    expect(ovRes.status).toBe(200)
    const ovJson = await ovRes.json()
    expect(ovJson.routes.AHM_PUN.bookedSeats).toBeGreaterThanOrEqual(2)
    expect(ovJson.routes.AHM_PUN.revenueInr).toBeGreaterThanOrEqual(500)
    expect(ovJson.totals.totalRevenueInr).toBeGreaterThanOrEqual(500)

    // 2. Mark B1 as boarded via /api/admin/manifest
    const boardRes = await patchManifest(
      new Request('http://localhost/api/admin/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: 'AHM_PUN_0630',
          date: targetDate,
          seatNo: 'B1',
          ticketNo,
          boarded: true,
        }),
      })
    )
    expect(boardRes.status).toBe(200)

    // 3. Route Passengers API reflects 2 passengers, stop headcount, ₹500 total, and 1 boarded / 1 pending
    const paxRes = await getRoutePassengers(
      new Request(`http://localhost/api/admin/route-passengers?route=AHM_PUN&date=${targetDate}`)
    )
    expect(paxRes.status).toBe(200)
    const paxJson = await paxRes.json()
    expect(paxJson.totalPassengers).toBe(2)
    expect(paxJson.routeSummary.totalRevenueInr).toBe(500)
    expect(paxJson.routeSummary.boardedCount).toBe(1)
    expect(paxJson.routeSummary.pendingCount).toBe(1)

    const ekviraStop = paxJson.stopBreakdown.find(
      (s: any) => s.stopName === 'Ekveera Chowk' || s.stopName === 'Ekvira Chowk'
    )
    expect(ekviraStop?.count).toBe(2)
  })
})
