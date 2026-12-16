import { getAdminDb } from '../firebase/admin'
import { AppError, ErrorCodes } from '../errors/app-error'
import { TicketsRepository } from '../data/tickets.repo'
import { SeatsRepository, BusSeatsDoc } from '../data/seats.repo'
import { AvailabilityRepository } from '../data/availability.repo'
import { WalletsRepository } from '../data/wallets.repo'
import { BookingsRepository } from '../data/bookings.repo'
import { TripsRepository } from '../data/trips.repo'
import { cancelSeatsInRtdb } from '../firebase/rtdb'
import { isCancellationAllowed, RefundBreakdown } from '../money/refund'
import { compute2575Refund } from '../time/cancellation-format'
import { RefundDoc, TicketDoc } from '../schemas/ticket.schema'
import { notifySeatChartUpdate } from '../server/realtime-bus'
import { sendCancellationPush } from '../notifications/push'

export interface CancelBookingParams {
  ticketNo: string
  callerUid: string
  isAnonymous?: boolean
  reason?: string
  selectedSeats?: string[]
  idempotencyKey?: string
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

  const allPassengerSeats = ticket.passengers.map((passenger) => passenger.seat)
  const seatsToCancel = params.selectedSeats?.length
    ? [...new Set(params.selectedSeats)]
    : allPassengerSeats

  if (!seatsToCancel.length || seatsToCancel.some((seat) => !allPassengerSeats.includes(seat))) {
    throw new AppError(ErrorCodes.INVALID_INPUT, 'Some selected seats are no longer on this ticket')
  }

  const isPartial = seatsToCancel.length < allPassengerSeats.length
  const fraction = seatsToCancel.length / allPassengerSeats.length
  const proratedTotalPaidPaise = Math.round(ticket.fare.totalPaise * fraction)
  // Round the cumulative fee once so separate partial cancellations match a full cancellation.
  const previouslyCancelledPaise = (ticket.cancellationFeePaise ?? 0) + (ticket.refundPaise ?? 0)
  const feePaise = compute2575Refund(previouslyCancelledPaise + proratedTotalPaidPaise).cancellationFeePaise -
    compute2575Refund(previouslyCancelledPaise).cancellationFeePaise
  // Walk-in counter tickets use a shared staff UID and have no customer wallet.
  const isWalkInTicket = ticket.uid === 'admin_manual_booking'
  const walletCreditPaise = isWalkInTicket ? 0 : proratedTotalPaidPaise - feePaise
  const refundBreakdown: RefundBreakdown = {
    totalPaidPaise: proratedTotalPaidPaise,
    feePaise: isWalkInTicket ? 0 : feePaise,
    netRefundPaise: isWalkInTicket ? proratedTotalPaidPaise : walletCreditPaise,
    sourceRefundPaise: isWalkInTicket ? proratedTotalPaidPaise : 0,
    walletRefundPaise: walletCreditPaise,
    seatCount: seatsToCancel.length,
  }
  const nowIso = new Date().toISOString()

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
    if (
      !txTicket ||
      txTicket.status !== 'CONFIRMED' ||
      txTicket.fare.totalPaise !== ticket.fare.totalPaise ||
      txTicket.passengers.length !== allPassengerSeats.length ||
      seatsToCancel.some((seat) => !txTicket.passengers.some((passenger) => passenger.seat === seat))
    ) {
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

    const defaultCancelReason =
      callerUid === 'driver'
        ? 'Cancelled by Driver (Passenger not coming)'
        : callerUid === 'admin'
        ? 'Administrative / Counter override'
        : 'Cancelled by user via Web App'

    if (!isPartial) {
      TicketsRepository.updateTicketInTx(t, ticketNo, {
        status: 'CANCELLED',
        cancellationFeePaise: (txTicket.cancellationFeePaise || 0) + refundBreakdown.feePaise,
        refundPaise: (txTicket.refundPaise || 0) + refundBreakdown.netRefundPaise,
        ...(!isWalkInTicket && { cancellationRefundDestination: 'WALLET' as const }),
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
        ...(!isWalkInTicket && { cancellationRefundDestination: 'WALLET' as const }),
        cancellationSource: isOperatorOverride ? 'MANUAL_ADMIN_OVERRIDE' : 'WEBAPP_USER_SELF_SERVICE',
        cancellationReason: reason || defaultCancelReason,
        cancelledPassengers: [...(txTicket.cancelledPassengers ?? []), ...cancelledPassengers],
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

  // Notify real-time seat chart stream
  notifySeatChartUpdate({
    tripId: ticket.tripId,
    date: ticket.travelDate,
    route: ticket.route.routeId,
  })

  const updatedTicket = (await TicketsRepository.getTicket(ticketNo)) || ticket

  if (updatedTicket.uid && !updatedTicket.uid.startsWith('admin_')) {
    void sendCancellationPush({
      uid: updatedTicket.uid,
      ticketNo: updatedTicket.ticketNo,
      refundRupees: Math.round((refundBreakdown.netRefundPaise || 0) / 100),
      isPartial,
    }).catch(() => {})
  }

  return {
    ticket: updatedTicket,
    refund: refundBreakdown,
  }
}
