'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  IndianRupee,
  Loader2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Share2,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { todayIST } from '@/lib/time/ist'
import { shareTicketPdfToWhatsApp } from '@/lib/client/whatsapp-share'
import {
  EditTicketDetailsModal,
  type EditableTicketPayload,
} from '@/components/admin/EditTicketDetailsModal'
import { type OverviewRouteSummary } from '@/app/api/admin/overview/route'
import {
  type RoutePassengerRecord,
  type RouteTripBreakdown,
  type StopCountBreakdown,
} from '@/app/api/admin/route-passengers/route'
import { type CancellationAuditRecord } from '@/app/api/admin/cancellations/route'
import { AdminCancelModal } from '@/components/admin/AdminCancelModal'
import { PaymentsReconciliationPanel } from '@/components/admin/PaymentsReconciliationPanel'

type RouteFilter = 'ALL' | RouteId
type PassengerStatusFilter =
  | 'ALL'
  | 'COMING'
  | 'NOT_COMING'
  | 'COUNTER_CASH'
  | 'DIGITAL_UPI'
  | 'WALLET'
  | 'BOARDED'
  | 'PENDING'

interface TaggedPassenger extends RoutePassengerRecord {
  routeId: RouteId
  routeName: string
}

interface TaggedTrip extends RouteTripBreakdown {
  routeId: RouteId
  routeName: string
  heldOrBlockedSeats?: number
}

interface TaggedStop extends StopCountBreakdown {
  routeId: RouteId
}

interface OverviewPayload {
  success: boolean
  date: string
  routes: Record<RouteId, OverviewRouteSummary>
  totals: {
    totalBuses: number
    totalCapacity: number
    totalBooked: number
    totalAvailable: number
    totalConfirmedPassengers: number
    totalBoarded: number
    totalPending: number
    totalRevenueInr: number
    totalCancelledOnDate: number
    pendingRefundsCount: number
  }
}

interface CancellationsPayload {
  success: boolean
  totalCancelledCount: number
  totalSeatsCancelled: number
  totalRefunded: number
  totalFeeCollected: number
  pendingRefundCount: number
  pendingRefundAmount: number
  cancellations: CancellationAuditRecord[]
}

function shiftDateYmd(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return utc.toISOString().slice(0, 10)
}

function formatReadableDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number)
    if (!y || !m || !d) return dateStr
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(Date.UTC(y, m - 1, d, 6, 0, 0)))
  } catch {
    return dateStr
  }
}

function classifyMoneyBucket(pax: RoutePassengerRecord): 'COUNTER_CASH' | 'DIGITAL_UPI' | 'WALLET' {
  const method = String(pax.paymentMethod || '').toUpperCase()
  if (method.includes('WALLET') || pax.bookingChannel === 'WALLET') return 'WALLET'
  if (
    method.includes('UPI') ||
    method.includes('RAZORPAY') ||
    method.includes('ONLINE') ||
    method.includes('CARD') ||
    method.includes('NETBANKING') ||
    pax.bookingChannel === 'ONLINE'
  ) {
    return 'DIGITAL_UPI'
  }
  return 'COUNTER_CASH'
}

function escapeCsvField(val: unknown): string {
  const s = String(val ?? '')
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function RouteDailyExplorerSection({
  onPendingRefundsCount,
}: {
  onPendingRefundsCount?: (count: number) => void
}) {
  const [selectedDate, setSelectedDate] = useState<string>(() => todayIST())
  const [routeFilter, setRouteFilter] = useState<RouteFilter>('ALL')
  const [subView, setSubView] = useState<'explorer' | 'payments'>('explorer')
  const [selectedTripId, setSelectedTripId] = useState<string>('ALL')
  const [selectedStopName, setSelectedStopName] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<PassengerStatusFilter>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [showAlerts, setShowAlerts] = useState<boolean>(false)
  const [showDateCancels, setShowDateCancels] = useState<boolean>(false)

  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [overview, setOverview] = useState<OverviewPayload | null>(null)
  const [passengers, setPassengers] = useState<TaggedPassenger[]>([])
  const [trips, setTrips] = useState<TaggedTrip[]>([])
  const [stops, setStops] = useState<TaggedStop[]>([])
  const [cancellationsData, setCancellationsData] = useState<CancellationsPayload | null>(null)

  const [boardingBusyKey, setBoardingBusyKey] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<TaggedPassenger | null>(null)
  const [editTarget, setEditTarget] = useState<EditableTicketPayload | null>(null)
  const [driverLinkBusyTrip, setDriverLinkBusyTrip] = useState<string | null>(null)
  const [driverLinkToast, setDriverLinkToast] = useState<{
    tripId: string
    url: string
    previewUrl: string
    busNumber: string
    departureTime: string
    routeName: string
    copied: boolean
  } | null>(null)
  const [actionMessage, setActionMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  const fetchAllData = useCallback(
    async (dateStr: string, rFilter: RouteFilter, silent = false) => {
      if (!silent) {
        setLoading(true)
        setError(null)
      }
      try {
        const routesToFetch: RouteId[] =
          rFilter === 'ALL' ? ['AHM_PUN', 'PUN_AHM'] : [rFilter]

        const [ovRes, cancelRes, ...paxResponses] = await Promise.all([
          fetch(`/api/admin/overview?date=${encodeURIComponent(dateStr)}`, {
            cache: 'no-store',
          }),
          fetch(
            `/api/admin/cancellations?date=${encodeURIComponent(dateStr)}&route=${encodeURIComponent(
              rFilter
            )}`,
            { cache: 'no-store' }
          ),
          ...routesToFetch.map((rid) =>
            fetch(
              `/api/admin/route-passengers?route=${encodeURIComponent(rid)}&date=${encodeURIComponent(
                dateStr
              )}`,
              { cache: 'no-store' }
            )
          ),
        ])

        const ovJson = ovRes.ok ? ((await ovRes.json()) as OverviewPayload) : null
        const cancelJson = cancelRes.ok
          ? ((await cancelRes.json()) as CancellationsPayload)
          : null

        const combinedPax: TaggedPassenger[] = []
        const tripMap = new Map<string, TaggedTrip>()
        const combinedStops: TaggedStop[] = []

        for (let i = 0; i < routesToFetch.length; i += 1) {
          const rid = routesToFetch[i]!
          const res = paxResponses[i]
          if (!res || !res.ok) continue
          const json = await res.json()
          const rName = ROUTES[rid].name

          const list: RoutePassengerRecord[] = Array.isArray(json.passengers)
            ? json.passengers
            : []
          list.forEach((p) =>
            combinedPax.push({
              ...p,
              routeId: rid,
              routeName: rName,
            })
          )

          const tb: RouteTripBreakdown[] = Array.isArray(json.tripBreakdown)
            ? json.tripBreakdown
            : []
          tb.forEach((t) => {
            tripMap.set(`${rid}_${t.tripId}`, {
              ...t,
              routeId: rid,
              routeName: rName,
            })
          })

          const sb: StopCountBreakdown[] = Array.isArray(json.stopBreakdown)
            ? json.stopBreakdown
            : []
          sb.forEach((s) => combinedStops.push({ ...s, routeId: rid }))
        }

        // Overlay authoritative Overview per-trip occupancy (live RTDB/seat_public locks & available seats)
        if (ovJson?.routes) {
          for (const rid of routesToFetch) {
            const ovRoute = ovJson.routes[rid]
            if (!ovRoute) continue
            for (const ovTrip of ovRoute.perTrip || []) {
              const key = `${rid}_${ovTrip.tripId}`
              const existing = tripMap.get(key)
              if (existing) {
                const maxBooked = Math.max(existing.bookedSeats, ovTrip.bookedSeats)
                tripMap.set(key, {
                  ...existing,
                  totalSeats: ovTrip.totalSeats || existing.totalSeats,
                  bookedSeats: maxBooked,
                  availableSeats: Math.max(0, (ovTrip.totalSeats || existing.totalSeats) - maxBooked),
                  boardedCount: Math.max(existing.boardedCount, ovTrip.boardedCount),
                  pendingCount: Math.max(
                    0,
                    existing.bookedSeats - Math.max(existing.boardedCount, ovTrip.boardedCount)
                  ),
                  revenueInr: Math.max(existing.revenueInr, ovTrip.revenueInr),
                  heldOrBlockedSeats: Math.max(0, ovTrip.bookedSeats - existing.bookedSeats),
                })
              } else {
                tripMap.set(key, {
                  routeId: rid,
                  routeName: ROUTES[rid].name,
                  tripId: ovTrip.tripId,
                  busNumber: ovTrip.busNumber,
                  departureTime: ovTrip.departureTime,
                  arrivalTime: ovTrip.arrivalTime,
                  totalSeats: ovTrip.totalSeats,
                  bookedSeats: ovTrip.bookedSeats,
                  availableSeats: ovTrip.availableSeats,
                  boardedCount: ovTrip.boardedCount,
                  pendingCount: ovTrip.pendingCount,
                  maleCount: 0,
                  femaleCount: 0,
                  revenueInr: ovTrip.revenueInr,
                })
              }
            }
          }
          onPendingRefundsCount?.(ovJson.totals?.pendingRefundsCount || 0)
        }

        const mergedTrips = Array.from(tripMap.values()).sort((a, b) =>
          a.departureTime.localeCompare(b.departureTime)
        )

        setOverview(ovJson)
        setCancellationsData(cancelJson)
        setPassengers(combinedPax)
        setTrips(mergedTrips)
        setStops(combinedStops)
      } catch (err: any) {
        setError(err?.message || 'Failed to load route telemetry')
      } finally {
        setLoading(false)
      }
    },
    [onPendingRefundsCount]
  )

  useEffect(() => {
    setSelectedTripId('ALL')
    setSelectedStopName('ALL')
    fetchAllData(selectedDate, routeFilter)
  }, [selectedDate, routeFilter, fetchAllData])

  // Real-time live sync every 5s so Admin & Driver immediately see Coming / Not Coming / Boarded updates
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchAllData(selectedDate, routeFilter, true)
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [selectedDate, routeFilter, fetchAllData])

  // Metrics scoped to current routeFilter (and optionally selectedTripId)
  const scopedPassengers = useMemo(() => {
    return passengers.filter((p) => {
      if (selectedTripId !== 'ALL' && p.tripId !== selectedTripId) return false
      return true
    })
  }, [passengers, selectedTripId])

  const metrics = useMemo(() => {
    const activeTrips =
      selectedTripId === 'ALL' ? trips : trips.filter((t) => t.tripId === selectedTripId)

    const scopedComing = scopedPassengers.filter((p) => p.status !== 'NOT_COMING')
    const notComingCount = scopedPassengers.filter((p) => p.status === 'NOT_COMING').length

    const totalCapacity = activeTrips.reduce((s, t) => s + t.totalSeats, 0)
    const bookedSeatsFromTrips = activeTrips.reduce((s, t) => s + t.bookedSeats, 0)
    const bookedSeats = Math.max(bookedSeatsFromTrips, scopedComing.length)
    const availableSeats = Math.max(0, totalCapacity - bookedSeats)
    const loadPct = totalCapacity > 0 ? Math.min(100, Math.round((bookedSeats / totalCapacity) * 100)) : 0

    let cashInr = 0
    let cashSeats = 0
    let digitalInr = 0
    let digitalSeats = 0
    let walletInr = 0
    let walletSeats = 0
    let boardedCount = 0
    let maleCount = 0
    let femaleCount = 0
    const ticketSet = new Set<string>()
    const multiSeatTicketSet = new Set<string>()

    for (const p of scopedComing) {
      ticketSet.add(p.ticketNo)
      if ((p.ticketTotalSeats || 1) > 1) multiSeatTicketSet.add(p.ticketNo)
      if (p.boarded) boardedCount += 1
      if (p.gender === 'female') femaleCount += 1
      else maleCount += 1

      const bucket = classifyMoneyBucket(p)
      if (bucket === 'COUNTER_CASH') {
        cashInr += p.fare
        cashSeats += 1
      } else if (bucket === 'WALLET') {
        walletInr += p.fare
        walletSeats += 1
      } else {
        digitalInr += p.fare
        digitalSeats += 1
      }
    }

    const paxRevenue = cashInr + digitalInr + walletInr
    const tripRevenue = activeTrips.reduce((s, t) => s + (t.revenueInr || 0), 0)
    const grossRevenue = Math.max(paxRevenue, tripRevenue)

    const ovRefunds =
      selectedTripId === 'ALL'
        ? routeFilter === 'ALL'
          ? (overview?.routes?.AHM_PUN?.refundsInr || 0) +
            (overview?.routes?.PUN_AHM?.refundsInr || 0)
          : overview?.routes?.[routeFilter]?.refundsInr || 0
        : 0
    const refundsInr = Math.max(ovRefunds, cancellationsData?.totalRefunded || 0)
    const feesRetainedInr = cancellationsData?.totalFeeCollected || 0
    const netRevenueInr = Math.max(0, grossRevenue - refundsInr)
    const avgFare =
      scopedComing.length > 0 ? Math.round(paxRevenue / scopedComing.length) : 0
    const pendingBoarding = Math.max(0, scopedComing.length - boardedCount)

    return {
      busCount: activeTrips.length,
      totalCapacity,
      bookedSeats,
      availableSeats,
      loadPct,
      grossRevenue,
      refundsInr,
      feesRetainedInr,
      netRevenueInr,
      cashInr,
      cashSeats,
      digitalInr,
      digitalSeats,
      walletInr,
      walletSeats,
      confirmedCount: scopedComing.length,
      notComingCount,
      boardedCount,
      pendingBoarding,
      maleCount,
      femaleCount,
      uniqueTickets: ticketSet.size,
      groupTickets: multiSeatTicketSet.size,
      avgFare,
    }
  }, [trips, selectedTripId, scopedPassengers, routeFilter, overview, cancellationsData])

  // Drop stop headcount (computed from active coming passengers)
  const dropBreakdown = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of scopedPassengers) {
      if (p.status === 'NOT_COMING') continue
      counts.set(p.dropStop, (counts.get(p.dropStop) || 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([stopName, count]) => ({ stopName, count }))
      .sort((a, b) => b.count - a.count)
  }, [scopedPassengers])

  // Operational insights & alerts evaluated automatically for admin
  const operationalAlerts = useMemo(() => {
    const alerts: Array<{ tone: 'amber' | 'rose' | 'emerald' | 'blue'; text: string }> = []
    trips.forEach((t) => {
      const pct = t.totalSeats > 0 ? Math.round((t.bookedSeats / t.totalSeats) * 100) : 0
      if (t.bookedSeats === 0) {
        alerts.push({
          tone: 'amber',
          text: `${t.routeName} · ${t.departureTime} (${t.busNumber}) has 0 bookings yet (${t.totalSeats} seats open).`,
        })
      } else if (pct < 25) {
        alerts.push({
          tone: 'amber',
          text: `Low fill on ${t.routeName} ${t.departureTime}: ${t.bookedSeats}/${t.totalSeats} (${pct}%).`,
        })
      } else if (pct >= 85) {
        alerts.push({
          tone: 'emerald',
          text: `High demand on ${t.routeName} ${t.departureTime}: ${pct}% full (${t.availableSeats} seats left).`,
        })
      }
    })
    if ((cancellationsData?.pendingRefundCount || 0) > 0) {
      alerts.push({
        tone: 'rose',
        text: `${cancellationsData!.pendingRefundCount} pending refund(s) (₹${cancellationsData!.pendingRefundAmount.toLocaleString('en-IN')}) awaiting settlement.`,
      })
    }
    if (metrics.pendingBoarding > 0 && selectedDate === todayIST()) {
      alerts.push({
        tone: 'blue',
        text: `${metrics.pendingBoarding} confirmed passenger(s) yet to mark boarded today.`,
      })
    }
    return alerts.slice(0, 6)
  }, [trips, cancellationsData, metrics.pendingBoarding, selectedDate])

  // Filtered passenger rows for display
  const filteredPassengers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return scopedPassengers.filter((p) => {
      if (selectedStopName !== 'ALL' && p.pickupStop !== selectedStopName) return false

      const isComing = p.status !== 'NOT_COMING'
      const bucket = classifyMoneyBucket(p)
      if (statusFilter === 'COMING' && !isComing) return false
      if (statusFilter === 'NOT_COMING' && isComing) return false
      if (statusFilter === 'COUNTER_CASH' && (!isComing || bucket !== 'COUNTER_CASH')) return false
      if (statusFilter === 'DIGITAL_UPI' && (!isComing || bucket !== 'DIGITAL_UPI')) return false
      if (statusFilter === 'WALLET' && (!isComing || bucket !== 'WALLET')) return false
      if (statusFilter === 'BOARDED' && (!isComing || !p.boarded)) return false
      if (statusFilter === 'PENDING' && (!isComing || p.boarded)) return false

      if (q) {
        const hay = `${p.name} ${p.mobile} ${p.ticketNo} ${p.seatNo} ${p.pickupStop} ${p.dropStop} ${p.busNumber}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [scopedPassengers, selectedStopName, statusFilter, searchQuery])

  const handleToggleBoarding = async (pax: TaggedPassenger) => {
    const key = `${pax.tripId}_${pax.seatNo}`
    setBoardingBusyKey(key)
    setActionMessage(null)
    const nextBoarded = !pax.boarded
    try {
      const res = await fetch('/api/admin/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: pax.tripId,
          date: selectedDate,
          seatNo: pax.seatNo,
          ticketNo: pax.ticketNo,
          boarded: nextBoarded,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || json?.error || 'Failed to update boarding')
      }
      setPassengers((prev) =>
        prev.map((row) =>
          row.tripId === pax.tripId && row.seatNo === pax.seatNo
            ? { ...row, boarded: nextBoarded }
            : row
        )
      )
      setActionMessage({
        type: 'ok',
        text: json.message || `Seat ${pax.seatNo} updated`,
      })
    } catch (err: any) {
      setActionMessage({
        type: 'err',
        text: err?.message || 'Could not update boarding status',
      })
    } finally {
      setBoardingBusyKey(null)
    }
  }

  const handleOpenCancel = (pax: TaggedPassenger) => {
    setActionMessage(null)
    setCancelTarget(pax)
  }

  const handleGenerateDriverLink = async (trip: TaggedTrip) => {
    setDriverLinkBusyTrip(trip.tripId)
    setActionMessage(null)
    try {
      const res = await fetch('/api/admin/driver-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: trip.tripId,
          routeId: trip.routeId,
          date: selectedDate,
          departureTime: trip.departureTime,
          busNumber: trip.busNumber,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || json?.error || 'Failed to generate driver link')
      }
      const relativeUrl = json.driverUrl || `/driver/${json.driverToken}`
      const relativePreviewUrl = json.previewUrl || `/driver/${json.previewToken}`
      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      const fullUrl = origin ? `${origin}${relativeUrl}` : relativeUrl
      const fullPreviewUrl = origin ? `${origin}${relativePreviewUrl}` : relativePreviewUrl
      let copied = false
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullUrl).catch(() => {})
        copied = true
      }
      setDriverLinkToast({
        tripId: trip.tripId,
        url: fullUrl,
        previewUrl: fullPreviewUrl,
        busNumber: trip.busNumber,
        departureTime: trip.departureTime,
        routeName: trip.routeName,
        copied,
      })
    } catch (err: any) {
      setActionMessage({
        type: 'err',
        text: err?.message || 'Failed to generate conductor link',
      })
    } finally {
      setDriverLinkBusyTrip(null)
    }
  }

  const handleExportCsv = () => {
    const headers = [
      'SrNo',
      'Date',
      'Route',
      'Departure',
      'BusNumber',
      'Seat',
      'PassengerName',
      'Group',
      'Age',
      'Gender',
      'Mobile',
      'PickupStop',
      'PickupTime',
      'DropStop',
      'TicketNo',
      'Channel',
      'PaymentMethod',
      'FareINR',
      'Status',
      'Boarded',
    ]
    const rows = filteredPassengers.map((p, idx) =>
      [
        p.srNo || idx + 1,
        selectedDate,
        p.routeName,
        p.departureTime,
        p.busNumber,
        p.seatNo,
        p.name,
        p.isGroupBooking ? `Group (${p.ticketTotalSeats} Pax)` : 'Solo',
        p.age,
        p.gender,
        p.mobile,
        p.pickupStop,
        p.pickupTime,
        p.dropStop,
        p.ticketNo,
        p.bookingChannel,
        p.paymentMethod,
        p.fare,
        p.status === 'NOT_COMING' ? 'NOT COMING (CANCELLED)' : p.boarded ? 'COMING (BOARDED)' : 'COMING (PENDING)',
        p.boarded ? 'YES' : 'NO',
      ]
        .map(escapeCsvField)
        .join(',')
    )
    const csv = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `uday-travels-${routeFilter}-${selectedDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const filteredStops = useMemo(() => {
    return stops.filter((s) => {
      if (routeFilter !== 'ALL' && s.routeId !== routeFilter) return false
      return s.count > 0 || s.sequence <= 4
    })
  }, [stops, routeFilter])

  const todayStr = todayIST()
  const tomorrowStr = shiftDateYmd(todayStr, 1)

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* Control Strip: Any Date + Any Route + Quick Actions */}
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-950 m-0">
              {routeFilter === 'ALL' ? 'All Routes Daily Summary' : ROUTES[routeFilter].name}{' '}
              <span className="text-gray-400 font-bold text-base">
                · {formatReadableDate(selectedDate)}
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setSubView('explorer')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                  subView === 'explorer'
                    ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                    : 'text-gray-700 hover:text-gray-950'
                }`}
              >
                Seats &amp; Manifest
              </button>
              <button
                type="button"
                onClick={() => setSubView('payments')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                  subView === 'payments'
                    ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                    : 'text-gray-700 hover:text-gray-950'
                }`}
              >
                Payment &amp; Razorpay Ledger
              </button>
            </div>

            {subView === 'explorer' && (
              <>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredPassengers.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-extrabold text-gray-800 hover:bg-gray-50 disabled:opacity-40 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Export CSV ({filteredPassengers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => fetchAllData(selectedDate, routeFilter)}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8B018] text-gray-950 text-xs font-extrabold hover:bg-[#e5a010] cursor-pointer"
                >
                  <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  <span>Refresh</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Route Filter Pills + Date Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
          <div
            role="group"
            aria-label="Route filter"
            className="flex flex-wrap items-center gap-1.5 bg-gray-100 p-1 rounded-2xl"
          >
            {(
              [
                { id: 'ALL', label: 'All Routes' },
                { id: 'AHM_PUN', label: 'Ahilyanagar → Pune' },
                { id: 'PUN_AHM', label: 'Pune → Ahilyanagar' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRouteFilter(opt.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  routeFilter === opt.id
                    ? 'bg-white text-gray-950 shadow-xs'
                    : 'text-gray-600 hover:text-gray-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setSelectedDate((d) => shiftDateYmd(d, -1))}
              className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <label className="relative inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900">
              <Calendar size={14} className="text-amber-600" />
              <input
                type="date"
                aria-label="Explorer travel date"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="bg-transparent font-extrabold text-gray-950 focus:outline-none cursor-pointer"
              />
            </label>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => setSelectedDate((d) => shiftDateYmd(d, 1))}
              className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                selectedDate === todayStr
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(tomorrowStr)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                selectedDate === tomorrowStr
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Tomorrow
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-bold text-rose-800">
          {error}
        </div>
      )}

      {actionMessage && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 border ${
            actionMessage.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{actionMessage.text}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {driverLinkToast && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 text-gray-950 px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Share2 size={15} className="text-amber-700 shrink-0" />
            <span className="font-bold">
              Driver Access Ready · {driverLinkToast.routeName} ({driverLinkToast.busNumber} @ {driverLinkToast.departureTime}, unlocks 1h before)
              {driverLinkToast.copied ? ' — Copied' : ''}:
            </span>
            <code className="bg-white border border-amber-200 px-2 py-0.5 rounded text-[11px] font-mono break-all text-gray-900">
              {driverLinkToast.url}
            </code>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(driverLinkToast.url)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F8B018] text-gray-950 font-extrabold cursor-pointer"
            >
              <Copy size={12} /> Copy
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `🚌 *Uday Travels — Driver Boarding Link*\nRoute: ${driverLinkToast.routeName}\nBus: ${driverLinkToast.busNumber} (${driverLinkToast.departureTime})\nAuto-unlocks 1 hour before departure:\n${driverLinkToast.url}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16A34A] text-white font-bold hover:bg-[#15803D]"
            >
              <MessageCircle size={12} /> Send WhatsApp
            </a>
            <a
              href={driverLinkToast.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-200 font-bold hover:bg-amber-100"
            >
              Driver View <ExternalLink size={12} />
            </a>
            <a
              href={driverLinkToast.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold hover:bg-black"
            >
              Preview Now <ExternalLink size={12} />
            </a>
            <button
              type="button"
              onClick={() => setDriverLinkToast(null)}
              className="text-gray-600 hover:text-gray-950 underline cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* 4 Core KPI Cards OR Razorpay & Payment Reconciliation Ledger */}
      {subView === 'payments' ? (
        <PaymentsReconciliationPanel
          initialDate={selectedDate}
          routeFilter={routeFilter}
        />
      ) : (
        <>
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Seats & Load */}
        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">
              Seats &amp; Bus Fill
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-extrabold border border-amber-200">
              {metrics.busCount} Bus{metrics.busCount === 1 ? '' : 'es'}
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-gray-950">{metrics.bookedSeats}</span>
              <span className="text-sm font-bold text-gray-400">/ {metrics.totalCapacity} seats</span>
              <span className="ml-auto text-sm font-black text-amber-700">{metrics.loadPct}%</span>
            </div>
            <div className="mt-2 h-2.5 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#F8B018] transition-all duration-300"
                style={{ width: `${metrics.loadPct}%` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs font-bold text-gray-600 pt-1">
            <span>{metrics.availableSeats} Available Left</span>
            <span className="text-rose-600">
              {cancellationsData?.totalSeatsCancelled || 0} Cancelled
            </span>
          </div>
        </div>

        {/* Card 2: Total Money & Net Collection */}
        <div className="rounded-3xl bg-gradient-to-br from-amber-50 via-white to-white border border-amber-300 text-gray-950 p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-amber-800">
              Net Revenue ({formatReadableDate(selectedDate).split(',')[0]})
            </span>
            <IndianRupee size={16} className="text-amber-700" />
          </div>
          <div>
            <div className="text-3xl font-black text-gray-950">
              ₹{metrics.netRevenueInr.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] text-gray-600 font-semibold mt-1">
              Gross ₹{metrics.grossRevenue.toLocaleString('en-IN')} · Refunds -₹
              {metrics.refundsInr.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs font-bold text-gray-700 pt-1 border-t border-amber-200/70">
            <span>Avg ₹{metrics.avgFare}/seat</span>
            <span>Fee Retained ₹{metrics.feesRetainedInr.toLocaleString('en-IN')}</span>
          </div>
        </div>

        {/* Card 3: Payment Mode Split (Desk Cash Drawer Audit) */}
        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">
              Money Breakdown
            </span>
            <Wallet size={16} className="text-emerald-600" />
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-700">Counter Cash</span>
              <span className="font-mono font-black text-gray-950">
                ₹{metrics.cashInr.toLocaleString('en-IN')}{' '}
                <span className="text-gray-400 font-semibold">({metrics.cashSeats})</span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-700">UPI / Online Gateway</span>
              <span className="font-mono font-black text-indigo-700">
                ₹{metrics.digitalInr.toLocaleString('en-IN')}{' '}
                <span className="text-gray-400 font-semibold">({metrics.digitalSeats})</span>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-gray-700">Customer Wallet</span>
              <span className="font-mono font-black text-emerald-700">
                ₹{metrics.walletInr.toLocaleString('en-IN')}{' '}
                <span className="text-gray-400 font-semibold">({metrics.walletSeats})</span>
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px] font-bold text-gray-500 pt-1.5 border-t border-gray-100">
            <span>
              {metrics.uniqueTickets} {metrics.uniqueTickets === 1 ? 'Ticket' : 'Tickets'}
            </span>
            <span>
              {metrics.groupTickets} {metrics.groupTickets === 1 ? 'Group Booking' : 'Group Bookings'}
            </span>
          </div>
        </div>

        {/* Card 4: Boarding & Gender Ratio */}
        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-gray-500">
              Passengers &amp; Boarding
            </span>
            <UserCheck size={16} className="text-blue-600" />
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-gray-950">{metrics.confirmedCount}</span>
              <span className="text-xs font-bold text-gray-500">Confirmed Pax</span>
            </div>
            <div className="flex items-center gap-2 mt-2 text-xs font-extrabold">
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                {metrics.boardedCount} Boarded
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                {metrics.pendingBoarding} Pending
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between text-xs font-bold text-gray-600 pt-1 border-t border-gray-100">
            <span>Male: {metrics.maleCount}</span>
            <span>Female: {metrics.femaleCount}</span>
          </div>
        </div>
      </section>

      {/* Per-Bus / Per-Departure Cards */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black text-gray-950 flex items-center gap-2">
            <Bus size={18} className="text-amber-600" />
            <span>Buses Scheduled for {formatReadableDate(selectedDate)}</span>
          </h2>
          {selectedTripId !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedTripId('ALL')}
              className="text-xs font-extrabold text-amber-800 bg-amber-100 px-3 py-1 rounded-xl hover:bg-amber-200 cursor-pointer"
            >
              Show All Buses on Route
            </button>
          )}
        </div>

        {loading && trips.length === 0 ? (
          <div className="rounded-3xl bg-white border border-gray-200 p-8 text-center text-sm font-bold text-gray-500 flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin" /> Loading buses and seat manifests...
          </div>
        ) : trips.length === 0 ? (
          <div className="rounded-3xl bg-white border border-gray-200 p-8 text-center text-sm font-bold text-gray-500">
            No active buses found for this route/date.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {trips.map((trip) => {
              const isSelected = selectedTripId === trip.tripId
              const fillPct =
                trip.totalSeats > 0
                  ? Math.min(100, Math.round((trip.bookedSeats / trip.totalSeats) * 100))
                  : 0
              return (
                <div
                  key={`${trip.routeId}_${trip.tripId}`}
                  className={`rounded-3xl bg-white border p-4 shadow-xs flex flex-col justify-between space-y-3 transition-all ${
                    isSelected ? 'border-[#F8B018] ring-2 ring-[#F8B018]/40 bg-amber-50/20' : 'border-gray-200'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-gray-100 text-[10px] font-extrabold text-gray-700">
                        {trip.routeName}
                      </span>
                      <span className="text-xs font-black text-emerald-700">
                        ₹{trip.revenueInr.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <div className="text-lg font-black text-gray-950">
                          {trip.departureTime}{' '}
                          <span className="text-xs font-bold text-gray-400">
                            → {trip.arrivalTime}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-gray-500">{trip.busNumber}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-black text-gray-950">
                          {trip.bookedSeats}/{trip.totalSeats}
                        </div>
                        <div className="text-[11px] font-bold text-amber-700">
                          {trip.availableSeats} left
                        </div>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          fillPct >= 85
                            ? 'bg-emerald-500'
                            : fillPct >= 40
                            ? 'bg-[#F8B018]'
                            : 'bg-amber-400'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-bold text-gray-600">
                      <span>
                        Boarded {trip.boardedCount} · Pending {trip.pendingCount}
                      </span>
                      <span>
                        M:{trip.maleCount} F:{trip.femaleCount}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTripId((cur) => (cur === trip.tripId ? 'ALL' : trip.tripId))
                      }
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#F8B018] text-gray-950'
                          : 'bg-gray-100 text-gray-800 hover:bg-gray-200'
                      }`}
                    >
                      {isSelected ? 'Filtered ✓' : 'View Pax'}
                    </button>
                    <a
                      href={`/api/admin/manifest/pdf?tripId=${encodeURIComponent(
                        trip.tripId
                      )}&date=${encodeURIComponent(selectedDate)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-[11px] font-extrabold hover:bg-amber-100"
                    >
                      <FileText size={11} /> PDF
                    </a>
                    <button
                      type="button"
                      disabled={driverLinkBusyTrip === trip.tripId}
                      onClick={() => handleGenerateDriverLink(trip)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-blue-50 text-blue-900 border border-blue-200 text-[11px] font-extrabold hover:bg-blue-100 cursor-pointer disabled:opacity-50"
                    >
                      {driverLinkBusyTrip === trip.tripId ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <Share2 size={11} />
                      )}
                      <span>Driver</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Stop-by-Stop Pickup & Drop Coordinator Heatmap */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-gray-950 flex items-center gap-2">
              <MapPin size={15} className="text-amber-600" />
              <span>Pickup Stop Headcount (Route Sequence)</span>
            </h3>
            {selectedStopName !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedStopName('ALL')}
                className="text-xs font-extrabold text-amber-800 underline cursor-pointer"
              >
                Clear stop filter ({selectedStopName})
              </button>
            )}
          </div>
          {filteredStops.length === 0 ? (
            <p className="text-xs font-semibold text-gray-500">
              No pickup points recorded for this selection yet.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {filteredStops.map((s) => {
                const active = selectedStopName === s.stopName
                return (
                  <button
                    key={`${s.routeId}_${s.stopName}`}
                    type="button"
                    onClick={() =>
                      setSelectedStopName((cur) => (cur === s.stopName ? 'ALL' : s.stopName))
                    }
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                        : s.count > 0
                        ? 'bg-amber-50/70 border-amber-200 text-gray-900 hover:bg-amber-100'
                        : 'bg-gray-50 border-gray-200 text-gray-400'
                    }`}
                  >
                    <span>{s.stopName}</span>
                    {s.time && <span className="text-[10px] opacity-75">{s.time}</span>}
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                        active ? 'bg-white text-gray-950' : 'bg-white text-gray-900'
                      }`}
                    >
                      {s.count}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-gray-950 flex items-center gap-2">
            <ArrowRight size={15} className="text-emerald-600" />
            <span>Top Drop Points</span>
          </h3>
          {dropBreakdown.length === 0 ? (
            <p className="text-xs font-semibold text-gray-500">No drop stops yet.</p>
          ) : (
            <div className="space-y-1.5">
              {dropBreakdown.slice(0, 6).map((d) => (
                <div
                  key={d.stopName}
                  className="flex items-center justify-between text-xs font-bold text-gray-700 bg-gray-50 px-3 py-1.5 rounded-xl"
                >
                  <span className="truncate pr-2">{d.stopName}</span>
                  <span className="font-black text-gray-950">{d.count} pax</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Full Route-Wise Passenger & Payment Manifest Table */}
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-gray-950 flex items-center gap-2">
              <Users size={17} className="text-amber-600" />
              <span>Route-Wise Passenger &amp; Money Sheet</span>
              <span className="px-2 py-0.5 rounded-full bg-gray-100 text-xs font-extrabold text-gray-700">
                {filteredPassengers.length} showing
              </span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <select
              aria-label="Filter passengers by payment mode or boarding status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PassengerStatusFilter)}
              className="h-10 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900 focus:outline-none focus:border-amber-500"
            >
              <option value="ALL">All (Coming + Not Coming)</option>
              <option value="COMING">Coming (Active)</option>
              <option value="BOARDED">Coming · Boarded</option>
              <option value="PENDING">Coming · Yet to Board</option>
              <option value="NOT_COMING">Not Coming (Cancelled)</option>
              <option value="COUNTER_CASH">Counter Cash</option>
              <option value="DIGITAL_UPI">UPI / Online</option>
              <option value="WALLET">Wallet</option>
            </select>

            <div className="relative flex-1 sm:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, PNR, seat, stop..."
                className="w-full h-10 pl-8 pr-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold text-gray-900 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        {filteredPassengers.length === 0 ? (
          <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
            No confirmed passengers match your current filters for {selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-3">#</th>
                  <th className="py-3 px-3">Seat &amp; Bus</th>
                  <th className="py-3 px-3">Passenger</th>
                  <th className="py-3 px-3">Mobile</th>
                  <th className="py-3 px-3">Pickup → Drop</th>
                  <th className="py-3 px-3">Ticket / Channel</th>
                  <th className="py-3 px-3 text-right">Money</th>
                  <th className="py-3 px-3">Boarding</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredPassengers.map((p, idx) => {
                  const busyKey = `${p.tripId}_${p.seatNo}`
                  const isBoardingBusy = boardingBusyKey === busyKey
                  const moneyBucket = classifyMoneyBucket(p)
                  const isNotComing = p.status === 'NOT_COMING'
                  const prevSameGroup = idx > 0 && filteredPassengers[idx - 1]?.ticketNo === p.ticketNo

                  return (
                    <tr
                      key={`${p.ticketNo}_${p.seatNo}_${idx}`}
                      className={`transition-colors ${
                        isNotComing
                          ? 'bg-rose-50/40 opacity-80'
                          : p.isGroupBooking
                          ? 'bg-indigo-50/15 hover:bg-amber-50/30'
                          : 'hover:bg-amber-50/30'
                      } ${prevSameGroup ? 'border-t border-dashed border-indigo-200/70' : ''}`}
                    >
                      <td className="py-3 px-3 font-bold text-gray-500 font-mono">
                        {p.srNo || idx + 1}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-lg border font-black ${
                              isNotComing
                                ? 'bg-rose-100 border-rose-200 text-rose-800 line-through'
                                : 'bg-amber-100 border-amber-300 text-amber-950'
                            }`}
                          >
                            {p.seatNo}
                          </span>
                          <span className="font-bold text-gray-700">{p.departureTime}</span>
                        </div>
                        <div className="text-[10px] font-semibold text-gray-400 mt-0.5">
                          {p.routeName} · {p.busNumber}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`font-extrabold ${
                              isNotComing ? 'text-gray-500 line-through' : 'text-gray-950'
                            }`}
                          >
                            {p.name}
                          </span>
                          {p.isGroupBooking && (
                            <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 border border-indigo-200 text-indigo-800 text-[10px] font-extrabold">
                              Group · {p.ticketTotalSeats} Pax
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-gray-500">
                          {p.age} yrs · {p.gender === 'female' ? 'Female' : 'Male'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <a
                          href={`tel:${p.mobile}`}
                          className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                        >
                          <Phone size={11} />
                          <span>{p.mobile}</span>
                        </a>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-gray-900">
                          {p.pickupStop}{' '}
                          <span className="text-amber-700 font-extrabold">@{p.pickupTime}</span>
                        </div>
                        <div className="text-[11px] font-semibold text-gray-500">
                          → {p.dropStop}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <a
                          href={
                            p.mobile
                              ? `/ticket/${encodeURIComponent(p.ticketNo)}?mobile=${encodeURIComponent(p.mobile)}`
                              : `/ticket/${encodeURIComponent(p.ticketNo)}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono font-bold text-gray-900 hover:text-amber-700 underline"
                        >
                          {p.ticketNo}
                        </a>
                        <div className="text-[10px] font-bold text-gray-500 mt-0.5">
                          {p.bookingChannel} · {p.bookedAtFormatted}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <div className="font-black text-gray-950">₹{p.fare}</div>
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                            moneyBucket === 'COUNTER_CASH'
                              ? 'bg-amber-100 text-amber-900'
                              : moneyBucket === 'WALLET'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-indigo-100 text-indigo-900'
                          }`}
                        >
                          {p.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isNotComing ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-rose-100 border border-rose-200 text-rose-800">
                            <XCircle size={11} />
                            <span>Not Coming</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isBoardingBusy}
                            onClick={() => handleToggleBoarding(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold border cursor-pointer transition-colors disabled:opacity-50 ${
                              p.boarded
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
                            }`}
                          >
                            {isBoardingBusy ? (
                              <Loader2 size={11} className="animate-spin" />
                            ) : p.boarded ? (
                              <CheckCircle2 size={11} />
                            ) : null}
                            <span>{p.boarded ? 'Coming · Boarded' : 'Coming · Pending'}</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          {!isNotComing && (
                            <button
                              type="button"
                              onClick={() => {
                                const sameTicketRows = passengers.filter(
                                  (row) => row.ticketNo === p.ticketNo
                                )
                                setEditTarget({
                                  ticketNo: p.ticketNo,
                                  contactMobile: p.mobile || '',
                                  pickupName: p.pickupStop || '',
                                  dropName: p.dropStop || '',
                                  busNumber: p.busNumber || '',
                                  passengers: (
                                    sameTicketRows.length > 0 ? sameTicketRows : [p]
                                  ).map((row) => ({
                                    seat: row.seatNo,
                                    name: row.name,
                                    age: row.age,
                                    gender: row.gender === 'female' ? 'female' : 'male',
                                  })),
                                })
                              }}
                              title="Edit passenger mobile, pickup or names"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                            >
                              <Pencil size={11} />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void shareTicketPdfToWhatsApp({
                                ticketNo: p.ticketNo,
                                contactMobile: p.mobile,
                                routeName: p.tripId?.startsWith('PUN_AHM')
                                  ? `${ROUTES.PUN_AHM.origin} → ${ROUTES.PUN_AHM.destination}`
                                  : `${ROUTES.AHM_PUN.origin} → ${ROUTES.AHM_PUN.destination}`,
                                travelDate: selectedDate,
                                departureTime: p.departureTime,
                                pickupStop: p.pickupStop,
                                dropStop: p.dropStop,
                                seats: [p.seatNo],
                                passengerNames: [p.name],
                                totalInr: p.ticketTotalFare || p.fare,
                              })
                            }
                            title="Share Ticket PDF on WhatsApp"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            <MessageCircle size={11} />
                            <span>WhatsApp</span>
                          </button>
                          {!isNotComing && (
                            <button
                              type="button"
                              onClick={() => handleOpenCancel(p)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              <XCircle size={11} />
                              <span>Cancel</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Collapsible Date/Route Cancellations Audit Summary */}
      {cancellationsData && cancellationsData.cancellations.length > 0 && (
        <section className="rounded-3xl bg-white border border-gray-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-black text-gray-950 m-0">
                Cancellations &amp; Refunds ({cancellationsData.totalCancelledCount} ticket
                {cancellationsData.totalCancelledCount === 1 ? '' : 's'} ·{' '}
                {cancellationsData.totalSeatsCancelled} seat
                {cancellationsData.totalSeatsCancelled === 1 ? '' : 's'})
              </h3>
              <span className="text-xs font-bold text-rose-700">
                Refunded ₹{cancellationsData.totalRefunded.toLocaleString('en-IN')} · Fee Kept ₹
                {cancellationsData.totalFeeCollected.toLocaleString('en-IN')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowDateCancels((v) => !v)}
              className="text-xs font-extrabold text-gray-700 underline cursor-pointer"
            >
              {showDateCancels ? 'Hide details' : 'Show cancelled tickets'}
            </button>
          </div>

          {showDateCancels && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-gray-100">
              {cancellationsData.cancellations.slice(0, 6).map((c) => (
                <div
                  key={c.ticketNo}
                  className="rounded-2xl bg-gray-50 border border-gray-200 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-extrabold">
                    <span className="font-mono text-gray-900">{c.ticketNo}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] ${
                        c.refundStatus === 'PROCESSED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {c.refundStatus}
                    </span>
                  </div>
                  <div className="font-bold text-gray-800">
                    {c.passengerName} · Seats: {c.seatNos.join(', ')}
                  </div>
                  <div className="text-gray-500 font-semibold">
                    {c.routeName} · {c.departureTime}
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-gray-200 font-bold">
                    <span>Refund ₹{c.netRefundAmount}</span>
                    <span className="text-[11px] text-gray-500">{c.refundDestination}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
        </>
      )}

      <AdminCancelModal
        ticketNo={cancelTarget?.ticketNo || null}
        summaryLabel={
          cancelTarget
            ? `${cancelTarget.name} · Seat ${cancelTarget.seatNo} · ${cancelTarget.routeName}`
            : undefined
        }
        onClose={() => setCancelTarget(null)}
        onSuccess={async (msg) => {
          setActionMessage({ type: 'ok', text: msg })
          await fetchAllData(selectedDate, routeFilter)
        }}
      />

      {editTarget && (
        <EditTicketDetailsModal
          key={editTarget.ticketNo}
          mode="admin"
          ticket={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={async () => {
            const tNo = editTarget.ticketNo
            setEditTarget(null)
            setActionMessage({
              type: 'ok',
              text: `Updated ticket ${tNo} details.`,
            })
            await fetchAllData(selectedDate, routeFilter, true)
          }}
        />
      )}
    </div>
  )
}
