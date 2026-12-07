import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'
import { todayIST } from '@/lib/time/ist'
import { SingleDayOverridePanel } from '@/components/admin/SingleDayOverridePanel'
import { PaymentsReconciliationPanel } from '@/components/admin/PaymentsReconciliationPanel'
import { AdminCancelModal } from '@/components/admin/AdminCancelModal'
import {
  GET as getSchedule,
  POST as postSchedule,
  DELETE as deleteSchedule,
} from '@/app/api/admin/schedule/route'
import { POST as postManualBooking } from '@/app/api/admin/manual-booking/route'
import { GET as getPayments } from '@/app/api/admin/payments/route'
import { GET as getTicketCancelAudit } from '@/app/api/admin/tickets/[ticketNo]/cancellations/route'
import { POST as postAdminCancellation } from '@/app/api/admin/cancellations/route'

describe('Admin Remaining Features: 1-Day Schedule Override, Payment Ledger & Fee-Waive Cancel Modal', () => {
  beforeEach(async () => {
    RouteDefaultsRepository.resetCache()
    const db = getAdminDb()
    for (const col of ['bus_seats', 'seat_public', 'tickets', 'bookings', 'refunds', 'availability', 'trips', 'settings']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('renders SingleDayOverridePanel, PaymentsReconciliationPanel, and AdminCancelModal cleanly in light mode', () => {
    const dayHtml = renderToString(<SingleDayOverridePanel />)
    expect(dayHtml).toContain('1-Day Special Bus Override')

    const payHtml = renderToString(
      <PaymentsReconciliationPanel initialDate={todayIST()} routeFilter="ALL" />
    )
    expect(payHtml).toContain('Razorpay &amp; Counter Payment Reconciliation Ledger')
    expect(payHtml).toContain('Razorpay Online')
    expect(payHtml).toContain('Counter Cash')

    const cancelModalHtml = renderToString(
      <AdminCancelModal ticketNo="UT-AP-TEST01" onClose={() => {}} onSuccess={() => {}} />
    )
    expect(cancelModalHtml).toContain('Admin Cancellation &amp; Fee-Waive Audit')
    expect(cancelModalHtml).toContain('Waive Cancellation Fee (Full 100% Refund)')
  })

  it('adds and cancels a 1-day extra bus without changing recurring defaults', async () => {
    const targetDate = todayIST()
    const createRes = await postSchedule(
      new Request('http://localhost/api/admin/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          date: targetDate,
          busId: 'bus_mh16dv1003',
          busNumber: 'MH 16 DV 1003',
          busName: 'Uday Bus',
          templateId: 'BUS_44',
          departureTime: '13:30',
          arrivalTime: '16:45',
          fare: 240,
        }),
      })
    )
    expect(createRes.status).toBe(200)
    const createdJson = await createRes.json()
    const tripId = createdJson.trip?.tripId || createdJson.tripId
    expect(tripId).toBeTruthy()

    const listRes = await getSchedule(
      new Request(`http://localhost/api/admin/schedule?route=AHM_PUN&date=${targetDate}`)
    )
    expect(listRes.status).toBe(200)
    const listJson = await listRes.json()
    expect(listJson.trips.some((t: any) => t.tripId === tripId)).toBe(true)

    const delRes = await deleteSchedule(
      new Request(
        `http://localhost/api/admin/schedule?route=AHM_PUN&date=${targetDate}&tripId=${tripId}`,
        { method: 'DELETE' }
      )
    )
    expect(delRes.status).toBe(200)

    const defaultsAfter = await RouteDefaultsRepository.getDefaults()
    expect(defaultsAfter.some((d) => d.departureTime === '13:30')).toBe(false)
  })

  it('reconciles payment ledger & executes fee-waived cancellation with per-ticket audit', async () => {
    const targetDate = todayIST()
    const bookRes = await postManualBooking(
      new Request('http://localhost/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          travelDate: targetDate,
          tripId: 'AHM_PUN_0530',
          pickup: { name: 'Maliwada Stand', pickupTime: '05:30' },
          drop: { name: 'Wakadewadi' },
          passengers: [{ seat: 'A2', name: 'Sagar Kale', age: 31, gender: 'male' }],
          contactMobile: '9822098765',
          paymentMethod: 'CASH',
          farePerSeat: 220,
        }),
      })
    )
    expect(bookRes.status).toBe(200)
    const ticketNo = (await bookRes.json()).ticket.ticketNo

    const payRes = await getPayments(
      new Request(`http://localhost/api/admin/payments?date=${targetDate}&route=AHM_PUN`)
    )
    expect(payRes.status).toBe(200)
    const payJson = await payRes.json()
    expect(payJson.cashRevenue).toBeGreaterThanOrEqual(220)
    expect(payJson.payments.some((p: any) => p.ticketNo === ticketNo)).toBe(true)

    const auditBefore = await getTicketCancelAudit(
      new Request(`http://localhost/api/admin/tickets/${ticketNo}/cancellations`),
      { params: Promise.resolve({ ticketNo }) } as any
    )
    expect(auditBefore.status).toBe(200)
    expect((await auditBefore.json()).status).toBe('CONFIRMED')

    const cancelRes = await postAdminCancellation(
      new Request('http://localhost/api/admin/cancellations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketNo,
          reason: 'Customer medical emergency',
          waiveFee: true,
        }),
      })
    )
    expect(cancelRes.status).toBe(200)
    const cancelJson = await cancelRes.json()
    expect(cancelJson.status).toBe('CANCELLED')
    expect(cancelJson.cancellationOrigin).toBe('MANUAL_ADMIN_OVERRIDE')
  })
})
