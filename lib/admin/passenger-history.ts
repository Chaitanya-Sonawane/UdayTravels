import { getAdminDb } from '@/lib/firebase/admin'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { type TicketDoc } from '@/lib/schemas/ticket.schema'
import {
  TicketRetentionService,
  type RetentionConfig,
} from '@/lib/admin/ticket-retention'

export interface HistoryPassengerEntry {
  name: string
  age: number
  gender: string
  seat: string
}

export interface BookedHistoryItem {
  ticketNo: string
  status: 'CONFIRMED' | 'COMPLETED'
  routeId: RouteId
  routeName: string
  travelDate: string
  departureTime: string
  busNumber: string
  pickupStop: string
  dropStop: string
  contactMobile: string
  passengers: HistoryPassengerEntry[]
  seatNos: string[]
  seatCount: number
  farePaidInr: number
  paymentMethod: string
  bookingChannel: 'COUNTER' | 'WALLET' | 'ONLINE'
  bookedAt: string
  bookedAtFormatted: string
  isPartiallyCancelled: boolean
}

export interface CancelledHistoryItem {
  ticketNo: string
  status: string
  routeId: RouteId
  routeName: string
  travelDate: string
  departureTime: string
  busNumber: string
  pickupStop: string
  dropStop: string
  contactMobile: string
  passengers: HistoryPassengerEntry[]
  cancelledSeats: string[]
  seatCount: number
  farePaidInr: number
  cancellationFeeInr: number
  netRefundInr: number
  refundDestination: 'Razorpay Source Refund' | 'User Wallet Balance' | 'Counter Cash Return'
  refundStatus: 'PROCESSED' | 'PENDING' | 'FAILED'
  cancellationOrigin: 'WEBAPP_USER_SELF_SERVICE' | 'MANUAL_ADMIN_OVERRIDE'
  cancellationReason: string
  cancelledAt: string
  cancelledAtFormatted: string
  isPartialCancellation: boolean
}

export interface DailyRouteSummaryRow {
  key: string
  travelDate: string
  routeId: RouteId
  routeName: string
  bookedTickets: number
  bookedSeats: number
  collectedInr: number
  cancelledTickets: number
  cancelledSeats: number
  refundedInr: number
  feeKeptInr: number
  isArchived: boolean
}

export interface PassengerHistoryPayload {
  success: boolean
  query: string
  route: string
  date: string
  retention: RetentionConfig
  dailySummaries: DailyRouteSummaryRow[]
  summary: {
    bookedTicketCount: number
    bookedSeatCount: number
    bookedAmountInr: number
    cancelledTicketCount: number
    cancelledSeatCount: number
    refundedAmountInr: number
    cancellationFeeKeptInr: number
  }
  booked: BookedHistoryItem[]
  cancelled: CancelledHistoryItem[]
}

function formatIST(iso?: string): string {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function resolveRouteInfo(ticket: TicketDoc): { routeId: RouteId; routeName: string } {
  const docRoute = String(ticket.route?.routeId || '')
  const isAhmPun =
    docRoute === 'AHM_PUN' ||
    docRoute === 'ahilyanagar_to_pune' ||
    Boolean(ticket.tripId && ticket.tripId.startsWith('AHM_PUN')) ||
    Boolean(ticket.tripId && ticket.tripId.startsWith('trip_AHM_PUN'))
  const routeId: RouteId = isAhmPun ? 'AHM_PUN' : 'PUN_AHM'
  return {
    routeId,
    routeName: ROUTES[routeId].name,
  }
}

function extractDepartureTime(ticket: TicketDoc): string {
  const match = ticket.tripId?.match(/(?:^|_)(\d{4})(?:_|$)/)?.[1]
  if (match) return `${match.slice(0, 2)}:${match.slice(2, 4)}`
  return ticket.pickup?.pickupTime || ticket.pickup?.time || '06:00'
}

function detectChannel(ticket: TicketDoc): 'COUNTER' | 'WALLET' | 'ONLINE' {
  const method = String(ticket.payment?.method || '').toUpperCase()
  if (
    ticket.uid === 'admin_manual_booking' ||
    method.includes('CASH') ||
    method.includes('COUNTER') ||
    method.includes('COMPLIMENTARY')
  ) {
    return 'COUNTER'
  }
  if (
    method === 'WALLET' ||
    ((ticket.payment?.walletDebitPaise || 0) > 0 && !(ticket.payment?.razorpayPaise > 0))
  ) {
    return 'WALLET'
  }
  return 'ONLINE'
}

function matchesSearchQuery(ticket: TicketDoc, qLower: string): boolean {
  if (!qLower) return true
  if (String(ticket.ticketNo || '').toLowerCase().includes(qLower)) return true
  if (String(ticket.contactMobile || '').toLowerCase().includes(qLower)) return true
  if (String(ticket.email || '').toLowerCase().includes(qLower)) return true

  const activeMatch = (ticket.passengers || []).some((p) =>
    `${p.name} ${p.seat}`.toLowerCase().includes(qLower)
  )
  if (activeMatch) return true

  const cancelledMatch = (ticket.cancelledPassengers || []).some((p) =>
    `${p.name} ${p.seat}`.toLowerCase().includes(qLower)
  )
  return cancelledMatch
}

export async function getAdminPassengerHistory(params: {
  q?: string
  route?: string
  date?: string
  limit?: number
}): Promise<PassengerHistoryPayload> {
  const q = String(params.q || '').trim()
  const qLower = q.toLowerCase()
  const route = params.route && params.route !== 'ALL' ? params.route : 'ALL'
  const date = params.date && params.date !== 'ALL' ? params.date : 'ALL'
  const limit = Math.min(200, Math.max(10, Number(params.limit || 100)))

  const db = getAdminDb()
  const [tickets, refundsSnap, retention, archivedSummaries] = await Promise.all([
    TicketsRepository.listAllTickets({
      date: date !== 'ALL' ? date : undefined,
      routeId: route !== 'ALL' ? route : undefined,
    }),
    db.collection('refunds').get().catch(() => null),
    TicketRetentionService.getConfig(),
    qLower
      ? Promise.resolve([])
      : TicketRetentionService.listArchivedSummaries({ date, route }),
  ])

  const refundsByTicket = new Map<string, any>()
  if (refundsSnap) {
    refundsSnap.forEach((doc) => {
      const data = doc.data()
      if (data?.ticketNo) refundsByTicket.set(data.ticketNo, data)
    })
  }

  const booked: BookedHistoryItem[] = []
  const cancelled: CancelledHistoryItem[] = []

  for (const t of tickets) {
    if (!matchesSearchQuery(t, qLower)) continue

    const { routeId, routeName } = resolveRouteInfo(t)
    const departureTime = extractDepartureTime(t)
    const busNumber = t.busNumber || 'MH 16 DP 4951'
    const pickupStop = t.pickup?.name || '-'
    const dropStop = t.drop?.name || '-'
    const contactMobile = t.contactMobile || ''
    const isCancelledTicket =
      t.status === 'CANCELLED' ||
      t.status === 'REFUND_INITIATED' ||
      Boolean(t.cancelledAt)
    const cancelledPaxRaw = Array.isArray(t.cancelledPassengers) ? t.cancelledPassengers : []
    const isPartiallyCancelled = !isCancelledTicket && cancelledPaxRaw.length > 0

    // 1. Add to Booked History if active/confirmed passengers remain
    if (!isCancelledTicket && (t.passengers || []).length > 0) {
      const paxList: HistoryPassengerEntry[] = t.passengers.map((p) => ({
        name: p.name,
        age: Number(p.age) || 0,
        gender: p.gender,
        seat: p.seat,
      }))
      const fareInr = t.fare?.totalPaise
        ? Math.round(t.fare.totalPaise / 100)
        : paxList.length * 200
      const bookedAt = t.bookedAt || t.createdAt || new Date().toISOString()

      booked.push({
        ticketNo: t.ticketNo,
        status: t.status === 'COMPLETED' ? 'COMPLETED' : 'CONFIRMED',
        routeId,
        routeName,
        travelDate: t.travelDate,
        departureTime,
        busNumber,
        pickupStop,
        dropStop,
        contactMobile,
        passengers: paxList,
        seatNos: paxList.map((p) => p.seat),
        seatCount: paxList.length,
        farePaidInr: fareInr,
        paymentMethod: t.payment?.method || 'CASH',
        bookingChannel: detectChannel(t),
        bookedAt,
        bookedAtFormatted: formatIST(bookedAt),
        isPartiallyCancelled,
      })
    }

    // 2. Add to Cancellation History if full OR partial cancellation exists
    if (isCancelledTicket || cancelledPaxRaw.length > 0) {
      const cRaw = cancelledPaxRaw.length > 0 ? cancelledPaxRaw : t.passengers || []
      const cPaxList: HistoryPassengerEntry[] = cRaw.map((p) => ({
        name: p.name || 'Passenger',
        age: Number(p.age) || 0,
        gender: p.gender || 'male',
        seat: p.seat || 'A1',
      }))

      const refundDoc = refundsByTicket.get(t.ticketNo)
      const origin: 'WEBAPP_USER_SELF_SERVICE' | 'MANUAL_ADMIN_OVERRIDE' =
        t.cancellationSource ||
        (String(t.payment?.method || '').toUpperCase().includes('CASH')
          ? 'MANUAL_ADMIN_OVERRIDE'
          : 'WEBAPP_USER_SELF_SERVICE')

      const feePaise =
        refundDoc?.feePaise ??
        t.cancellationFeePaise ??
        (t.payment?.method === 'WALLET' ? 0 : 5000)
      const netRefundPaise =
        refundDoc?.netRefundPaise ??
        t.refundPaise ??
        Math.max(0, (t.fare?.totalPaise || 20000) - feePaise)

      const cancellationFeeInr = Math.round(feePaise / 100)
      const netRefundInr = Math.round(netRefundPaise / 100)
      const farePaidInr = refundDoc?.totalPaidPaise
        ? Math.round(refundDoc.totalPaidPaise / 100)
        : isPartiallyCancelled
        ? cancellationFeeInr + netRefundInr
        : t.fare?.totalPaise
        ? Math.round(t.fare.totalPaise / 100)
        : cancellationFeeInr + netRefundInr

      const isCounterCash =
        String(t.payment?.method || '').toUpperCase().includes('CASH') ||
        String(t.payment?.method || '').toUpperCase().includes('COUNTER')
      const isWalletCreditOnline =
        !isCounterCash &&
        ((refundDoc?.walletRefundPaise ?? 0) > 0 ||
          t.payment?.method === 'WALLET' ||
          (!refundDoc && (t.refundPaise ?? 0) > 0))
      const refundDestination: CancelledHistoryItem['refundDestination'] = isCounterCash
        ? 'Counter Cash Return'
        : isWalletCreditOnline || (refundDoc?.sourceRefundPaise ?? 0) === 0
        ? 'User Wallet Balance'
        : 'Razorpay Source Refund'

      const refundStatus: CancelledHistoryItem['refundStatus'] =
        refundDoc?.status === 'PROCESSED' ||
        isCounterCash ||
        isWalletCreditOnline ||
        netRefundInr === 0
          ? 'PROCESSED'
          : refundDoc?.status === 'FAILED'
          ? 'FAILED'
          : 'PENDING'

      const cancelledAt = t.cancelledAt || t.updatedAt || t.bookedAt || new Date().toISOString()

      cancelled.push({
        ticketNo: t.ticketNo,
        status: t.status,
        routeId,
        routeName,
        travelDate: t.travelDate,
        departureTime,
        busNumber,
        pickupStop,
        dropStop,
        contactMobile,
        passengers: cPaxList,
        cancelledSeats: cPaxList.map((p) => p.seat),
        seatCount: cPaxList.length || 1,
        farePaidInr,
        cancellationFeeInr,
        netRefundInr,
        refundDestination,
        refundStatus,
        cancellationOrigin: origin,
        cancellationReason:
          t.cancellationReason ||
          (origin === 'MANUAL_ADMIN_OVERRIDE'
            ? 'Counter / Admin override'
            : 'Customer self-service cancellation'),
        cancelledAt,
        cancelledAtFormatted: formatIST(cancelledAt),
        isPartialCancellation: isPartiallyCancelled,
      })
    }
  }

  booked.sort((a, b) => new Date(b.bookedAt).getTime() - new Date(a.bookedAt).getTime())
  cancelled.sort(
    (a, b) => new Date(b.cancelledAt).getTime() - new Date(a.cancelledAt).getTime()
  )

  const trimmedBooked = booked.slice(0, limit)
  const trimmedCancelled = cancelled.slice(0, limit)

  // Build daily route rollup across live tickets + archived daily summaries
  const summaryMap = new Map<string, DailyRouteSummaryRow>()
  const ensureRow = (
    travelDate: string,
    rId: RouteId,
    routeName: string,
    isArchived: boolean
  ): DailyRouteSummaryRow => {
    const key = `${travelDate}_${rId}`
    const existing = summaryMap.get(key)
    if (existing) return existing
    const row: DailyRouteSummaryRow = {
      key,
      travelDate,
      routeId: rId,
      routeName,
      bookedTickets: 0,
      bookedSeats: 0,
      collectedInr: 0,
      cancelledTickets: 0,
      cancelledSeats: 0,
      refundedInr: 0,
      feeKeptInr: 0,
      isArchived,
    }
    summaryMap.set(key, row)
    return row
  }

  for (const arc of archivedSummaries) {
    const row = ensureRow(arc.travelDate, arc.routeId, arc.routeName, true)
    row.bookedTickets += arc.bookedTickets
    row.bookedSeats += arc.bookedSeats
    row.collectedInr += arc.collectedInr
    row.cancelledTickets += arc.cancelledTickets
    row.cancelledSeats += arc.cancelledSeats
    row.refundedInr += arc.refundedInr
    row.feeKeptInr += arc.feeKeptInr
  }

  for (const b of booked) {
    const row = ensureRow(b.travelDate, b.routeId, b.routeName, false)
    row.bookedTickets += 1
    row.bookedSeats += b.seatCount
    row.collectedInr += b.farePaidInr
    row.isArchived = false
  }

  for (const c of cancelled) {
    const row = ensureRow(c.travelDate, c.routeId, c.routeName, false)
    row.cancelledTickets += 1
    row.cancelledSeats += c.seatCount
    row.refundedInr += c.netRefundInr
    row.feeKeptInr += c.cancellationFeeInr
    row.isArchived = false
  }

  const dailySummaries = Array.from(summaryMap.values()).sort((a, b) =>
    b.travelDate.localeCompare(a.travelDate) || a.routeId.localeCompare(b.routeId)
  )

  const archiveBookedTickets = archivedSummaries.reduce((s, a) => s + a.bookedTickets, 0)
  const archiveBookedSeats = archivedSummaries.reduce((s, a) => s + a.bookedSeats, 0)
  const archiveCollectedInr = archivedSummaries.reduce((s, a) => s + a.collectedInr, 0)
  const archiveCancelledTickets = archivedSummaries.reduce((s, a) => s + a.cancelledTickets, 0)
  const archiveCancelledSeats = archivedSummaries.reduce((s, a) => s + a.cancelledSeats, 0)
  const archiveRefundedInr = archivedSummaries.reduce((s, a) => s + a.refundedInr, 0)
  const archiveFeeKeptInr = archivedSummaries.reduce((s, a) => s + a.feeKeptInr, 0)

  return {
    success: true,
    query: q,
    route,
    date,
    retention,
    dailySummaries,
    summary: {
      bookedTicketCount: booked.length + archiveBookedTickets,
      bookedSeatCount: booked.reduce((s, b) => s + b.seatCount, 0) + archiveBookedSeats,
      bookedAmountInr: booked.reduce((s, b) => s + b.farePaidInr, 0) + archiveCollectedInr,
      cancelledTicketCount: cancelled.length + archiveCancelledTickets,
      cancelledSeatCount: cancelled.reduce((s, c) => s + c.seatCount, 0) + archiveCancelledSeats,
      refundedAmountInr: cancelled.reduce((s, c) => s + c.netRefundInr, 0) + archiveRefundedInr,
      cancellationFeeKeptInr:
        cancelled.reduce((s, c) => s + c.cancellationFeeInr, 0) + archiveFeeKeptInr,
    },
    booked: trimmedBooked,
    cancelled: trimmedCancelled,
  }
}
