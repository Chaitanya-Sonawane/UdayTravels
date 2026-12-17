import { getAdminDb } from '../firebase/admin'
import { AppError, ErrorCodes } from '../errors/app-error'
import { OrdersRepository } from '../data/orders.repo'
import { SeatsRepository, BusSeatsDoc } from '../data/seats.repo'
import { AvailabilityRepository } from '../data/availability.repo'
import { TicketsRepository } from '../data/tickets.repo'
import { WalletsRepository } from '../data/wallets.repo'
import { PaymentsRepository } from '../data/payments.repo'
import { BookingsRepository, BookingDocument } from '../data/bookings.repo'
import { TripsRepository } from '../data/trips.repo'
import { bookSeatsInRtdb } from '../firebase/rtdb'
import { OrderDoc } from '../schemas/booking.schema'
import { TicketDoc } from '../schemas/ticket.schema'
import { PaymentDoc } from '../schemas/payment.schema'
import { generateQrToken } from './signature'
import {
  fetchRazorpayPayment,
  fetchRazorpayOrderPayments,
  captureRazorpayPayment,
  issueRazorpayRefund,
} from './razorpay'
import { notifySeatChartUpdate } from '../server/realtime-bus'
import { getRoute } from '../config/routes'
import { isProductionRuntime } from '../server/env'
import { validatePaise } from '../money'
import { sendBookingConfirmedPush } from '../notifications/push'

export interface ConfirmBookingParams {
  grp: string
  paymentId?: string
  source: 'VERIFY_API' | 'WEBHOOK' | 'WALLET_ONLY' | 'RECOVERY'
}

export interface ConfirmBookingResult {
  ticketNo: string
  order: OrderDoc
  isNewConfirmation: boolean
  ticket?: TicketDoc
}

function getOnlinePaymentPaise(order: OrderDoc & { amountPaise?: number }): number {
  return order.razorpayPaise ?? order.amountPaise ?? 0
}

export async function confirmBooking(
  params: ConfirmBookingParams
): Promise<ConfirmBookingResult> {
  const { grp, paymentId, source } = params
  const db = getAdminDb()

  // 1. First transactional read to check existing confirmation (Idempotency)
  const existingOrder = await OrdersRepository.getOrder(grp)
  if (!existingOrder) {
    throw new AppError(ErrorCodes.ORDER_NOT_FOUND, `Order for group ${grp} not found`)
  }

  if (existingOrder.status === 'CONFIRMED' && existingOrder.ticketNo) {
    return {
      ticketNo: existingOrder.ticketNo,
      order: existingOrder,
      isNewConfirmation: false,
    }
  }

  if (existingOrder.status !== 'CREATED') {
    throw new AppError(
      ErrorCodes.INVALID_TICKET_STATE,
      `Cannot confirm order with status ${existingOrder.status}`
    )
  }

  // Enforce strict arithmetic conservation on stored order amounts
  const orderWalletDebitPaise = existingOrder.walletDebitPaise ?? 0
  const orderRazorpayPaise = getOnlinePaymentPaise(existingOrder)

  validatePaise(existingOrder.totalPaise, 'Order totalPaise', { positive: true })
  validatePaise(orderWalletDebitPaise, 'Order walletDebitPaise')
  validatePaise(orderRazorpayPaise, 'Order razorpayPaise')
  if (orderWalletDebitPaise + orderRazorpayPaise !== existingOrder.totalPaise) {
    throw new AppError(
      ErrorCodes.AMOUNT_MISMATCH,
      'Order financial split invariant violated (walletDebit + razorpay !== total)'
    )
  }
  if (orderRazorpayPaise === 0 && orderWalletDebitPaise !== existingOrder.totalPaise) {
    throw new AppError(
      ErrorCodes.AMOUNT_MISMATCH,
      'Zero external payable requires full wallet balance debit coverage'
    )
  }

  // 2. If Razorpay payment is expected, verify external payment
  let paymentDetails:
    | {
        id: string
        order_id: string
        amount: number
        currency?: string
        status: string
        method?: string
        email?: string
        contact?: string
      }
    | undefined

  if (orderRazorpayPaise > 0) {
    const rzpId = paymentId || existingOrder.razorpayPaymentId
    if (!rzpId) {
      throw new AppError(
        ErrorCodes.PAYMENT_NOT_FOUND,
        'Payment ID required to confirm order with external payable amount'
      )
    }

    paymentDetails = await fetchRazorpayPayment(
      rzpId,
      orderRazorpayPaise,
      existingOrder.razorpayOrderId
    )

    // Bind Razorpay payment strictly to this order's Razorpay order_id (blocks cross-order replay)
    if (
      existingOrder.razorpayOrderId &&
      paymentDetails.order_id &&
      paymentDetails.order_id !== existingOrder.razorpayOrderId
    ) {
      throw new AppError(
        ErrorCodes.AMOUNT_MISMATCH,
        `Payment ${rzpId} belongs to a different Razorpay order (${paymentDetails.order_id})`
      )
    }

    if (paymentDetails.currency && paymentDetails.currency.toUpperCase() !== 'INR') {
      throw new AppError(
        ErrorCodes.AMOUNT_MISMATCH,
        `Unsupported payment currency ${paymentDetails.currency}; expected INR`
      )
    }

    // In Razorpay, payments may be in 'authorized' status requiring auto-capture
    if (paymentDetails.status === 'authorized') {
      paymentDetails = await captureRazorpayPayment(rzpId, orderRazorpayPaise)
    }

    if (paymentDetails.status !== 'captured') {
      if (!isProductionRuntime() && rzpId.startsWith('pay_test_')) {
        paymentDetails.status = 'captured'
      } else {
        throw new AppError(
          ErrorCodes.PAYMENT_NOT_CAPTURED,
          `Payment ${rzpId} is not captured (status: ${paymentDetails.status})`
        )
      }
    }

    if (paymentDetails.amount !== orderRazorpayPaise) {
      throw new AppError(
        ErrorCodes.PAYMENT_AMOUNT_MISMATCH,
        `Captured payment amount (${paymentDetails.amount} paise) does not match expected (${orderRazorpayPaise} paise)`
      )
    }
  }

  // 3. Execute authoritative Firestore confirmation transaction
  const ticketNo = TicketsRepository.generateTicketNo(existingOrder.routeId)
  const nowIso = new Date().toISOString()
  const busNumber = 'MH 16 DP 4951'
  const qrToken = generateQrToken(ticketNo, existingOrder.travelDate, busNumber)

  const routeConfig = getRoute(existingOrder.routeId)
  const timePart = existingOrder.tripId.split('_')[2]
  const pickupTime =
    timePart && timePart.length >= 4
      ? `${timePart.slice(0, 2)}:${timePart.slice(2, 4)}`
      : '06:00'
  const pickup = {
    pointId: existingOrder.pickup?.pointId || '',
    name: existingOrder.pickup?.name || routeConfig?.boardingPoints[0] || 'Office · 6:30 AM',
    pickupTime: existingOrder.pickup?.pickupTime || pickupTime,
    time: existingOrder.pickup?.pickupTime || pickupTime,
  }
  const drop = {
    pointId: existingOrder.drop?.pointId || '',
    name: existingOrder.drop?.name || routeConfig?.dropPoints[0] || 'Wakadewadi',
  }

  try {
    const confirmation = await (db as any).runTransaction(async (t: FirebaseFirestore.Transaction) => {
      // Phase 1: Execute ALL transaction reads before ANY writes (required by Cloud Firestore)
      const order = await OrdersRepository.getOrderInTx(t, grp)
      if (!order) {
        throw new AppError(ErrorCodes.ORDER_NOT_FOUND, `Order ${grp} not found in transaction`)
      }
      if (order.status === 'CONFIRMED' && order.ticketNo) {
        return { ticketNo: order.ticketNo, order, isNewConfirmation: false }
      }
      if (
        order.status !== 'CREATED' ||
        order.totalPaise !== existingOrder.totalPaise ||
        (order.walletDebitPaise ?? 0) !== orderWalletDebitPaise ||
        getOnlinePaymentPaise(order) !== orderRazorpayPaise ||
        order.razorpayOrderId !== existingOrder.razorpayOrderId
      ) {
        throw new AppError(ErrorCodes.CONFLICT, 'Order changed during payment confirmation')
      }

      const busSeatsSnap = await t.get(
        db.collection('bus_seats').doc(`${order.tripId}_${order.travelDate}`)
      )
      const walletDoc =
        orderWalletDebitPaise > 0 ? await WalletsRepository.getWalletDocInTx(t, order.uid) : null
      const availSnap = await AvailabilityRepository.readAvailabilitySnapInTx(
        t,
        order.routeId,
        order.travelDate
      )

      const busSeatsData = busSeatsSnap.exists
        ? (busSeatsSnap.data() as BusSeatsDoc).seats || {}
        : {}

      const hasCapturedOnlinePayment = Boolean(
        orderRazorpayPaise > 0 && paymentDetails && paymentDetails.status === 'captured'
      )

      for (const seatId of order.seatIds) {
        const seat = busSeatsData[seatId]
        // If seat was already marked confirmed for this order/ticket, allow idempotent continuation
        if (seat && seat.state === 'CONFIRMED' && (seat.grp === grp || seat.ticketNo === existingOrder.ticketNo)) {
          continue
        }
        // Reject if another user already confirmed this seat
        if (seat && seat.state === 'CONFIRMED') {
          throw new AppError(
            ErrorCodes.SEAT_OWNERSHIP_FAILED,
            `Seat ${seatId} is already booked by another passenger`
          )
        }
        // Allow claiming unlocked ('AVAILABLE'/missing) seats when payment was genuinely captured (e.g. user went back mid-flow)
        if (hasCapturedOnlinePayment && (!seat || seat.state === 'AVAILABLE')) {
          continue
        }
        if (!seat || seat.state !== 'HELD' || seat.grp !== grp) {
          throw new AppError(
            ErrorCodes.SEAT_OWNERSHIP_FAILED,
            `Seat ${seatId} hold is no longer valid or owned by this order`
          )
        }
      }

      // Phase 2: Execute ALL transaction writes
      if (orderWalletDebitPaise > 0 && walletDoc) {
        WalletsRepository.finalizeDebitInTx(
          t,
          order.uid,
          grp,
          orderWalletDebitPaise,
          ticketNo,
          walletDoc
        )
      }

      SeatsRepository.confirmSeatsInTx(
        t,
        order.tripId,
        order.travelDate,
        order.seatIds,
        grp,
        ticketNo,
        order.passengers,
        order.uid,
        busSeatsSnap.exists ? (busSeatsSnap.data() as BusSeatsDoc) : undefined
      )

      AvailabilityRepository.applyBookedAdjustmentInTx(
        t,
        availSnap,
        order.routeId,
        order.travelDate,
        order.tripId,
        order.seatIds.length
      )

      // Create Ticket Document
      const ticketDoc: TicketDoc = {
        ticketNo,
        grp,
        uid: order.uid,
        status: 'CONFIRMED',
        route: {
          from: order.routeId === 'AHM_PUN' ? 'Ahilyanagar' : 'Pune',
          to: order.routeId === 'AHM_PUN' ? 'Pune' : 'Ahilyanagar',
          routeId: order.routeId,
        },
        travelDate: order.travelDate,
        tripId: order.tripId,
        busName: order.busName && !order.busName.includes('Uday Express') ? order.busName : 'Uday Bus',
        busNumber,
        seatLayout: '3+2 Seater',
        pickup,
        drop,
        passengers: order.passengers.map((p) => ({
          seat: p.seat,
          title: '',
          name: p.name,
          age: p.age,
          gender: p.gender,
        })),
        contactMobile: paymentDetails?.contact || '9876543210',
        email: paymentDetails?.email,
        fare: {
          perSeatPaise: order.perSeatPaise,
          seats: order.seatIds.length,
          totalPaise: order.totalPaise,
          taxesPaise: 0,
        },
        payment: {
          method: paymentDetails?.method || (orderWalletDebitPaise > 0 ? 'WALLET' : 'ONLINE'),
          razorpayPaymentId: paymentDetails?.id,
          razorpayOrderId: paymentDetails?.order_id || order.razorpayOrderId,
          walletDebitPaise: orderWalletDebitPaise,
          razorpayPaise: orderRazorpayPaise,
          paidAt: nowIso,
        },
        bookedAt: nowIso,
        qrToken,
        createdAt: nowIso,
        updatedAt: nowIso,
        schemaVersion: 1,
      }
      TicketsRepository.createTicketInTx(t, ticketDoc)

      // Create Payment Document if external payment was made
      if (paymentDetails) {
        const paymentDoc: PaymentDoc = {
          razorpayPaymentId: paymentDetails.id,
          razorpayOrderId: paymentDetails.order_id,
          grp,
          uid: order.uid,
          amountPaise: paymentDetails.amount,
          currency: 'INR',
          status: 'captured',
          method: paymentDetails.method,
          email: paymentDetails.email,
          contact: paymentDetails.contact,
          createdAt: nowIso,
          updatedAt: nowIso,
          schemaVersion: 1,
        }
        PaymentsRepository.createPaymentInTx(t, paymentDoc)
      }

      const confirmationUpdate = {
        status: 'CONFIRMED' as const,
        walletDebitPaise: orderWalletDebitPaise,
        razorpayPaise: orderRazorpayPaise,
        ticketNo,
        razorpayPaymentId: paymentDetails?.id,
      }
      OrdersRepository.updateOrderInTx(t, grp, confirmationUpdate)
      return {
        ticketNo,
        ticket: ticketDoc,
        order: { ...order, ...confirmationUpdate, updatedAt: nowIso },
        isNewConfirmation: true,
      }
    }, { maxAttempts: 15 }) as ConfirmBookingResult

    if (!confirmation.isNewConfirmation) return confirmation

    // Sync the independent mirrors in parallel before handing off the ticket.
    const syncBooking = async () => {
      const bookingDoc: BookingDocument = {
        id: grp,
        bookingId: grp,
        userId: existingOrder.uid,
        tripId: existingOrder.tripId,
        routeId: existingOrder.routeId,
        busId: 'bus_mh16dp4951',
        travelDate: existingOrder.travelDate,
        departureTime: pickup.pickupTime || pickupTime,
        pickup: {
          pointId: pickup.pointId,
          name: pickup.name,
          pickupTime: pickup.pickupTime || pickupTime,
        },
        drop: {
          pointId: drop.pointId,
          name: drop.name,
        },
        pickupPoint: { name: pickup.name, time: pickup.pickupTime || pickupTime },
        dropPoint: { name: drop.name },
        seats: existingOrder.seatIds,
        passengers: existingOrder.passengers.map((p) => ({
          name: p.name,
          age: p.age,
          gender: p.gender,
          seat: p.seat,
        })),
        fare: {
          perSeat: existingOrder.perSeatPaise / 100,
          seats: existingOrder.seatIds.length,
          total: existingOrder.totalPaise / 100,
        },
        totalAmount: existingOrder.totalPaise / 100,
        status: 'confirmed',
        paymentId: paymentDetails?.id || existingOrder.razorpayPaymentId,
        ticketId: ticketNo,
        ticketNo,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      await BookingsRepository.createBooking(bookingDoc)
    }

    const syncRealtimeSeats = async () => {
      const seatGenders: Record<string, 'Male' | 'Female'> = {}
      for (const p of existingOrder.passengers || []) {
        const sId = p.seat
        if (sId) {
          seatGenders[sId] =
            p.gender === 'female' || String(p.gender) === 'F' ? 'Female' : 'Male'
        }
      }
      await bookSeatsInRtdb({
        tripId: existingOrder.tripId,
        seatIds: existingOrder.seatIds,
        userId: existingOrder.uid,
        ticketId: ticketNo,
        ticketNo,
        bookingId: grp,
        seatGenders,
      })
    }

    await Promise.allSettled([
      syncBooking(),
      TripsRepository.recordBookingInTrip(
        existingOrder.tripId,
        existingOrder.seatIds.length,
        existingOrder.seatIds
      ),
      syncRealtimeSeats(),
    ])

    // Notify real-time SSE stream listeners
    notifySeatChartUpdate({
      tripId: existingOrder.tripId,
      date: existingOrder.travelDate,
      route: existingOrder.routeId,
    })

    // Fire-and-forget Android FCM confirmation notification
    void sendBookingConfirmedPush({
      uid: existingOrder.uid,
      ticketNo: confirmation.ticketNo,
      routeLabel: existingOrder.routeId === 'AHM_PUN' ? 'Ahilyanagar → Pune' : 'Pune → Ahilyanagar',
      travelDate: existingOrder.travelDate,
      seats: existingOrder.seatIds,
    }).catch(() => {})

    return confirmation
  } catch (err: unknown) {
    // If confirmation failed because seats were lost after payment, issue auto-refund intent
    if (paymentDetails && err instanceof AppError && err.code === ErrorCodes.SEAT_OWNERSHIP_FAILED) {
      try {
        await issueRazorpayRefund({
          paymentId: paymentDetails.id,
          amountPaise: paymentDetails.amount,
          notes: { reason: 'FULFILLMENT_SEAT_LOST', grp },
        })
      } catch {
        // Non-blocking auto-refund failure handled via reconciliation
      }
    }
    throw err
  }
}

const RECENT_ORDER_RECONCILE_WINDOW_MS = 72 * 3600 * 1000

/**
 * Checks whether a pending ('CREATED') order was actually paid on Razorpay (or already holds a paymentId),
 * and idempotently generates the confirmed ticket + booking history record if captured.
 */
export async function reconcilePaidOrder(order: OrderDoc): Promise<TicketDoc | null> {
  if (!order) return null

  if (order.status === 'CONFIRMED' && order.ticketNo) {
    return (await TicketsRepository.getTicket(order.ticketNo)) || (await TicketsRepository.getTicketByGrp(order.grp))
  }

  if (order.status !== 'CREATED') {
    return null
  }

  const onlinePaise = getOnlinePaymentPaise(order)
  if (onlinePaise <= 0) {
    return null
  }

  let matchedPaymentId = order.razorpayPaymentId

  if (!matchedPaymentId && order.razorpayOrderId) {
    const payments = await fetchRazorpayOrderPayments(order.razorpayOrderId)
    const paid = payments.find(
      (p) =>
        (p.status === 'captured' || p.status === 'authorized') &&
        p.amount >= onlinePaise &&
        p.id
    )
    if (paid) {
      matchedPaymentId = paid.id
    }
  }

  if (!matchedPaymentId) {
    return null
  }

  try {
    const res = await confirmBooking({
      grp: order.grp,
      paymentId: matchedPaymentId,
      source: 'RECOVERY',
    })
    return res.ticket ?? (await TicketsRepository.getTicket(res.ticketNo))
  } catch {
    return null
  }
}

/**
 * Scans recent unconfirmed orders for a user and generates tickets for any paid orders
 * (e.g. when user closed checkout or navigated back before client verification completed).
 */
export async function reconcileUserPendingOrders(uid: string): Promise<void> {
  if (!uid) return
  try {
    const orders = await OrdersRepository.listUserOrders(uid)
    const cutoff = Date.now() - RECENT_ORDER_RECONCILE_WINDOW_MS
    const candidates = orders.filter((o) => {
      if (o.status !== 'CREATED') return false
      if (!o.razorpayOrderId && !o.razorpayPaymentId) return false
      const createdMs = new Date(o.createdAt || 0).getTime()
      return Number.isNaN(createdMs) || createdMs >= cutoff
    })

    if (candidates.length === 0) return
    await Promise.allSettled(candidates.slice(0, 5).map((order) => reconcilePaidOrder(order)))
  } catch {
    // Non-fatal: normal ticket history still returns all confirmed tickets
  }
}
