export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { RouteId, ROUTES } from '@/lib/config/routes'
import { TripsRepository } from '@/lib/data/trips.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { AvailabilityRepository } from '@/lib/data/availability.repo'
import { todayIST } from '@/lib/time/ist'
import { TicketDoc } from '@/lib/schemas/ticket.schema'
import { listSecurityAlertsDashboard } from '@/lib/server/security-alerts'

export interface OverviewTripSummary {
  tripId: string
  busNumber: string
  busName: string
  departureTime: string
  arrivalTime: string
  totalSeats: number
  bookedSeats: number
  availableSeats: number
  boardedCount: number
  pendingCount: number
  cancelledSeatsCount: number
  revenueInr: number
}

export interface OverviewRouteSummary {
  routeId: RouteId
  routeName: string
  busCount: number
  totalCapacity: number
  bookedSeats: number
  availableSeats: number
  confirmedPassengers: number
  boardedPassengers: number
  pendingPassengers: number
  cancelledTicketsCount: number
  cancelledSeatsCount: number
  revenueInr: number
  refundsInr: number
  perTrip: OverviewTripSummary[]
}

function resolveRouteId(ticket: TicketDoc): RouteId {
  const docRouteId = ticket.route?.routeId || ''
  const isAhmPun =
    docRouteId === 'AHM_PUN' ||
    docRouteId === 'ahilyanagar_to_pune' ||
    Boolean(ticket.tripId && ticket.tripId.startsWith('AHM_PUN')) ||
    Boolean(ticket.tripId && ticket.tripId.startsWith('trip_AHM_PUN'))
  return isAhmPun ? 'AHM_PUN' : 'PUN_AHM'
}

export const GET = withApiGateway(
  {
    name: 'admin.overview',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_overview', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const dateParam = searchParams.get('date') || todayIST()

  try {
    const db = getAdminDb()

    // Fetch all tickets once + manifest docs for this date + refunds + availability for both routes
    const [allTickets, manifestSnap, refundsSnap, availAhm, availPun, tripsAhm, tripsPun] =
      await Promise.all([
        TicketsRepository.listAllTickets(),
        db.collection('trip_manifest').get().catch(() => null),
        db.collection('refunds').get().catch(() => null),
        AvailabilityRepository.getAvailabilityDoc('AHM_PUN', dateParam).catch(() => null),
        AvailabilityRepository.getAvailabilityDoc('PUN_AHM', dateParam).catch(() => null),
        TripsRepository.getTripsByDate(dateParam, 'AHM_PUN').catch(() => []),
        TripsRepository.getTripsByDate(dateParam, 'PUN_AHM').catch(() => []),
      ])

    const boardedKeys = new Set<string>()
    if (manifestSnap) {
      manifestSnap.forEach((doc) => {
        const data = doc.data()
        const docDate = data?.travelDate || ''
        if (docDate && docDate !== dateParam && !doc.id.endsWith(`_${dateParam}`)) return
        if (!docDate && !doc.id.endsWith(`_${dateParam}`)) return
        if (data?.boardedSeats) {
          Object.entries(data.boardedSeats).forEach(([seatId, val]: [string, any]) => {
            if (val?.boarded) {
              boardedKeys.add(`${doc.id}_${seatId}`)
            }
          })
        }
      })
    }

    let pendingRefundsCount = 0
    if (refundsSnap) {
      refundsSnap.forEach((doc) => {
        if (doc.data()?.status === 'PENDING') {
          pendingRefundsCount += 1
        }
      })
    }

    const ticketsOnDate = allTickets.filter((t) => t.travelDate === dateParam)
    const allCancelledTickets = allTickets.filter(
      (t) => t.status === 'CANCELLED' || Boolean(t.cancelledAt)
    )

    const buildRouteSummary = async (
      routeId: RouteId,
      availDoc: Awaited<ReturnType<typeof AvailabilityRepository.getAvailabilityDoc>>,
      repoTrips: any[]
    ): Promise<OverviewRouteSummary> => {
      const defaults = TripsRepository.generateDefaultTrips(dateParam, routeId)
      const disabled = new Set(availDoc?.disabledTripIds || [])
      const tripMap = new Map<string, OverviewTripSummary>()

      const upsertTrip = (raw: any) => {
        const tripId = raw.tripId || raw.id
        if (!tripId || disabled.has(tripId) || raw.status === 'cancelled') return
        const prev = tripMap.get(tripId)
        const totalSeats = Number(raw.totalSeats || prev?.totalSeats || 44)
        tripMap.set(tripId, {
          tripId,
          busNumber: raw.busNumber || prev?.busNumber || 'MH 16 DP 4951',
          busName: 'Uday Bus',
          departureTime: raw.departureTime || prev?.departureTime || '06:00',
          arrivalTime: raw.arrivalTime || prev?.arrivalTime || '09:15',
          totalSeats,
          bookedSeats: Number(raw.booked ?? prev?.bookedSeats ?? 0),
          availableSeats: Math.max(0, totalSeats - Number(raw.booked ?? prev?.bookedSeats ?? 0)),
          boardedCount: prev?.boardedCount ?? 0,
          pendingCount: prev?.pendingCount ?? 0,
          cancelledSeatsCount: prev?.cancelledSeatsCount ?? 0,
          revenueInr: prev?.revenueInr ?? 0,
        })
      }

      defaults.forEach(upsertTrip)
      repoTrips.forEach(upsertTrip)
      if (availDoc?.trips) {
        Object.entries(availDoc.trips).forEach(([tId, data]) =>
          upsertTrip({ ...(data as any), tripId: tId })
        )
      }
      if (Array.isArray(availDoc?.customTrips)) {
        availDoc.customTrips.forEach(upsertTrip)
      }

      const routeTickets = ticketsOnDate.filter((t) => resolveRouteId(t) === routeId)
      const confirmedTickets = routeTickets.filter((t) => t.status === 'CONFIRMED')
      const cancelledTickets = routeTickets.filter(
        (t) => t.status === 'CANCELLED' || Boolean(t.cancelledAt)
      )

      let confirmedPassengers = 0
      let boardedPassengers = 0
      let revenueInr = 0

      for (const t of confirmedTickets) {
        const paxList = t.passengers || []
        confirmedPassengers += paxList.length
        const tRev = t.fare?.totalPaise ? Math.round(t.fare.totalPaise / 100) : paxList.length * 200
        revenueInr += tRev

        const tripEntry = tripMap.get(t.tripId)
        if (tripEntry) {
          tripEntry.revenueInr += tRev
        }

        for (const p of paxList) {
          const isBoarded = boardedKeys.has(`manifest_${t.tripId}_${t.travelDate}_${p.seat}`)
          if (isBoarded) {
            boardedPassengers += 1
            if (tripEntry) tripEntry.boardedCount += 1
          }
        }
      }

      let cancelledSeatsCount = 0
      let refundsInr = 0
      for (const c of cancelledTickets) {
        const seats = (c as any).cancelledPassengers?.length || c.passengers?.length || 1
        cancelledSeatsCount += seats
        refundsInr += c.refundPaise ? Math.round(c.refundPaise / 100) : 0
        const tripEntry = tripMap.get(c.tripId)
        if (tripEntry) {
          tripEntry.cancelledSeatsCount += seats
        }
      }

      // Overlay authoritative seat_public counts for each trip
      const perTrip = Array.from(tripMap.values())
      await Promise.allSettled(
        perTrip.map(async (item) => {
          try {
            const pub = await SeatsRepository.getSeatPublic(item.tripId, dateParam)
            const liveTaken = Object.keys(pub.taken || {}).length
            const liveHeld = Object.keys(pub.held || {}).length
            const liveBlocked = (pub.blocked || []).length
            const occupied = liveTaken + liveHeld + liveBlocked
            item.bookedSeats = Math.max(occupied, item.bookedSeats)
            item.availableSeats = Math.max(0, item.totalSeats - item.bookedSeats)
            item.pendingCount = Math.max(0, liveTaken - item.boardedCount)
          } catch {
            // Safe fallback to availability counts
          }
        })
      )

      perTrip.sort((a, b) => a.departureTime.localeCompare(b.departureTime))

      const totalCapacity = perTrip.reduce((acc, t) => acc + t.totalSeats, 0)
      const bookedSeats = perTrip.reduce((acc, t) => acc + t.bookedSeats, 0)

      return {
        routeId,
        routeName: ROUTES[routeId].name,
        busCount: perTrip.length,
        totalCapacity,
        bookedSeats,
        availableSeats: Math.max(0, totalCapacity - bookedSeats),
        confirmedPassengers,
        boardedPassengers,
        pendingPassengers: Math.max(0, confirmedPassengers - boardedPassengers),
        cancelledTicketsCount: cancelledTickets.length,
        cancelledSeatsCount,
        revenueInr,
        refundsInr,
        perTrip,
      }
    }

    const [ahmSummary, punSummary, secDashboard] = await Promise.all([
      buildRouteSummary('AHM_PUN', availAhm, tripsAhm),
      buildRouteSummary('PUN_AHM', availPun, tripsPun),
      listSecurityAlertsDashboard().catch(() => null),
    ])

    return NextResponse.json(
      {
        success: true,
        date: dateParam,
        routes: {
          AHM_PUN: ahmSummary,
          PUN_AHM: punSummary,
        },
        totals: {
          totalBuses: ahmSummary.busCount + punSummary.busCount,
          totalCapacity: ahmSummary.totalCapacity + punSummary.totalCapacity,
          totalBooked: ahmSummary.bookedSeats + punSummary.bookedSeats,
          totalAvailable: ahmSummary.availableSeats + punSummary.availableSeats,
          totalConfirmedPassengers:
            ahmSummary.confirmedPassengers + punSummary.confirmedPassengers,
          totalBoarded: ahmSummary.boardedPassengers + punSummary.boardedPassengers,
          totalPending: ahmSummary.pendingPassengers + punSummary.pendingPassengers,
          totalRevenueInr: ahmSummary.revenueInr + punSummary.revenueInr,
          totalCancelledOnDate:
            ahmSummary.cancelledTicketsCount + punSummary.cancelledTicketsCount,
          totalCancellationsAllTime: allCancelledTickets.length,
          pendingRefundsCount,
          securityOpenAlertsCount: secDashboard?.summary.openCount ?? 0,
          securityCriticalAlertsCount: secDashboard?.summary.criticalCount ?? 0,
          blockedIpCount: secDashboard?.summary.blockedIpCount ?? 0,
        },
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
      }
    )
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to compute admin overview' },
      { status: 500 }
    )
  }
})
