export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { cancelBooking } from '@/lib/payments/cancel'
import { RouteId, ROUTES } from '@/lib/config/routes'
import { AppError } from '@/lib/errors/app-error'

export interface CancellationPassengerDetail {
  name: string
  age: number
  gender: string
  seat: string
}

export interface CancellationAuditRecord {
  ticketNo: string
  bookingId: string
  passengerName: string
  passengerMobile: string
  passengersDetail: CancellationPassengerDetail[]
  seatCount: number
  seatNos: string[]
  routeId: RouteId
  routeName: string
  busNumber: string
  busName: string
  pickupStop: string
  dropStop: string
  travelDate: string
  departureTime: string
  seatNo: string
  cancellationOrigin: 'WEBAPP_USER_SELF_SERVICE' | 'MANUAL_ADMIN_OVERRIDE'
  originLabel: string
  cancellationReason: string
  farePaid: number
  cancellationFee: number
  netRefundAmount: number
  walletRefundAmount: number
  sourceRefundAmount: number
  counterCashAmount: number
  refundDestination: 'Razorpay Source Refund' | 'User Wallet Balance' | 'Counter Cash Return'
  refundStatus: 'PROCESSED' | 'PENDING' | 'FAILED'
  paymentMethod: string
  razorpayPaymentId?: string
  razorpayRefundId?: string
  bookedAt?: string
  bookedAtFormatted?: string
  cancelledAt: string
  cancelledAtFormatted: string
  relativeTime: string
  isPartialCancellation: boolean
  inventoryReleased: boolean
}

function formatIST(isoString: string): string {
  try {
    const d = new Date(isoString)
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d)
  } catch {
    return isoString
  }
}

function getRelativeTime(isoString: string): string {
  try {
    const ms = Date.now() - new Date(isoString).getTime()
    if (ms < 0) return 'Just now'
    const secs = Math.floor(ms / 1000)
    if (secs < 60) return `${secs}s ago`
    const mins = Math.floor(secs / 60)
    if (mins < 60) return `${mins}m ago`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h ago`
    const days = Math.floor(hours / 24)
    return `${days}d ago`
  } catch {
    return ''
  }
}

// 1. GET: List all cancellations categorized by WebApp vs Manual
export const GET = withApiGateway(
  {
    name: 'admin.cancellations.list',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_cancellations_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
  const originFilter = searchParams.get('origin') || 'ALL' // 'ALL' | 'WEBAPP' | 'MANUAL'
  const dateFilter = searchParams.get('date') // YYYY-MM-DD or 'ALL'
  const routeFilter = searchParams.get('route') || 'ALL'
  const searchQ = (searchParams.get('q') || '').trim().toLowerCase()

  try {
    const db = getAdminDb()
    const tickets = await TicketsRepository.listAllTickets({
      date: dateFilter && dateFilter !== 'ALL' ? dateFilter : undefined,
      routeId: routeFilter !== 'ALL' ? routeFilter : undefined,
    })

    // Also fetch refunds collection to cross-reference gateway refund IDs
    const refundsSnap = await db.collection('refunds').get().catch(() => null)
    const refundsByTicket = new Map<string, any>()
    if (refundsSnap) {
      refundsSnap.forEach((doc) => {
        const data = doc.data()
        if (data.ticketNo) refundsByTicket.set(data.ticketNo, data)
      })
    }

    const cancelledList: CancellationAuditRecord[] = []

    for (const t of tickets) {
      // Must be cancelled or have cancellation history
      const hasCancellation =
        t.status === 'CANCELLED' ||
        t.status === 'REFUND_INITIATED' ||
        Boolean(t.cancelledAt) ||
        (Array.isArray((t as any).cancelledPassengers) && (t as any).cancelledPassengers.length > 0)

      if (!hasCancellation) continue

      const isAhmPun =
        t.route?.routeId === 'AHM_PUN' ||
        t.route?.routeId === 'ahilyanagar_to_pune' ||
        (t.tripId && t.tripId.startsWith('AHM_PUN'))

      const routeId: RouteId = isAhmPun ? 'AHM_PUN' : 'PUN_AHM'
      const routeName = ROUTES[routeId]?.name || (isAhmPun ? 'Ahilyanagar → Pune' : 'Pune → Ahilyanagar')

      // Origin determination
      let origin: 'WEBAPP_USER_SELF_SERVICE' | 'MANUAL_ADMIN_OVERRIDE' = 'WEBAPP_USER_SELF_SERVICE'
      if (t.cancellationSource) {
        origin = t.cancellationSource
      } else if (
        (t as any).issuedBy === 'ADMIN' ||
        (t as any).issuedBy === 'ADMIN_ROUTE_PASSENGERS_PORTAL' ||
        t.payment?.method?.includes('CASH')
      ) {
        origin = 'MANUAL_ADMIN_OVERRIDE'
      }

      // Filter by origin
      if (originFilter === 'WEBAPP' && origin !== 'WEBAPP_USER_SELF_SERVICE') continue
      if (originFilter === 'MANUAL' && origin !== 'MANUAL_ADMIN_OVERRIDE') continue

      const originLabel =
        origin === 'WEBAPP_USER_SELF_SERVICE'
          ? 'Web App User Self-Service'
          : 'Manual Counter / Admin Override'

      const defaultReason =
        origin === 'WEBAPP_USER_SELF_SERVICE'
          ? 'Customer online self-service cancellation'
          : 'Desk counter administrative override'

      const cancellationReason = t.cancellationReason || defaultReason

      const cancelledPaxRaw: any[] =
        Array.isArray((t as any).cancelledPassengers) && (t as any).cancelledPassengers.length > 0
          ? (t as any).cancelledPassengers
          : t.passengers || []

      const isPartialCancellation =
        t.status !== 'CANCELLED' &&
        Array.isArray((t as any).cancelledPassengers) &&
        (t as any).cancelledPassengers.length > 0 &&
        (t.passengers || []).length > 0

      const passengersDetail: CancellationPassengerDetail[] = cancelledPaxRaw.map((p: any) => ({
        name: p.name || 'Passenger',
        age: Number(p.age) || 0,
        gender: p.gender || 'male',
        seat: p.seat || 'A1',
      }))

      // Passenger info
      const firstPassenger = passengersDetail[0]
      const passengerName =
        passengersDetail.length > 1
          ? `${firstPassenger?.name || 'Passenger'} +${passengersDetail.length - 1}`
          : firstPassenger?.name || 'Passenger'
      const mobile = t.contactMobile || ''

      const seatNos = passengersDetail.map((p) => p.seat).filter(Boolean)
      const cancelledSeats = seatNos.join(', ') || 'A1'
      const seatCount = seatNos.length || 1

      const refundDoc = refundsByTicket.get(t.ticketNo)

      // Financials (prefer authoritative refundDoc when present)
      const defaultFeeIfMissing =
        t.payment?.method === 'WALLET' || refundDoc?.walletRefundPaise === t.fare?.totalPaise
          ? 0
          : 5000
      const feePaise = refundDoc?.feePaise ?? t.cancellationFeePaise ?? defaultFeeIfMissing
      const refundPaise =
        refundDoc?.netRefundPaise ??
        t.refundPaise ??
        Math.max(0, (t.fare?.totalPaise || 20000) - feePaise)

      const fee = Math.round(feePaise) / 100
      const netRefund = Math.round(refundPaise) / 100
      const totalTicketFare = t.fare?.totalPaise ? t.fare.totalPaise / 100 : 0
      const farePaid =
        (refundDoc?.totalPaidPaise ? refundDoc.totalPaidPaise / 100 : 0) ||
        (isPartialCancellation ? fee + netRefund : totalTicketFare) ||
        fee + netRefund ||
        200

      // Refund Destination & Exact Channel Split
      const isCounterCash =
        t.payment?.method?.toUpperCase().includes('CASH') ||
        t.payment?.method?.toUpperCase().includes('COUNTER') ||
        origin === 'MANUAL_ADMIN_OVERRIDE'

      let walletRefundPaise = refundDoc?.walletRefundPaise ?? 0
      let sourceRefundPaise = refundDoc?.sourceRefundPaise ?? 0
      let counterCashPaise = 0

      if (!refundDoc) {
        if (t.cancellationRefundDestination === 'WALLET') {
          walletRefundPaise = refundPaise
        } else if (isCounterCash && t.payment?.walletDebitPaise === 0) {
          counterCashPaise = refundPaise
        } else if (t.payment?.razorpayPaise > 0 && t.payment?.walletDebitPaise === 0) {
          walletRefundPaise = refundPaise
        } else if (t.payment?.walletDebitPaise > 0) {
          walletRefundPaise = refundPaise
        } else {
          walletRefundPaise = refundPaise
        }
      }

      let refundDestination: CancellationAuditRecord['refundDestination'] = 'User Wallet Balance'
      if (counterCashPaise > 0 && walletRefundPaise === 0 && sourceRefundPaise === 0) {
        refundDestination = 'Counter Cash Return'
      } else if (sourceRefundPaise > 0 && sourceRefundPaise >= walletRefundPaise) {
        refundDestination = 'Razorpay Source Refund'
      } else if (
        !refundDoc &&
        !isCounterCash &&
        (t.payment?.razorpayPaymentId || (t.payment?.razorpayPaise || 0) > 0) &&
        walletRefundPaise === 0
      ) {
        refundDestination = 'Razorpay Source Refund'
      }

      const rawRefundStatus = String(refundDoc?.status || '').toUpperCase()
      const refundStatus: CancellationAuditRecord['refundStatus'] =
        rawRefundStatus === 'PENDING'
          ? 'PENDING'
          : rawRefundStatus === 'FAILED'
          ? 'FAILED'
          : 'PROCESSED'
      const rzpRefundId = refundDoc?.razorpayRefundId || undefined

      const cancelledAtIso = t.cancelledAt || t.updatedAt || t.bookedAt || new Date().toISOString()
      const cancelledAtFormatted = formatIST(cancelledAtIso)
      const relativeTime = getRelativeTime(cancelledAtIso)
      const bookedAtIso = t.bookedAt || t.createdAt
      const bookedAtFormatted = bookedAtIso ? formatIST(bookedAtIso) : undefined

      const timeMatch = t.tripId?.match(/(?:^|_)(\d{4})(?:_|$)/)?.[1]
      const departureTime =
        t.pickup?.pickupTime ||
        (timeMatch ? `${timeMatch.slice(0, 2)}:${timeMatch.slice(2, 4)}` : '06:00')

      const busNumber = t.busNumber || 'MH 16 DP 4951'
      const busName =
        t.busName && !t.busName.includes('Uday Express') ? t.busName : 'Uday Bus'
      const pickupStop = t.pickup?.name || (isAhmPun ? 'Office' : 'Wakadewadi')
      const dropStop = t.drop?.name || (isAhmPun ? 'Wakadewadi' : 'Delhigate')

      // Search filter
      if (searchQ) {
        const matchesName =
          passengerName.toLowerCase().includes(searchQ) ||
          passengersDetail.some((p) => p.name.toLowerCase().includes(searchQ))
        const matchesMobile = mobile.includes(searchQ)
        const matchesTicket = t.ticketNo.toLowerCase().includes(searchQ)
        const matchesSeat = cancelledSeats.toLowerCase().includes(searchQ)
        const matchesReason = cancellationReason.toLowerCase().includes(searchQ)
        const matchesStop =
          pickupStop.toLowerCase().includes(searchQ) ||
          dropStop.toLowerCase().includes(searchQ)
        if (
          !matchesName &&
          !matchesMobile &&
          !matchesTicket &&
          !matchesSeat &&
          !matchesReason &&
          !matchesStop
        ) {
          continue
        }
      }

      cancelledList.push({
        ticketNo: t.ticketNo,
        bookingId: t.grp,
        passengerName,
        passengerMobile: mobile,
        passengersDetail,
        seatCount,
        seatNos,
        routeId,
        routeName,
        busNumber,
        busName,
        pickupStop,
        dropStop,
        travelDate: t.travelDate,
        departureTime,
        seatNo: cancelledSeats,
        cancellationOrigin: origin,
        originLabel,
        cancellationReason,
        farePaid,
        cancellationFee: fee,
        netRefundAmount: netRefund,
        walletRefundAmount: Math.round(walletRefundPaise) / 100,
        sourceRefundAmount: Math.round(sourceRefundPaise) / 100,
        counterCashAmount: Math.round(counterCashPaise) / 100,
        refundDestination,
        refundStatus,
        paymentMethod: t.payment?.method || 'WALLET',
        razorpayPaymentId: t.payment?.razorpayPaymentId,
        razorpayRefundId: rzpRefundId,
        bookedAt: bookedAtIso,
        bookedAtFormatted,
        cancelledAt: cancelledAtIso,
        cancelledAtFormatted,
        relativeTime,
        isPartialCancellation,
        inventoryReleased: true,
      })
    }

    // Sort latest cancellation first
    cancelledList.sort(
      (a, b) => new Date(b.cancelledAt).getTime() - new Date(a.cancelledAt).getTime()
    )

    // Aggregate statistics & per-route breakdown
    let totalRefunded = 0
    let totalFeeCollected = 0
    let webAppCount = 0
    let manualCount = 0
    let totalSeatsCancelled = 0
    let walletRefundTotal = 0
    let razorpayRefundTotal = 0
    let counterCashTotal = 0
    let pendingRefundCount = 0
    let pendingRefundAmount = 0

    const routeBreakdown = {
      AHM_PUN: { count: 0, seatsCount: 0, refundedInr: 0, feeInr: 0 },
      PUN_AHM: { count: 0, seatsCount: 0, refundedInr: 0, feeInr: 0 },
    }

    for (const c of cancelledList) {
      totalRefunded += c.netRefundAmount
      totalFeeCollected += c.cancellationFee
      totalSeatsCancelled += c.seatCount
      walletRefundTotal += c.walletRefundAmount
      razorpayRefundTotal += c.sourceRefundAmount
      counterCashTotal += c.counterCashAmount
      if (c.refundStatus === 'PENDING') {
        pendingRefundCount += 1
        pendingRefundAmount += c.netRefundAmount
      }
      if (c.cancellationOrigin === 'WEBAPP_USER_SELF_SERVICE') {
        webAppCount += 1
      } else {
        manualCount += 1
      }
      const rb = routeBreakdown[c.routeId]
      if (rb) {
        rb.count += 1
        rb.seatsCount += c.seatCount
        rb.refundedInr += c.netRefundAmount
        rb.feeInr += c.cancellationFee
      }
    }

    return NextResponse.json({
      success: true,
      totalCancelledCount: cancelledList.length,
      totalSeatsCancelled,
      webAppCount,
      manualCount,
      totalRefunded,
      totalFeeCollected,
      walletRefundTotal,
      razorpayRefundTotal,
      counterCashTotal,
      pendingRefundCount,
      pendingRefundAmount,
      routeBreakdown,
      cancellations: cancelledList,
    })
  } catch (err: any) {
    console.error('[Admin Cancellations API] Error:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to list cancellations' } },
      { status: 500 }
    )
  }
})

// 2. POST: Execute a Manual Administrative Cancellation with seat release
const ManualCancelSchema = z.object({
  ticketNo: z.string().min(1, 'Ticket number is required'),
  reason: z.string().min(1, 'Cancellation reason is required'),
  waiveFee: z.boolean().default(false),
})

export const POST = withApiGateway(
  {
    name: 'admin.cancellations.override',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_cancellations_mut', max: 20, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_MANUAL_CANCELLATION',
  },
  async ({ req }) => {
    let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Malformed JSON payload' } },
      { status: 400 }
    )
  }

  const parseResult = ManualCancelSchema.safeParse(body)
  if (!parseResult.success) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: parseResult.error.issues.map((i) => i.message).join(', ') } },
      { status: 400 }
    )
  }

  const { ticketNo, reason, waiveFee } = parseResult.data

  try {
    const result = await cancelBooking({
      ticketNo,
      callerUid: 'admin',
      isAnonymous: false,
      reason: waiveFee ? `${reason} (Cancellation Fee Waived: Full 100% Refund)` : reason,
    })

    return NextResponse.json({
      success: true,
      ticketNo: result.ticket.ticketNo,
      status: result.ticket.status,
      cancellationOrigin: 'MANUAL_ADMIN_OVERRIDE',
      refund: result.refund,
      message: `Ticket ${ticketNo} successfully cancelled via Manual Admin Override. Seats immediately released back to bus inventory.`,
    })
  } catch (err: unknown) {
    if (!(err instanceof AppError) || err.statusCode >= 500) {
      console.error('[Admin Manual Cancel API] Error:', err)
    }
    return AppError.fromUnknown(err).toResponse()
  }
})
