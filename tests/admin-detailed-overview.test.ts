import { describe, it, expect, beforeEach } from 'vitest'
import { clearDevMemoryStore, getAdminDb } from '../lib/firebase/admin'
import { GET as getAdminOverview } from '../app/api/admin/overview/route'
import { GET as getRoutePassengers } from '../app/api/admin/route-passengers/route'
import { GET as getCancellations } from '../app/api/admin/cancellations/route'
import { todayIST } from '../lib/time/ist'

describe('Admin Panel Enhanced Overview, Route Passengers & Detailed Cancellations', () => {
  beforeEach(() => {
    clearDevMemoryStore()
  })

  it('returns per-route load, boarded progress, revenue, and pending refund counts in /api/admin/overview + detailed passenger/cancellation payloads', async () => {
    const db = getAdminDb()
    const date = todayIST()
    const compact = date.replace(/-/g, '')
    const tripAhm = `trip_AHM_PUN_0530_${compact}`
    const tripPun = `trip_PUN_AHM_1630_${compact}`
    const nowIso = new Date().toISOString()

    // 1. Seed 1 confirmed ticket on AHM_PUN with 2 passengers (1 boarded, 1 waiting)
    await db.collection('tickets').doc('UT-OVW-001').set({
      ticketNo: 'UT-OVW-001',
      grp: 'grp_ovw_1',
      uid: 'u1',
      status: 'CONFIRMED',
      route: { from: 'Ahilyanagar', to: 'Pune', routeId: 'AHM_PUN' },
      travelDate: date,
      tripId: tripAhm,
      busName: 'Uday Bus',
      busNumber: 'MH 16 DP 4951',
      seatLayout: '3+2 Seater',
      pickup: { pointId: 'p1', name: 'Office', pickupTime: '05:30' },
      drop: { pointId: 'd1', name: 'Wakadewadi' },
      passengers: [
        { seat: 'A1', title: 'Mr', name: 'Rohan Kulkarni', age: 29, gender: 'male' },
        { seat: 'A2', title: 'Mrs', name: 'Sneha Kulkarni', age: 27, gender: 'female' },
      ],
      contactMobile: '9876543210',
      fare: { perSeatPaise: 20000, seats: 2, totalPaise: 40000, taxesPaise: 0 },
      payment: {
        method: 'ONLINE',
        razorpayPaymentId: 'pay_test_1',
        walletDebitPaise: 0,
        razorpayPaise: 40000,
        paidAt: nowIso,
      },
      bookedAt: nowIso,
      qrToken: 'tok1',
      createdAt: nowIso,
      updatedAt: nowIso,
      schemaVersion: 1,
    })

    // Mark A1 boarded on trip_manifest
    await db.collection('trip_manifest').doc(`manifest_${tripAhm}_${date}`).set({
      tripId: tripAhm,
      travelDate: date,
      boardedSeats: {
        A1: { boarded: true, boardedAt: nowIso },
      },
    })

    // 2. Seed 1 cancelled ticket on PUN_AHM with PENDING Razorpay + Wallet split refund
    await db.collection('tickets').doc('UT-CAN-002').set({
      ticketNo: 'UT-CAN-002',
      grp: 'grp_can_2',
      uid: 'u2',
      status: 'CANCELLED',
      route: { from: 'Pune', to: 'Ahilyanagar', routeId: 'PUN_AHM' },
      travelDate: date,
      tripId: tripPun,
      busName: 'Uday Bus',
      busNumber: 'MH 16 DV 1003',
      seatLayout: '2+2 Seater',
      pickup: { pointId: 'p2', name: 'Wakadewadi', pickupTime: '16:30' },
      drop: { pointId: 'd2', name: 'Delhigate' },
      passengers: [
        { seat: 'B3', title: 'Mr', name: 'Amit Deshmukh', age: 34, gender: 'male' },
      ],
      contactMobile: '9822001122',
      fare: { perSeatPaise: 20000, seats: 1, totalPaise: 20000, taxesPaise: 0 },
      payment: {
        method: 'RAZORPAY',
        razorpayPaymentId: 'pay_can_2',
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        paidAt: nowIso,
      },
      cancellationFeePaise: 0,
      refundPaise: 20000,
      cancellationSource: 'WEBAPP_USER_SELF_SERVICE',
      cancellationReason: 'Change in travel plan',
      cancelledAt: nowIso,
      bookedAt: nowIso,
      qrToken: 'tok2',
      createdAt: nowIso,
      updatedAt: nowIso,
      schemaVersion: 1,
    })

    await db.collection('refunds').doc('rfd_2').set({
      ticketNo: 'UT-CAN-002',
      totalPaidPaise: 20000,
      feePaise: 0,
      netRefundPaise: 20000,
      sourceRefundPaise: 5000,
      walletRefundPaise: 15000,
      status: 'PENDING',
      razorpayRefundId: 'rfnd_pending_2',
    })

    // Verify /api/admin/overview
    const ovRes = await getAdminOverview(new Request(`http://localhost/api/admin/overview?date=${date}`))
    expect(ovRes.status).toBe(200)
    const ov = await ovRes.json()
    expect(ov.success).toBe(true)
    expect(ov.routes.AHM_PUN.confirmedPassengers).toBe(2)
    expect(ov.routes.AHM_PUN.boardedPassengers).toBe(1)
    expect(ov.routes.AHM_PUN.pendingPassengers).toBe(1)
    expect(ov.routes.AHM_PUN.revenueInr).toBe(400)
    expect(ov.routes.PUN_AHM.cancelledSeatsCount).toBe(1)
    expect(ov.totals.totalBoarded).toBe(1)
    expect(ov.totals.pendingRefundsCount).toBe(1)

    // Verify /api/admin/route-passengers enrichment
    const rpRes = await getRoutePassengers(
      new Request(`http://localhost/api/admin/route-passengers?routeId=AHM_PUN&date=${date}`)
    )
    expect(rpRes.status).toBe(200)
    const rp = await rpRes.json()
    expect(rp.totalPassengers).toBe(2)
    expect(rp.routeSummary.maleCount).toBe(1)
    expect(rp.routeSummary.femaleCount).toBe(1)
    expect(rp.routeSummary.boardedCount).toBe(1)
    expect(rp.passengers[0].bookingChannel).toBe('ONLINE')
    expect(rp.passengers[0].bookedAtFormatted).toBeTruthy()
    expect(Array.isArray(rp.tripBreakdown)).toBe(true)

    // Verify /api/admin/cancellations enrichment (real PENDING status + split + passengersDetail)
    const canRes = await getCancellations(new Request('http://localhost/api/admin/cancellations'))
    expect(canRes.status).toBe(200)
    const can = await canRes.json()
    expect(can.totalCancelledCount).toBe(1)
    expect(can.totalSeatsCancelled).toBe(1)
    expect(can.pendingRefundCount).toBe(1)
    expect(can.walletRefundTotal).toBe(150)
    expect(can.razorpayRefundTotal).toBe(50)
    expect(can.routeBreakdown.PUN_AHM.count).toBe(1)
    const rec = can.cancellations[0]
    expect(rec.refundStatus).toBe('PENDING')
    expect(rec.walletRefundAmount).toBe(150)
    expect(rec.sourceRefundAmount).toBe(50)
    expect(rec.pickupStop).toBe('Wakadewadi')
    expect(rec.dropStop).toBe('Delhigate')
    expect(rec.passengersDetail).toHaveLength(1)
    expect(rec.passengersDetail[0].name).toBe('Amit Deshmukh')
  })
})
