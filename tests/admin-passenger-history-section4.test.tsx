import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'
import { todayIST } from '@/lib/time/ist'
import AdminPage from '@/app/admin/page'
import { PassengerHistorySection } from '@/components/admin/PassengerHistorySection'
import { POST as postManualBooking } from '@/app/api/admin/manual-booking/route'
import { POST as postOverrideCancel } from '@/app/api/admin/override-cancel/route'
import { GET as getPassengerHistory } from '@/app/api/admin/passenger-history/route'
import { POST as postTicketsCleanup } from '@/app/api/admin/tickets/cleanup/route'
import { TicketsRepository } from '@/lib/data/tickets.repo'

describe('Admin Section 4: Separate Passenger Booked History & Cancellation List History', () => {
  beforeEach(async () => {
    RouteDefaultsRepository.resetCache()
    const db = getAdminDb()
    for (const col of [
      'bus_seats',
      'seat_public',
      'tickets',
      'bookings',
      'refunds',
      'availability',
      'settings',
    ]) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('renders 4. Passenger History tab on /admin and renders two separate Booked & Cancellation lists cleanly', () => {
    const adminHtml = renderToString(<AdminPage />)
    expect(adminHtml).toContain('4. Passenger History')

    const sec4Html = renderToString(<PassengerHistorySection />)
    expect(sec4Html).toContain('Booked &amp; Cancellation History (Two Separate Lists)')
    expect(sec4Html).toContain('Booked Tickets History')
    expect(sec4Html).toContain('Cancellation List History')
    expect(sec4Html).toContain('Booked History Total')
    expect(sec4Html).toContain('Cancellation History Total')
    expect(sec4Html).toContain('Smart Retention:')
    expect(sec4Html).toContain('Summarize &amp; Clean Old Bookings')
  })

  it('separates booked and cancelled tickets cleanly and filters by passenger name or mobile', async () => {
    const targetDate = todayIST()

    // Booking 1: stays confirmed
    const res1 = await postManualBooking(
      new Request('http://localhost/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          travelDate: targetDate,
          tripId: 'AHM_PUN_0530',
          pickup: { name: 'Maliwada Stand', pickupTime: '05:30' },
          drop: { name: 'Wakadewadi' },
          passengers: [{ seat: 'A2', name: 'Amit Deshmukh', age: 30, gender: 'male' }],
          contactMobile: '9876543211',
          paymentMethod: 'CASH',
          farePerSeat: 200,
        }),
      })
    )
    expect(res1.status).toBe(200)
    const j1 = await res1.json()
    const bookedTicketNo = j1.ticket.ticketNo

    // Booking 2: same customer cancels this ticket
    const res2 = await postManualBooking(
      new Request('http://localhost/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'PUN_AHM',
          travelDate: targetDate,
          tripId: 'PUN_AHM_1630',
          pickup: { name: 'Wakadewadi', pickupTime: '16:30' },
          drop: { name: 'Maliwada Stand' },
          passengers: [{ seat: 'B2', name: 'Amit Deshmukh', age: 30, gender: 'male' }],
          contactMobile: '9876543211',
          paymentMethod: 'CASH',
          farePerSeat: 250,
        }),
      })
    )
    expect(res2.status).toBe(200)
    const j2 = await res2.json()
    const cancelledTicketNo = j2.ticket.ticketNo

    const cancelRes = await postOverrideCancel(
      new Request('http://localhost/api/admin/override-cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketNo: cancelledTicketNo,
          reason: 'Customer changed travel plan',
        }),
      })
    )
    expect(cancelRes.status).toBe(200)

    // Other unrelated passenger booking (should not show when searching Amit / 9876543211)
    await postManualBooking(
      new Request('http://localhost/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          travelDate: targetDate,
          tripId: 'AHM_PUN_0630',
          pickup: { name: 'Ekvira Chowk', pickupTime: '06:30' },
          drop: { name: 'Wakadewadi' },
          passengers: [{ seat: 'C1', name: 'Priya Kulkarni', age: 27, gender: 'female' }],
          contactMobile: '9111111111',
          paymentMethod: 'CASH',
          farePerSeat: 200,
        }),
      })
    )

    const histRes = await getPassengerHistory(
      new Request('http://localhost/api/admin/passenger-history?q=9876543211')
    )
    expect(histRes.status).toBe(200)
    const histJson = await histRes.json()

    expect(histJson.summary.bookedTicketCount).toBe(1)
    expect(histJson.summary.bookedAmountInr).toBe(200)
    expect(histJson.summary.cancelledTicketCount).toBe(1)
    expect(histJson.booked.map((b: any) => b.ticketNo)).toEqual([bookedTicketNo])
    expect(histJson.cancelled.map((c: any) => c.ticketNo)).toEqual([cancelledTicketNo])
    expect(Array.isArray(histJson.dailySummaries)).toBe(true)
    expect(histJson.dailySummaries.length).toBeGreaterThanOrEqual(2)
  })

  it('summarizes old bookings into daily_route_summaries and purges old individual ticket documents via POST /api/admin/tickets/cleanup', async () => {
    const db = getAdminDb()
    for (const col of ['daily_route_summaries', 'settings']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }

    const oldDate = '2026-01-10'
    const today = todayIST()

    await TicketsRepository.saveTicket({
      ticketNo: 'UT-OLD-901',
      status: 'CONFIRMED',
      tripId: 'trip_AHM_PUN_0630_20260110',
      route: { routeId: 'AHM_PUN', from: 'Ahilyanagar', to: 'Pune', origin: 'Ahilyanagar', destination: 'Pune' },
      travelDate: oldDate,
      busNumber: 'MH 16 DP 4951',
      seats: ['A1', 'A2'],
      passengers: [
        { seat: 'A1', name: 'Old Rider 1', age: 30, gender: 'male' },
        { seat: 'A2', name: 'Old Rider 2', age: 28, gender: 'female' },
      ],
      pickup: { id: 'p1', name: 'Maliwada', time: '06:30' },
      drop: { id: 'd1', name: 'Swargate', time: '09:30' },
      contactMobile: '9800000001',
      fare: { perSeatPaise: 20000, subtotalPaise: 40000, totalPaise: 40000 },
      payment: { method: 'CASH' },
      bookedAt: '2026-01-10T01:00:00.000Z',
    } as any)

    await TicketsRepository.saveTicket({
      ticketNo: 'UT-TODAY-902',
      status: 'CONFIRMED',
      tripId: 'trip_AHM_PUN_0630_today',
      route: { routeId: 'AHM_PUN', from: 'Ahilyanagar', to: 'Pune', origin: 'Ahilyanagar', destination: 'Pune' },
      travelDate: today,
      busNumber: 'MH 16 DP 4951',
      seats: ['B1'],
      passengers: [{ seat: 'B1', name: 'Today Rider', age: 26, gender: 'male' }],
      pickup: { id: 'p1', name: 'Maliwada', time: '06:30' },
      drop: { id: 'd1', name: 'Swargate', time: '09:30' },
      contactMobile: '9800000002',
      fare: { perSeatPaise: 20000, subtotalPaise: 20000, totalPaise: 20000 },
      payment: { method: 'CASH' },
      bookedAt: new Date().toISOString(),
    } as any)

    const cleanRes = await postTicketsCleanup(
      new Request('http://localhost/api/admin/tickets/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retainDays: 7, runCleanup: true }),
      })
    )
    expect(cleanRes.status).toBe(200)
    const cleanJson = await cleanRes.json()
    expect(cleanJson.success).toBe(true)
    expect(cleanJson.purgedTicketsCount).toBe(1)
    expect(cleanJson.archivedSummariesCount).toBe(1)

    // Individual old ticket was deleted; today's ticket stays intact
    expect(await TicketsRepository.getTicket('UT-OLD-901')).toBeNull()
    expect(await TicketsRepository.getTicket('UT-TODAY-902')).not.toBeNull()

    // Daily summary totals remain preserved in Passenger History
    const postCleanHist = await getPassengerHistory(
      new Request('http://localhost/api/admin/passenger-history')
    )
    expect(postCleanHist.status).toBe(200)
    const histData = await postCleanHist.json()
    const archivedRow = histData.dailySummaries.find((s: any) => s.travelDate === oldDate)
    expect(archivedRow).toBeDefined()
    expect(archivedRow.isArchived).toBe(true)
    expect(archivedRow.bookedSeats).toBe(2)
    expect(archivedRow.collectedInr).toBe(400)
  })
})
