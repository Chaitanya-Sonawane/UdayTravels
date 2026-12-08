import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST as cancelTicket } from '../app/api/tickets/[ticketNo]/cancel/route'
import * as guard from '../lib/server/guard'
import { confirmBooking } from '../lib/payments/confirm'
import { cancelBooking } from '../lib/payments/cancel'
import { WalletsRepository } from '../lib/data/wallets.repo'
import { SeatsRepository } from '../lib/data/seats.repo'
import * as razorpay from '../lib/payments/razorpay'
import * as refundModule from '../lib/payments/refund'

describe('Uday Travels Wallet Booking & Split Payment Flow', () => {
  const tripId = 'AHM_PUN_0600'
  const travelDate = '2026-12-20'

  it('handles 100% Wallet booking payment, debits wallet balance, and creates BOOKING_PAYMENT ledger entry', async () => {
    const uid = 'traveler_wallet_full_user'
    const grp = 'grp_wallet_full_001'
    const seatId = 'A1'
    const nowIso = new Date().toISOString()
    const db = (await import('../lib/firebase/admin')).getAdminDb()

    // 1. Setup user wallet with ₹500 (50,000 paise)
    await db.runTransaction(async (t) => {
      const doc = await WalletsRepository.getWalletDocInTx(t, uid)
      WalletsRepository.creditInTx(
        t,
        uid,
        50000,
        'ADMIN_CREDIT',
        'SEED_WALLET',
        'Seed wallet ₹500',
        doc
      )
    })

    const initialWallet = await WalletsRepository.getWallet(uid)
    expect(initialWallet.balancePaise).toBe(50000)

    // 2. Place hold on seat A1 for ₹200 (20,000 paise)
    await SeatsRepository.placeHold(tripId, travelDate, [seatId], uid, grp, Date.now() + 300000)

    // Setup availability document
    await db.collection('availability').doc(`AHM_PUN_${travelDate}`).set({
      route: 'AHM_PUN',
      date: travelDate,
      trips: {
        [tripId]: { booked: 1, totalSeats: 50 },
      },
    })

    // Setup order doc in Firestore
    await db.collection('orders').doc(grp).set({
      grp,
      orderId: 'INTERNAL_WALLET_ONLY',
      amountPaise: 0,
      totalPaise: 20000,
      walletDebitPaise: 20000,
      paymentMethod: 'WALLET',
      currency: 'INR',
      receipt: `rcpt_${grp}`,
      status: 'CREATED',
      uid,
      tripId,
      travelDate,
      routeId: 'AHM_PUN',
      seatIds: [seatId],
      seats: [seatId],
      passengerCount: 1,
      passengers: [{ seat: seatId, title: 'Mr', name: 'Ramesh Patil', age: 34, gender: 'male' }],
      createdAt: nowIso,
      updatedAt: nowIso,
      schemaVersion: 1,
    })

    // 3. Confirm booking using 100% wallet
    const confirmResult = await confirmBooking({
      grp,
      paymentId: 'INTERNAL_WALLET_ONLY',
      source: 'WALLET_ONLY',
    })

    expect(confirmResult.ticketNo).toMatch(/^UT/)

    // 4. Verify wallet balance after booking: ₹500 - ₹200 = ₹300 (30,000 paise)
    const postBookingWallet = await WalletsRepository.getWallet(uid)
    expect(postBookingWallet.balancePaise).toBe(30000)

    // 5. Verify ledger contains BOOKING_PAYMENT entry
    const ledgerSnap = await db.collection('wallets').doc(uid).collection('ledger').get()
    const ledger = ledgerSnap.docs.map((d: any) => d.data())
    const bookingPaymentEntry = ledger.find(
      (entry: any) => entry.type === 'BOOKING_PAYMENT'
    )
    expect(bookingPaymentEntry).toBeDefined()
    expect(bookingPaymentEntry?.amountPaise).toBe(-20000)
    expect(bookingPaymentEntry?.balanceBeforePaise).toBe(50000)
    expect(bookingPaymentEntry?.balanceAfterPaise).toBe(30000)
    expect(bookingPaymentEntry?.referenceId).toBe(confirmResult.ticketNo)
  })

  it('balances the ledger through consecutive online, mixed and wallet-only bookings', async () => {
    const db = (await import('../lib/firebase/admin')).getAdminDb()
    const uid = 'wallet_cycle_user'
    const date = '2099-12-20'
    const fetchPayment = vi.spyOn(razorpay, 'fetchRazorpayPayment')
      .mockImplementation(async (id, amount = 0, orderId = '') => ({
        id, amount, order_id: orderId, status: 'captured', currency: 'INR',
      }))
    const externalRefund = vi.spyOn(razorpay, 'issueRazorpayRefund')
    const authenticated = (actorUid: string): guard.AuthResult => ({
      success: true,
      uid: actorUid,
      token: {
        uid: actorUid, sub: actorUid, aud: 'wallet-test', iss: 'wallet-test',
        iat: 0, auth_time: 0, exp: 4102444800,
        firebase: { identities: {}, sign_in_provider: 'password' },
      },
    })
    const auth = vi.spyOn(guard, 'requireUser').mockResolvedValue(authenticated(uid))

    try {
      const cycles = [
        { walletDebit: 0, online: 20000, seatIds: ['A1'], booked: 0, cancelled: 15000 },
        { walletDebit: 15000, online: 5000, seatIds: ['A1'], booked: 0, cancelled: 15000 },
        { walletDebit: 15000, online: 0, seatIds: ['A1'], booked: 0, cancelled: 11250 },
        { walletDebit: 0, online: 40002, seatIds: ['A1', 'A2'], booked: 11250, cancelled: 41251 },
      ]

      for (const [index, cycle] of cycles.entries()) {
        const grp = `grp_wallet_cycle_${index}`
        const totalPaise = cycle.walletDebit + cycle.online
        const holdExpiresAt = Date.now() + 600000
        await SeatsRepository.placeHold(tripId, date, cycle.seatIds, uid, grp, holdExpiresAt)
        if (cycle.walletDebit) {
          await db.runTransaction(async (tx) => {
            const wallet = await WalletsRepository.getWalletDocInTx(tx, uid)
            WalletsRepository.placeHoldInTx(tx, uid, grp, cycle.walletDebit, holdExpiresAt, wallet)
          })
        }

        await db.collection('orders').doc(grp).set({
          grp, uid, tripId, travelDate: date, routeId: 'AHM_PUN', status: 'CREATED',
          busName: 'Uday Bus', seatIds: cycle.seatIds, totalPaise,
          walletDebitPaise: cycle.walletDebit,
          // The initial online booking uses the legacy persisted amount field.
          ...(index === 0 ? { amountPaise: cycle.online } : { razorpayPaise: cycle.online }),
          razorpayOrderId: `order_wallet_cycle_${index}`,
          perSeatPaise: totalPaise / cycle.seatIds.length, holdExpiresAt,
          passengers: cycle.seatIds.map((seat) => ({ seat, name: 'Test Traveler', gender: 'female', age: 30 })),
          createdAt: new Date().toISOString(),
        })

        const params = {
          grp,
          paymentId: cycle.online ? `pay_wallet_cycle_${index}` : 'INTERNAL_WALLET_ONLY',
          source: cycle.online ? 'VERIFY_API' as const : 'WALLET_ONLY' as const,
        }
        if (index === 0) {
          fetchPayment.mockResolvedValueOnce({
            id: params.paymentId, amount: 1, order_id: 'order_wallet_cycle_0',
            status: 'captured', currency: 'INR',
          })
          await expect(confirmBooking(params)).rejects.toMatchObject({ code: 'PAYMENT_AMOUNT_MISMATCH' })
          expect((await WalletsRepository.getWallet(uid)).balancePaise).toBe(0)
        }

        const confirmations = await Promise.all([confirmBooking(params), confirmBooking(params)])
        const ticketNo = confirmations[0].ticketNo
        expect(confirmations.map((result) => result.ticketNo)).toEqual([ticketNo, ticketNo])
        expect(confirmations.filter((result) => result.isNewConfirmation)).toHaveLength(1)
        expect(await WalletsRepository.getWallet(uid)).toMatchObject({
          balancePaise: cycle.booked, availablePaise: cycle.booked, activeHolds: {},
        })

        const cancel = { ticketNo, callerUid: uid }
        if (cycle.seatIds.length > 1) {
          const partial = { ...cancel, selectedSeats: ['A1'] }
          const attempts = await Promise.allSettled([cancelBooking(partial), cancelBooking(partial)])
          expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
          await expect(cancelBooking(partial)).rejects.toThrow()
          expect((await WalletsRepository.getWallet(uid)).balancePaise).toBe(26251)
        }
        const result = await cancelBooking(cancel)
        const retryCancellation = () => cancelTicket(
          new NextRequest(`http://localhost/api/tickets/${ticketNo}/cancel`, { method: 'POST' }),
          { params: Promise.resolve({ ticketNo }) }
        )
        const retry = await retryCancellation()
        expect(retry.status).toBe(200)
        expect(await retry.json()).toMatchObject({
          alreadyCancelled: true,
          walletCreditPaise: totalPaise - Math.round(totalPaise * 0.25),
        })
        auth.mockResolvedValueOnce(authenticated('other_wallet_cycle_user'))
        expect((await retryCancellation()).status).toBe(403)
        expect((await WalletsRepository.getWallet(uid)).balancePaise).toBe(cycle.cancelled)
        expect(result.ticket.payment.razorpayPaise).toBe(cycle.online)
        expect(result.refund.sourceRefundPaise).toBe(0)

        const ledger = (await WalletsRepository.getLedger(uid)).filter((entry) => entry.referenceId === ticketNo)
        const debits = ledger.filter((entry) => entry.type === 'BOOKING_PAYMENT')
        expect(debits.map((entry) => entry.amountPaise)).toEqual(cycle.walletDebit ? [-cycle.walletDebit] : [])
        const credits = ledger.filter((entry) => entry.type === 'REFUND')
        expect(credits).toHaveLength(cycle.seatIds.length)
        expect(credits.reduce((sum, entry) => sum + entry.amountPaise, 0)).toBe(
          totalPaise - Math.round(totalPaise * 0.25)
        )
      }

      expect(fetchPayment).toHaveBeenCalledWith('pay_wallet_cycle_0', 20000, 'order_wallet_cycle_0')
      expect(externalRefund).not.toHaveBeenCalled()
    } finally {
      fetchPayment.mockRestore()
      externalRefund.mockRestore()
      auth.mockRestore()
    }
  })

  it('credits 75% of the fare to the wallet on mixed-payment cancellation', async () => {
    const uid = 'traveler_split_refund_user'
    const ticketNo = 'UT999111'
    const grp = 'grp_split_cancel_001'
    const seatId = 'B2'
    const nowIso = new Date().toISOString()
    const db = (await import('../lib/firebase/admin')).getAdminDb()

    // Fare ₹500 (50,000 paise): Paid ₹300 (30,000 paise) via Wallet + ₹200 (20,000 paise) via Razorpay
    const ticketDoc = {
      ticketNo,
      grp,
      uid,
      status: 'CONFIRMED',
      route: { from: 'Ahilyanagar', to: 'Pune', routeId: 'AHM_PUN' },
      travelDate,
      tripId,
      busName: 'Uday Express 01',
      busNumber: 'MH 16 DP 4951',
      seatLayout: '3+2 Seater',
      pickup: { name: 'Office', time: '06:00' },
      drop: { name: 'Shivajinagar', time: '08:45' },
      passengers: [{ seat: seatId, title: 'Mr', name: 'Suresh More', age: 40, gender: 'male' }],
      contactMobile: '9890066580',
      fare: {
        perSeatPaise: 50000,
        seats: 1,
        totalPaise: 50000,
        taxesPaise: 0,
      },
      payment: {
        method: 'SPLIT',
        walletDebitPaise: 30000,
        razorpayPaise: 20000,
        razorpayPaymentId: 'pay_mock_razorpay_999',
        paidAt: nowIso,
      },
      bookedAt: nowIso,
      qrToken: `${ticketNo}.mock`,
      createdAt: nowIso,
      updatedAt: nowIso,
      schemaVersion: 1,
    }

    await db.collection('tickets').doc(ticketNo).set(ticketDoc)
    await db.collection('availability').doc(`AHM_PUN_${travelDate}`).set({
      route: 'AHM_PUN',
      date: travelDate,
      trips: { [tripId]: { booked: 1, totalSeats: 50 } },
    })

    // Setup seat state
    await SeatsRepository.placeHold(tripId, travelDate, [seatId], uid, grp, Date.now() + 300000)
    await db.runTransaction(async (t) => {
      SeatsRepository.confirmSeatsInTx(t, tripId, travelDate, [seatId], grp, ticketNo, [
        { seat: seatId, gender: 'male' },
      ])
    })

    // Mock issueRefund
    vi.spyOn(refundModule, 'issueRefund').mockResolvedValue({
      ticketNo,
      status: 'PROCESSED',
      razorpayRefundId: 'rfnd_split_mock_123',
    })

    // Cancel booking
    const cancelResult = await cancelBooking({ ticketNo, callerUid: uid })

    expect(cancelResult.refund.feePaise).toBe(12500)
    expect(cancelResult.refund.netRefundPaise).toBe(37500)
    expect(cancelResult.refund.sourceRefundPaise).toBe(0)
    expect(cancelResult.refund.walletRefundPaise).toBe(37500)

    const wallet = await WalletsRepository.getWallet(uid)
    expect(wallet.balancePaise).toBe(37500)

    // Verify ticket is cancelled
    expect(cancelResult.ticket.status).toBe('CANCELLED')

    // Verify seat is released back to AVAILABLE
    const busSeats = await SeatsRepository.getBusSeats(tripId, travelDate)
    expect(busSeats.seats[seatId]?.state).toBe('AVAILABLE')
  })
})
