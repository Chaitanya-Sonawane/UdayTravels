import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TripsRepository } from '@/lib/data/trips.repo'
import { AHILYANAGAR_PICKUP_RAW, PUNE_PICKUP_RAW } from '@/lib/routes/seed-data'
import { RouteId } from '@/lib/config/routes'

export interface ManifestPassenger {
  seatNo: string
  ticketNo: string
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
  const confirmedTickets = tickets.filter((t) => t.status === 'CONFIRMED')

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

  const passengers: ManifestPassenger[] = []
  let boardedCount = 0

  for (const ticket of confirmedTickets) {
    for (const p of ticket.passengers) {
      const seatKey = p.seat
      const seatState = boardingData[seatKey]
      const isBoarded = Boolean(seatState?.boarded)
      const boardedAt = seatState?.boardedAt || undefined

      if (isBoarded) boardedCount++

      passengers.push({
        seatNo: seatKey,
        ticketNo: ticket.ticketNo,
        name: p.name,
        age: p.age,
        gender: p.gender,
        mobile: ticket.contactMobile,
        pickupStop: ticket.pickup?.name || 'Office',
        pickupTime: ticket.pickup?.pickupTime || ticket.pickup?.time || defaultTrip?.departureTime || '06:30',
        dropStop: ticket.drop?.name || 'Destination',
        paymentMethod: ticket.payment?.method || 'Online Gateway',
        farePaise: ticket.fare?.perSeatPaise || 20000,
        bookedAt: ticket.bookedAt,
        boarded: isBoarded,
        boardedAt,
      })
    }
  }

  passengers.sort((a, b) => {
    const seqA = getStopOrderIndex(a.pickupStop, inferredRoute)
    const seqB = getStopOrderIndex(b.pickupStop, inferredRoute)
    if (seqA !== seqB) return seqA - seqB
    return a.seatNo.localeCompare(b.seatNo, undefined, { numeric: true })
  })

  // Group pickup stop summaries in route order
  const stopMap = new Map<string, PickupStopSummary>()
  for (const pax of passengers) {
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

  const totalSeats =
    Object.keys(busSeats.seats || {}).length || defaultTrip?.totalSeats || 55
  const totalBooked = passengers.length
  const pendingBoarding = Math.max(0, totalBooked - boardedCount)

  const rawBusName = confirmedTickets[0]?.busName || defaultTrip?.busName || 'Uday Bus'
  const cleanBusName =
    rawBusName.includes('Uday Express') || rawBusName.includes('Seater')
      ? 'Uday Bus'
      : rawBusName

  return {
    tripId,
    travelDate: date,
    busNumber: confirmedTickets[0]?.busNumber || defaultTrip?.busNumber || 'MH 16 DP 4951',
    busName: cleanBusName,
    totalSeats,
    totalBooked,
    boardedCount,
    pendingBoarding,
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
