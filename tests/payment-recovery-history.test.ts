import { describe, expect, it, vi, afterEach } from 'vitest'
import { getAdminDb } from '@/lib/firebase/admin'
import { createLocalSessionToken } from '@/lib/auth/password'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { confirmBooking } from '@/lib/payments/confirm'
import { GET as bookingsGET } from '@/app/api/bookings/route'

describe('Paid Order Reconciliation into Ticket History on Back Navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reconciles a pending paid order into confirmed ticket history when user opens /api/bookings after pressing back', async () => {
    const uid = `usr_back_${Date.now()}`
    const grp = `hold_back_${Date.now()}`
    const rzpOrderId = `order_rzp_${Date.now()}`
    const rzpPaymentId = `pay_rzp_${Date.now()}`

    // Seed order stuck in CREATED after Razorpay payment (client navigated back before /api/payments/verify ran)
    await OrdersRepository.createOrder({
      grp,
      uid,
      routeId: 'AHM_PUN',
      tripId: 'AHM_PUN_0630',
      travelDate: '2026-12-22',
      busName: 'Uday Bus',
      seatIds: ['C1'],
      passengers: [{ seat: 'C1', name: 'Aarti Kulkarni', age: 27, gender: 'female' }],
      pickup: { name: 'Ekveera Chowk', pickupTime: '06:30' },
      drop: { name: 'Wakadewadi' },
      perSeatPaise: 20000,
      totalPaise: 20000,
      walletDebitPaise: 0,
      razorpayPaise: 20000,
      status: 'CREATED',
      razorpayOrderId: rzpOrderId,
      holdExpiresAt: Date.now() + 300_000,
      holdExtended: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 1,
    })

    // Seed seat hold in AVAILABLE state (simulates hold expiring or released when user backed out)
    // Reconcile must STILL confirm paid seat when Razorpay confirms captured payment
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any) => {
      const url = typeof input === 'string' ? input : input?.url || ''
      if (url.includes(`/orders/${rzpOrderId}/payments`)) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: rzpPaymentId,
                order_id: rzpOrderId,
                amount: 20000,
                currency: 'INR',
                status: 'captured',
                method: 'upi',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      if (url.includes(`/payments/${rzpPaymentId}`)) {
        return new Response(
          JSON.stringify({
            id: rzpPaymentId,
            order_id: rzpOrderId,
            amount: 20000,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }
      return new Response('{}', { status: 404 })
    })

    const sessionToken = createLocalSessionToken(uid, { mobile: '9822011223' })
    const res = await bookingsGET(
      new Request('http://localhost/api/bookings', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      })
    )
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(Array.isArray(json.tickets)).toBe(true)
    const generated = json.tickets.find((t: any) => t.grp === grp)
    expect(generated).toBeDefined()
    expect(generated.status).toBe('CONFIRMED')
    expect(generated.ticketNo).toBeTruthy()
    expect(generated.payment?.razorpayPaymentId).toBe(rzpPaymentId)

    // Verify order document was finalized to CONFIRMED idempotently
    const updatedOrder = await OrdersRepository.getOrder(grp)
    expect(updatedOrder?.status).toBe('CONFIRMED')
    expect(updatedOrder?.ticketNo).toBe(generated.ticketNo)

    // Calling confirmBooking again returns idempotently without duplicate ticket
    const dupRes = await confirmBooking({ grp, paymentId: rzpPaymentId, source: 'RECOVERY' })
    expect(dupRes.isNewConfirmation).toBe(false)
    expect(dupRes.ticketNo).toBe(generated.ticketNo)
    const persisted = await TicketsRepository.getTicket(generated.ticketNo)
    expect(persisted?.uid).toBe(uid)
  })

  it('still blocks confirmation when seat was already confirmed by another passenger', async () => {
    const uidOther = `usr_other_${Date.now()}`
    const grpOther = `hold_other_${Date.now()}`
    const rzpOrderId = `order_conflict_${Date.now()}`
    const rzpPaymentId = `pay_conflict_${Date.now()}`

    // Occupy seat D2 as CONFIRMED for another user first
    const db = getAdminDb()
    await db.runTransaction(async (t) => {
      const busSeats = await SeatsRepository.getBusSeats('AHM_PUN_0630', '2026-12-23')
      SeatsRepository.confirmSeatsInTx(
        t,
        'AHM_PUN_0630',
        '2026-12-23',
        ['D2'],
        'grp_taken_first',
        'UT-EXISTING-1',
        [{ seat: 'D2', gender: 'male' }],
        'uid_existing_rider',
        busSeats
      )
    })

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          id: rzpPaymentId,
          order_id: rzpOrderId,
          amount: 20000,
          currency: 'INR',
          status: 'captured',
          method: 'upi',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    )

    await OrdersRepository.createOrder({
      grp: grpOther,
      uid: uidOther,
      routeId: 'AHM_PUN',
      tripId: 'AHM_PUN_0630',
      travelDate: '2026-12-23',
      busName: 'Uday Bus',
      seatIds: ['D2'],
      passengers: [{ seat: 'D2', name: 'Late Rider', age: 29, gender: 'male' }],
      pickup: { name: 'Office', pickupTime: '06:30' },
      drop: { name: 'Wakadewadi' },
      perSeatPaise: 20000,
      totalPaise: 20000,
      walletDebitPaise: 0,
      razorpayPaise: 20000,
      status: 'CREATED',
      razorpayOrderId: rzpOrderId,
      holdExpiresAt: Date.now() + 300_000,
      holdExtended: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      schemaVersion: 1,
    })

    await expect(
      confirmBooking({ grp: grpOther, paymentId: rzpPaymentId, source: 'RECOVERY' })
    ).rejects.toThrow(/already booked by another passenger/i)
  })
})
