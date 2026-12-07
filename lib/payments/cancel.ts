import { getAdminDb } from '../firebase/admin'
import { AppError, ErrorCodes } from '../errors/app-error'
import { TicketsRepository } from '../data/tickets.repo'
import { SeatsRepository, BusSeatsDoc } from '../data/seats.repo'
import { AvailabilityRepository } from '../data/availability.repo'
import { WalletsRepository } from '../data/wallets.repo'
import { RefundsRepository } from '../data/refunds.repo'
import { BookingsRepository } from '../data/bookings.repo'
import { TripsRepository } from '../data/trips.repo'
import { cancelSeatsInRtdb } from '../firebase/rtdb'
import { isCancellationAllowed, computeRefund, RefundBreakdown } from '../money/refund'
import { compute2575Refund } from '../time/cancellation-format'
import { RefundDoc, TicketDoc } from '../schemas/ticket.schema'
import { notifySeatChartUpdate } from '../server/realtime-bus'
import { issueRefund } from './refund'

export interface CancelBookingParams {
  ticketNo: string
  callerUid: string
  isAnonymous?: boolean
  reason?: string
  selectedSeats?: string[]
  idempotencyKey?: string
  walletOnly?: boolean
}

export interface CancelBookingResult {
  ticket: TicketDoc
  refund: RefundBreakdown
  refundDoc?: RefundDoc
}

export async function cancelBooking(
  params: CancelBookingParams
): Promise<CancelBookingResult> {
  const { ticketNo, callerUid, isAnonymous, reason } = params
  const db = getAdminDb()

  const ticket = await TicketsRepository.getTicket(ticketNo)
  if (!ticket) {
    throw new AppError(ErrorCodes.NOT_FOUND, `Ticket ${ticketNo} not found`)
  }

  const isOperatorOverride = callerUid === 'admin' || callerUid === 'driver'

  // Authorize caller: must be ticket owner, admin, or active driver
  if (ticket.uid !== callerUid && !isOperatorOverride) {
    throw new AppError(ErrorCodes.FORBIDDEN, 'You do not have permission to cancel this ticket')
  }

  if (ticket.status === 'CANCELLED') {
    throw new AppError(ErrorCodes.ALREADY_CANCELLED, `Ticket ${ticketNo} is already cancelled`)
  }

  if (ticket.status !== 'CONFIRMED') {
    throw new AppError(
      ErrorCodes.INVALID_TICKET_STATE,
      `Cannot cancel ticket in ${ticket.status} status`
    )
  }

  // Resolve departure time from ticket pickup or trip ID
  const departureTime =
    ticket.pickup?.pickupTime ||
    ticket.pickup?.time ||
    (ticket.tripId ? ticket.tripId.split('_')[2] : undefined) ||
    '06:00'

  // Cancellation policy check in IST
  const policyCheck = isCancellationAllowed({
    routeId: ticket.route.routeId,
    travelDate: ticket.travelDate,
    departureTime,
    bookedAtIso: ticket.bookedAt,
    allowAdminOverride: isOperatorOverride,
  })

  if (!policyCheck.allowed) {
    throw new AppError(
      ErrorCodes.CANCELLATION_WINDOW_CLOSED,
      policyCheck.reason || 'Cancellation window is closed for this journey'
    )
  }

  // Anonymous user check: in production strict mode without verified contact mobile
  if (isAnonymous && !isOperatorOverride && process.env.NODE_ENV === 'production' && !ticket.contactMobile) {
    throw new AppError(
      ErrorCodes.ACCOUNT_LINK_REQUIRED,
      'Please sign in or link your phone number to cancel and receive your refund'
    )
  }

  // Determine which seats are being cancelled (partial vs full)
  const allPassengerSeats = ticket.passengers.map((p) => p.seat)
  const isPartial =
    Array.isArray(params.selectedSeats) &&
    params.selectedSeats.length > 0 &&
    params.selectedSeats.length < allPassengerSeats.length

  const seatsToCancel = isPartial
    ? params.selectedSeats!.filter((s) => allPassengerSeats.includes(s))
    : allPassengerSeats

  if (seatsToCancel.length === 0) {
    throw new AppError(ErrorCodes.INVALID_INPUT, 'No valid seats selected for cancellation')
  }

  const fraction = seatsToCancel.length / allPassengerSeats.length
  const proratedTotalPaidPaise = Math.round(ticket.fare.totalPaise * fraction)

  // Compute refund (Support Wallet-Only refund policy)
  const isWalletOnly =
    process.env.CANCELLATION_REFUND_POLICY === 'WALLET_ONLY' ||
    params.walletOnly === true ||
    ticket.payment?.method === 'WALLET'

  const isCounterBooking =
    ticket.uid === 'admin_manual_booking' ||
    ticket.payment?.method?.toLowerCase().includes('counter') ||
    ticket.payment?.method?.toLowerCase().includes('cash')

  let refundBreakdown: RefundBreakdown
  if (isWalletOnly) {
    refundBreakdown = {
      totalPaidPaise: proratedTotalPaidPaise,
      feePaise: 0,
      netRefundPaise: proratedTotalPaidPaise,
      sourceRefundPaise: 0,
      walletRefundPaise: proratedTotalPaidPaise,
      seatCount: seatsToCancel.length,
    }
  } else if (isCounterBooking) {
    refundBreakdown = {
      totalPaidPaise: proratedTotalPaidPaise,
      feePaise: 0,
      netRefundPaise: proratedTotalPaidPaise,
      sourceRefundPaise: proratedTotalPaidPaise,
      walletRefundPaise: 0,
      seatCount: seatsToCancel.length,
    }
  } else if (ticket.payment.walletDebitPaise === 0 && ticket.payment.razorpayPaise > 0) {
    const split = compute2575Refund(proratedTotalPaidPaise)
    refundBreakdown = {
      totalPaidPaise: proratedTotalPaidPaise,
      feePaise: split.cancellationFeePaise,
      netRefundPaise: split.walletCreditPaise,
      sourceRefundPaise: 0,
      walletRefundPaise: split.walletCreditPaise,
      seatCount: seatsToCancel.length,
    }
  } else {
    refundBreakdown = computeRefund({
      totalPaidPaise: proratedTotalPaidPaise,
      seatCount: seatsToCancel.length,
      sourcePaidPaise: Math.round(ticket.payment.razorpayPaise * fraction),
      walletPaidPaise: Math.round(ticket.payment.walletDebitPaise * fraction),
    })
  }

  const nowIso = new Date().toISOString()
  let createdRefundDoc: RefundDoc | undefined

  // If ticket was created under an anonymous/guest UID without a users doc, credit the matching registered profile wallet if one exists
  let walletCreditUid = ticket.uid
  if (refundBreakdown.walletRefundPaise > 0 && !process.env.VITEST) {
    try {
      const ownerSnap = await db.collection('users').doc(ticket.uid).get()
      if (!ownerSnap.exists && ticket.contactMobile) {
        const cleanMobile = ticket.contactMobile.replace(/\D/g, '').slice(-10)
        if (/^[6-9]\d{9}$/.test(cleanMobile)) {
          const matchedUsers = await db
            .collection('users')
            .where('mobile', '==', cleanMobile)
            .limit(1)
            .get()
          if (!matchedUsers.empty && matchedUsers.docs[0]) {
            walletCreditUid = matchedUsers.docs[0].id
          }
        }
      }
    } catch {
      // Fall back to ticket.uid safely
    }
  }

  await db.runTransaction(async (t) => {
    // Phase 1: Execute ALL transaction reads before ANY writes (required by Cloud Firestore)
    const txTicket = await TicketsRepository.getTicketInTx(t, ticketNo)
    if (!txTicket || txTicket.status !== 'CONFIRMED') {
      throw new AppError(ErrorCodes.CONFLICT, 'Ticket status changed concurrently')
    }

    const busSeatsSnap = await t.get(
      db.collection('bus_seats').doc(`${txTicket.tripId}_${txTicket.travelDate}`)
    )
    const availSnap = await AvailabilityRepository.readAvailabilitySnapInTx(
      t,
      txTicket.route.routeId,
      txTicket.travelDate
    )
    const targetWalletUid = walletCreditUid || txTicket.uid
    const walletDoc =
      refundBreakdown.walletRefundPaise > 0
        ? await WalletsRepository.getWalletDocInTx(t, targetWalletUid)
        : null

    // Phase 2: Execute ALL transaction writes
    SeatsRepository.releaseSeatsInTx(
      t,
      txTicket.tripId,
      txTicket.travelDate,
      seatsToCancel,
      busSeatsSnap.exists ? (busSeatsSnap.data() as BusSeatsDoc) : undefined
    )

    AvailabilityRepository.applyBookedAdjustmentInTx(
      t,
      availSnap,
      txTicket.route.routeId,
      txTicket.travelDate,
      txTicket.tripId,
      -seatsToCancel.length
    )

    if (refundBreakdown.walletRefundPaise > 0 && walletDoc) {
      WalletsRepository.creditInTx(
        t,
        targetWalletUid,
        refundBreakdown.walletRefundPaise,
        'REFUND',
        ticketNo,
        `Refund for cancelled seat(s) ${seatsToCancel.join(', ')} on ticket ${ticketNo}`,
        walletDoc
      )
    }

    // 4. Create Refund record for Razorpay payment refund if applicable
    if (refundBreakdown.sourceRefundPaise > 0) {
      createdRefundDoc = {
        ticketNo,
        uid: txTicket.uid,
        grp: txTicket.grp,
        totalPaidPaise: refundBreakdown.totalPaidPaise,
        feePaise: refundBreakdown.feePaise,
        netRefundPaise: refundBreakdown.netRefundPaise,
        sourceRefundPaise: refundBreakdown.sourceRefundPaise,
        walletRefundPaise: refundBreakdown.walletRefundPaise,
        status: 'PENDING',
        createdAt: nowIso,
        updatedAt: nowIso,
        schemaVersion: 1,
      }
      RefundsRepository.createRefundInTx(t, createdRefundDoc)
    }

    // 5. Update Ticket status (CANCELLED if all seats cancelled, remaining CONFIRMED if partial)
    const defaultCancelReason =
      callerUid === 'driver'
        ? 'Cancelled by Driver (Passenger not coming)'
        : callerUid === 'admin'
        ? 'Administrative / Counter override'
        : 'Cancelled by user via Web App'

    if (!isPartial) {
      TicketsRepository.updateTicketInTx(t, ticketNo, {
        status: 'CANCELLED',
        cancellationFeePaise: refundBreakdown.feePaise,
        refundPaise: refundBreakdown.netRefundPaise,
        cancellationSource: isOperatorOverride ? 'MANUAL_ADMIN_OVERRIDE' : 'WEBAPP_USER_SELF_SERVICE',
        cancellationReason: reason || defaultCancelReason,
        cancelledAt: nowIso,
      })
    } else {
      const remainingPassengers = txTicket.passengers.filter((p) => !seatsToCancel.includes(p.seat))
      const cancelledPassengers = txTicket.passengers.filter((p) => seatsToCancel.includes(p.seat))
      const remainingTotalPaise = txTicket.fare.totalPaise - proratedTotalPaidPaise

      TicketsRepository.updateTicketInTx(t, ticketNo, {
        passengers: remainingPassengers,
        fare: {
          ...txTicket.fare,
          seats: remainingPassengers.length,
          totalPaise: remainingTotalPaise,
        },
        cancellationFeePaise: (txTicket.cancellationFeePaise || 0) + refundBreakdown.feePaise,
        refundPaise: (txTicket.refundPaise || 0) + refundBreakdown.netRefundPaise,
        cancellationSource: isOperatorOverride ? 'MANUAL_ADMIN_OVERRIDE' : 'WEBAPP_USER_SELF_SERVICE',
        cancellationReason: reason || defaultCancelReason,
        cancelledPassengers: [...((txTicket as any).cancelledPassengers || []), ...cancelledPassengers],
        updatedAt: nowIso,
      })
    }
  })

  // Update Bookings collection
  try {
    if (!isPartial) {
      await BookingsRepository.updateBookingStatus(ticket.grp, 'cancelled')
    }
  } catch {
    // Non-blocking secondary mirror update
  }

  // Update Trips collection
  try {
    await TripsRepository.recordCancellationInTrip(ticket.tripId, seatsToCancel.length, seatsToCancel)
  } catch {
    // Non-blocking secondary mirror update
  }

  // Update Firebase Realtime Database live seat states
  try {
    await cancelSeatsInRtdb({ tripId: ticket.tripId, seatIds: seatsToCancel })
  } catch {
    // Non-blocking secondary mirror update
  }

  // Post-transaction external calls:
  // If external source refund is pending and payment ID exists, trigger external Razorpay refund
  if (createdRefundDoc && ticket.payment.razorpayPaymentId) {
    try {
      await issueRefund(ticketNo)
    } catch {
      // Refund already recorded as PENDING for retry
    }
  }

  // Notify real-time seat chart stream
  notifySeatChartUpdate({
    tripId: ticket.tripId,
    date: ticket.travelDate,
    route: ticket.route.routeId,
  })

  const updatedTicket = (await TicketsRepository.getTicket(ticketNo)) || ticket
  return {
    ticket: updatedTicket,
    refund: refundBreakdown,
    refundDoc: createdRefundDoc,
  }
}
