import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TripsRepository } from '@/lib/data/trips.repo'
import { AHILYANAGAR_PICKUP_RAW, PUNE_PICKUP_RAW } from '@/lib/routes/seed-data'
import { RouteId } from '@/lib/config/routes'

export interface ManifestPassenger {
  srNo: number
  seatNo: string
  ticketNo: string
  grp?: string
  ticketTotalSeats: number
  isGroupBooking: boolean
  name: string
  age: number
  gender: 'male' | 'female'
  mobile: string
  pickupStop: string
  pickupTime: string
  dropStop: string
  paymentMethod: string
  farePaise: number
  bookedAt: string
  boarded: boolean
  boardedAt?: string
  status: 'COMING' | 'NOT_COMING'
  cancelledAt?: string
  cancellationReason?: string
}

export type DriverTripStage = 'BOARDING' | 'DEPARTED' | 'COMPLETED'

export interface PickupStopSummary {
  stopName: string
  pickupTime: string
  total: number
  boarded: number
  pending: number
}

export interface TripManifestResult {
  tripId: string
  travelDate: string
  busNumber: string
  busName: string
  totalSeats: number
  totalBooked: number
  boardedCount: number
  pendingBoarding: number
  cancelledCount: number
  groupCount: number
  boardingPercentage: number
  tripStage: DriverTripStage
  pickupStops: PickupStopSummary[]
  passengers: ManifestPassenger[]
}

function getStopOrderIndex(stopName: string, routeId: RouteId): number {
  const list = routeId === 'PUN_AHM' ? PUNE_PICKUP_RAW : AHILYANAGAR_PICKUP_RAW
  const clean = (stopName || '').toLowerCase()
  const idx = list.findIndex(
    (s) => clean.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(clean)
  )
  return idx >= 0 ? idx : 999
}

export async function buildTripManifest(
  tripId: string,
  date: string,
  routeHint?: RouteId
): Promise<TripManifestResult> {
  const db = getAdminDb()
  const tickets = await TicketsRepository.listTicketsForTrip(tripId, date)

  const manifestDocId = `manifest_${tripId}_${date}`
  firestoreMeter.recordRead('trip_manifest', manifestDocId)
  const manifestSnap = await db.collection('trip_manifest').doc(manifestDocId).get()
  const manifestRaw = manifestSnap.exists ? manifestSnap.data() : null
  const boardingData = manifestRaw?.boardedSeats || {}
  const tripStage = (manifestRaw?.tripStage as DriverTripStage) || 'BOARDING'

  const busSeats = await SeatsRepository.getBusSeats(tripId, date)
  const inferredRoute: RouteId =
    routeHint || (tripId.includes('PUN_AHM') ? 'PUN_AHM' : 'AHM_PUN')
  const defaultTrip = TripsRepository.generateDefaultTrips(date, inferredRoute).find(
    (d) => d.tripId === tripId
  )

  const rawPassengers: Omit<ManifestPassenger, 'srNo'>[] = []
  let boardedCount = 0
  let totalComing = 0
  let cancelledCount = 0
  const groupTicketSet = new Set<string>()

  for (const ticket of tickets) {
    const tStatus = String(ticket.status || '').toUpperCase()
    const isWholeCancelled =
      tStatus === 'CANCELLED' ||
      tStatus === 'CANCELED' ||
      tStatus === 'REFUND_INITIATED' ||
      Boolean(ticket.cancelledAt && tStatus !== 'CONFIRMED')

    const activePax = !isWholeCancelled ? ticket.passengers || [] : []
    const cancelledPax = Array.isArray((ticket as any).cancelledPassengers)
      ? ((ticket as any).cancelledPassengers as typeof ticket.passengers)
      : isWholeCancelled
      ? ticket.passengers || []
      : []

    const totalOriginalPax = Math.max(1, activePax.length + cancelledPax.length)
    const isGroup = totalOriginalPax > 1
    if (!isWholeCancelled && isGroup && activePax.length > 0) {
      groupTicketSet.add(ticket.ticketNo)
    }

    const basePickupStop = ticket.pickup?.name || 'Office'
    const basePickupTime =
      ticket.pickup?.pickupTime || ticket.pickup?.time || defaultTrip?.departureTime || '06:30'
    const baseDropStop = ticket.drop?.name || 'Destination'
    const basePayMethod = ticket.payment?.method || 'Online Gateway'
    const perSeatPaise = ticket.fare?.perSeatPaise || 20000

    for (const p of activePax) {
      const seatKey = p.seat
      const seatState = boardingData[seatKey]
      const isBoarded = Boolean(seatState?.boarded)
      const boardedAt = seatState?.boardedAt || undefined

      totalComing++
      if (isBoarded) boardedCount++

      rawPassengers.push({
        seatNo: seatKey,
        ticketNo: ticket.ticketNo,
        grp: ticket.grp,
        ticketTotalSeats: totalOriginalPax,
        isGroupBooking: isGroup,
        name: p.name,
        age: p.age,
        gender: p.gender,
        mobile: ticket.contactMobile,
        pickupStop: basePickupStop,
        pickupTime: basePickupTime,
        dropStop: baseDropStop,
        paymentMethod: basePayMethod,
        farePaise: perSeatPaise,
        bookedAt: ticket.bookedAt,
        boarded: isBoarded,
        boardedAt,
        status: 'COMING',
      })
    }

    for (const cp of cancelledPax) {
      cancelledCount++
      rawPassengers.push({
        seatNo: cp.seat,
        ticketNo: ticket.ticketNo,
        grp: ticket.grp,
        ticketTotalSeats: totalOriginalPax,
        isGroupBooking: isGroup,
        name: cp.name,
        age: cp.age,
        gender: cp.gender,
        mobile: ticket.contactMobile,
        pickupStop: basePickupStop,
        pickupTime: basePickupTime,
        dropStop: baseDropStop,
        paymentMethod: basePayMethod,
        farePaise: perSeatPaise,
        bookedAt: ticket.bookedAt,
        boarded: false,
        status: 'NOT_COMING',
        cancelledAt: ticket.cancelledAt || ticket.updatedAt,
        cancellationReason: ticket.cancellationReason || 'Cancelled',
      })
    }
  }

  rawPassengers.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'COMING' ? -1 : 1
    const seqA = getStopOrderIndex(a.pickupStop, inferredRoute)
    const seqB = getStopOrderIndex(b.pickupStop, inferredRoute)
    if (seqA !== seqB) return seqA - seqB
    if (a.pickupTime !== b.pickupTime) return a.pickupTime.localeCompare(b.pickupTime)
    if (a.ticketNo !== b.ticketNo) return a.ticketNo.localeCompare(b.ticketNo)
    return a.seatNo.localeCompare(b.seatNo, undefined, { numeric: true })
  })

  const passengers: ManifestPassenger[] = rawPassengers.map((p, idx) => ({
    ...p,
    srNo: idx + 1,
  }))

  // Group pickup stop summaries in route order (active/coming riders)
  const stopMap = new Map<string, PickupStopSummary>()
  for (const pax of passengers) {
    if (pax.status !== 'COMING') continue
    const key = pax.pickupStop
    const existing = stopMap.get(key)
    if (!existing) {
      stopMap.set(key, {
        stopName: key,
        pickupTime: pax.pickupTime,
        total: 1,
        boarded: pax.boarded ? 1 : 0,
        pending: pax.boarded ? 0 : 1,
      })
    } else {
      existing.total += 1
      if (pax.boarded) existing.boarded += 1
      else existing.pending += 1
    }
  }

  const confirmedTickets = tickets.filter((t) => t.status === 'CONFIRMED')
  const totalSeats =
    Object.keys(busSeats.seats || {}).length || defaultTrip?.totalSeats || 55
  const totalBooked = totalComing
  const pendingBoarding = Math.max(0, totalBooked - boardedCount)

  const firstBusTicket = confirmedTickets[0] || tickets[0]
  const rawBusName = firstBusTicket?.busName || defaultTrip?.busName || 'Uday Bus'
  const cleanBusName =
    rawBusName.includes('Uday Express') || rawBusName.includes('Seater')
      ? 'Uday Bus'
      : rawBusName

  return {
    tripId,
    travelDate: date,
    busNumber: firstBusTicket?.busNumber || defaultTrip?.busNumber || 'MH 16 DP 4951',
    busName: cleanBusName,
    totalSeats,
    totalBooked,
    boardedCount,
    pendingBoarding,
    cancelledCount,
    groupCount: groupTicketSet.size,
    boardingPercentage: totalBooked > 0 ? Math.round((boardedCount / totalBooked) * 100) : 0,
    tripStage,
    pickupStops: Array.from(stopMap.values()),
    passengers,
  }
}

export async function updateTripBoarding(params: {
  tripId: string
  date: string
  seatNo: string
  ticketNo?: string
  boarded: boolean
}): Promise<{ seatNo: string; ticketNo?: string; boarded: boolean; boardedAt: string | null }> {
  const { tripId, date, seatNo, ticketNo, boarded } = params
  const db = getAdminDb()
  const manifestDocId = `manifest_${tripId}_${date}`
  const nowIso = new Date().toISOString()
  const docRef = db.collection('trip_manifest').doc(manifestDocId)

  firestoreMeter.recordRead('trip_manifest', manifestDocId)
  const snap = await docRef.get()
  const existingBoardedSeats = snap.exists ? snap.data()?.boardedSeats || {} : {}

  firestoreMeter.recordWrite('trip_manifest', manifestDocId)
  await docRef.set(
    {
      tripId,
      date,
      updatedAt: nowIso,
      boardedSeats: {
        ...existingBoardedSeats,
        [seatNo]: {
          seatNo,
          ticketNo: ticketNo || '',
          boarded,
          boardedAt: boarded ? nowIso : null,
          updatedAt: nowIso,
        },
      },
    },
    { merge: true }
  )

  return {
    seatNo,
    ticketNo,
    boarded,
    boardedAt: boarded ? nowIso : null,
  }
}

export async function updateDriverTripStage(params: {
  tripId: string
  date: string
  tripStage: DriverTripStage
}): Promise<{ tripStage: DriverTripStage; updatedAt: string }> {
  const { tripId, date, tripStage } = params
  const db = getAdminDb()
  const manifestDocId = `manifest_${tripId}_${date}`
  const nowIso = new Date().toISOString()
  firestoreMeter.recordWrite('trip_manifest', manifestDocId)

  await db.collection('trip_manifest').doc(manifestDocId).set(
    {
      tripId,
      date,
      tripStage,
      updatedAt: nowIso,
    },
    { merge: true }
  )

  return { tripStage, updatedAt: nowIso }
}
