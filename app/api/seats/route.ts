export const runtime = 'nodejs'
import { resolveBusTemplate } from '@/lib/domain/seats/bus-templates'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { requireUser } from '@/lib/server/guard'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { getRoute, RouteId } from '@/lib/config/routes'
import { BASE_FARE_INR, SEATS_PER_BUS } from '@/lib/config/rules'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TripsRepository } from '@/lib/data/trips.repo'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'
import { AvailabilityDoc } from '@/lib/schema/availability'
import { ALL_SEAT_IDS } from '@/lib/domain/seats/rules'

export const GET = withApiGateway(
  {
    name: 'seats.get',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'seats_get', max: 600, windowMs: 60_000, keyBy: 'ip' },
    cacheControl: 'no-store',
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
  const route = searchParams.get('route') as RouteId
  const date = searchParams.get('date')
  const tripId = searchParams.get('tripId')
  const queryGrp = searchParams.get('grp')

  if (!route || !date || !tripId) {
    return NextResponse.json(
      { error: { code: 'INVALID_QUERY', message: 'route, date, and tripId are required' } },
      { status: 400 }
    )
  }

  const routeConfig = getRoute(route)
  if (!routeConfig) {
    return NextResponse.json(
      { error: { code: 'INVALID_ROUTE', message: `Route '${route}' is not supported` } },
      { status: 400 }
    )
  }

  const docId = `${route}_${date}`
  let availabilityDoc: AvailabilityDoc | null = null

  try {
    firestoreMeter.recordRead('availability', docId)
    const db = getAdminDb()
    const docSnap = await db.collection('availability').doc(docId).get()
    if (docSnap.exists) {
      availabilityDoc = docSnap.data() as AvailabilityDoc
    }
  } catch {
    // Availability doc lookup safe catch
  }

  await RouteDefaultsRepository.getDefaults()
  // Look up matching daily default trip metadata so partial availability docs preserve true timing and bus capacity
  const defaultTrip = TripsRepository.generateDefaultTrips(date, route).find(
    (d) => d.tripId === tripId
  )

  // Look for trip in trips or customTrips
  let tripData: any = availabilityDoc?.trips?.[tripId]
  if (!tripData && availabilityDoc?.customTrips) {
    tripData = availabilityDoc.customTrips.find((t) => t.tripId === tripId)
  }

  if (tripData && defaultTrip) {
    tripData = {
      ...defaultTrip,
      ...tripData,
      busName: tripData.busName || defaultTrip.busName,
      busType: tripData.busType || defaultTrip.coachLabel,
      templateId: tripData.templateId || (
        tripData.totalSeats && tripData.totalSeats !== defaultTrip.totalSeats
          ? undefined
          : defaultTrip.templateId
      ),
      departureTime: tripData.departureTime || defaultTrip.departureTime,
      arrivalTime: tripData.arrivalTime || defaultTrip.arrivalTime,
      fare: tripData.fare || defaultTrip.fare || BASE_FARE_INR,
      totalSeats: tripData.totalSeats || defaultTrip.totalSeats,
    }
  }

  if (!tripData) {
    // Check TripsRepository for trip in Firestore
    try {
      const repoTrip = await TripsRepository.getTripById(tripId)
      if (repoTrip) {
        tripData = {
          tripId: repoTrip.tripId || repoTrip.id,
          busName: 'Uday Bus',
          busNumber: repoTrip.busNumber,
          templateId: repoTrip.templateId,
          busType: repoTrip.coachLabel || defaultTrip?.coachLabel || '2+3 Coach (55 Seats)',
          departureTime: repoTrip.departureTime || defaultTrip?.departureTime,
          arrivalTime: repoTrip.arrivalTime || defaultTrip?.arrivalTime || '09:45',
          fare: repoTrip.fare || BASE_FARE_INR,
          totalSeats: repoTrip.totalSeats || defaultTrip?.totalSeats || SEATS_PER_BUS,
          booked: (repoTrip.bookedSeats || []).length,
        }
      }
    } catch {
      // Repository lookup safe catch
    }
  }

  if (!tripData && defaultTrip) {
    tripData = {
      tripId: defaultTrip.tripId,
      busName: defaultTrip.busName || 'Uday Bus',
      busNumber: defaultTrip.busNumber,
      templateId: defaultTrip.templateId,
      busType: defaultTrip.coachLabel || '2+3 Coach (55 Seats)',
      departureTime: defaultTrip.departureTime,
      arrivalTime: defaultTrip.arrivalTime,
      fare: defaultTrip.fare || BASE_FARE_INR,
      totalSeats: defaultTrip.totalSeats,
      booked: 0,
    }
  }

  if (!tripData) {
    // Fallback for standard route departures
    const match = tripId.match(/^(?:trip_)?(AHM_PUN|PUN_AHM)_(\d{2})(\d{2})(?:_\d{8})?$/)
    if (match) {
      const depHour = match[2]
      const depMin = match[3]
      const depTime = `${depHour}:${depMin}`
      tripData = {
        tripId,
        busName: 'Uday Bus',
        busType: '3+2 Seater Coach',
        departureTime: depTime,
        arrivalTime: '09:00',
        fare: BASE_FARE_INR,
        totalSeats: SEATS_PER_BUS,
        booked: 0,
      }
    }
  }

  if (!tripData) {
    return NextResponse.json(
      { error: { code: 'TRIP_NOT_FOUND', message: `Bus schedule '${tripId}' not found for ${date}` } },
      { status: 404 }
    )
  }

  const template = resolveBusTemplate(tripData)
  const totalSeats = tripData.totalSeats || template.capacity

  // Read authoritative public map from seat_public ONLY
  const publicMap = await SeatsRepository.getSeatPublic(tripId, date)

  const takenCount = Object.keys(publicMap.taken || {}).length
  const heldCount = Object.keys(publicMap.held || {}).length
  const blockedCount = (publicMap.blocked || []).length
  const totalOccupied = takenCount + heldCount + blockedCount
  const seatsLeft = Math.max(0, totalSeats - totalOccupied)

  // Provide mapped seats record for backward-compatibility with older tests & consumers
  const seats: Record<string, string> = {}
  for (const sId of ALL_SEAT_IDS) {
    if (publicMap.taken?.[sId]) {
      seats[sId] = publicMap.taken[sId] === 'F' ? 'female' : 'male'
    } else if (publicMap.held?.[sId]) {
      seats[sId] = 'held'
    } else if (publicMap.blocked?.includes(sId)) {
      seats[sId] = 'blocked'
    } else if (tripData.seats?.[sId]) {
      seats[sId] = tripData.seats[sId]
    } else {
      seats[sId] = 'available'
    }
  }

  // Check if authenticated caller holds any active seats on this trip
  const myHeldSeats: string[] = []
  try {
    const authCheck = await requireUser(req)
    const callerUid = authCheck.success ? authCheck.uid : null
    if (callerUid) {
      const busDoc = await SeatsRepository.getBusSeats(tripId, date)
      const now = Date.now()
      for (const [sId, entry] of Object.entries(busDoc.seats || {})) {
        const isMyHold =
          entry.state === 'HELD' &&
          entry.holdExpiresAt &&
          entry.holdExpiresAt > now &&
          (entry.heldBy === callerUid || (queryGrp && entry.grp === queryGrp && entry.heldBy === callerUid))

        if (isMyHold) {
          myHeldSeats.push(sId)
        }
      }
    }
  } catch {
    // safe catch
  }

  return NextResponse.json(
    {
      route,
      date,
      tripId,
      busName: tripData.busName && !tripData.busName.includes('Uday Express') ? tripData.busName : 'Uday Bus',
      busType: tripData.busType || tripData.coachLabel || '3+2 Seater Coach',
      busNumber: tripData.busNumber || template.busNumber,
      templateId: template.id,
      departureTime: tripData.departureTime || '06:00',
      arrivalTime: tripData.arrivalTime || '08:45',
      fare: tripData.fare || BASE_FARE_INR,
      totalSeats,
      seatsLeft,
      booked: totalOccupied,
      seats,
      publicMap,
      myHeldSeats,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  )
})
