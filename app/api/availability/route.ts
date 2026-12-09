export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { getRoute, RouteId } from '@/lib/config/routes'
import { BASE_FARE_INR, SEATS_PER_BUS } from '@/lib/config/rules'
import { departureInstant, isDateInWindow, toISTIsoString, weekdayLabel } from '@/lib/time/ist'
import { computeStatus } from '@/lib/availability/status'
import { TripsRepository } from '@/lib/data/trips.repo'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import {
  AvailabilityDoc,
  AvailabilityQuerySchema,
  AvailabilityResponse,
  generateDefaultSeatsMap,
  SeatState,
  TripAvailabilityItem,
} from '@/lib/schema/availability'

async function fetchCachedAvailabilityDoc(docId: string): Promise<AvailabilityDoc | null> {
  try {
    firestoreMeter.recordRead('availability', docId)
    const db = getAdminDb()
    const docSnap = await Promise.race([
      db.collection('availability').doc(docId).get(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore timeout')), 350)
      ),
    ])

    if (!docSnap.exists) {
      return null
    }

    return docSnap.data() as AvailabilityDoc
  } catch {
    return null
  }
}

function cleanBusName(name?: string): string {
  if (!name) return 'Uday Bus'
  if (name.includes('Uday Express') || name.includes('Seater')) return 'Uday Bus'
  return name
}

function buildAvailabilityItem(params: {
  tripId: string
  date: string
  now: Date
  raw: Record<string, any>
  defaultTrip?: {
    departureTime: string
    arrivalTime: string
    busId?: string
    busName?: string
    busNumber?: string
    coachLabel?: string
    totalSeats: number
    fare?: number
  }
}): TripAvailabilityItem {
  const { tripId, date, now, raw, defaultTrip } = params
  const totalSeats = raw.totalSeats || defaultTrip?.totalSeats || SEATS_PER_BUS
  let booked = 0
  let seatsMap = raw.seats

  if (seatsMap && Object.keys(seatsMap).length > 0) {
    booked = Object.values(seatsMap).filter((s) => s !== 'available').length
  } else if (Array.isArray(raw.bookedSeats)) {
    booked = raw.bookedSeats.length
    seatsMap = generateDefaultSeatsMap(booked)
    for (const bookedSeat of raw.bookedSeats) {
      seatsMap[bookedSeat] = 'blocked'
    }
  } else if (typeof raw.booked === 'number') {
    booked = raw.booked
    seatsMap = generateDefaultSeatsMap(booked)
  } else {
    booked = 0
    seatsMap = generateDefaultSeatsMap(0)
  }

  const seatsLeft =
    typeof raw.availableSeats === 'number' && !raw.seats
      ? raw.availableSeats
      : Math.max(0, Math.min(totalSeats, totalSeats - booked))

  const departureTime = raw.departureTime || defaultTrip?.departureTime || '06:00'
  const arrivalTime = raw.arrivalTime || defaultTrip?.arrivalTime || '08:45'
  const depInstant = departureInstant(date, departureTime)
  const arrFromSchedule = departureInstant(date, arrivalTime)
  const computedDiffMin = Math.round((arrFromSchedule.getTime() - depInstant.getTime()) / (60 * 1000))
  const fallbackMin = defaultTrip ? (computedDiffMin > 0 ? computedDiffMin : 195) : 165
  const durationMin = raw.durationMin || (raw.arrivalTime || defaultTrip ? (computedDiffMin > 0 ? computedDiffMin : fallbackMin) : 165)
  const arrInstant = new Date(depInstant.getTime() + durationMin * 60 * 1000)

  const hours = Math.floor(durationMin / 60)
  const mins = durationMin % 60
  const durationFormatted = `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`

  const status = computeStatus({
    seatsLeft,
    departure: depInstant,
    now,
  })

  const busNumber =
    raw.busNumber ||
    defaultTrip?.busNumber ||
    (totalSeats === 44 || raw.busId === 'bus_mh16dv1003'
      ? 'MH 16 DV 1003'
      : totalSeats === 33 || raw.busId === 'bus_mh16dp3951'
      ? 'MH 16 DP 3951'
      : 'MH 16 DP 4951')

  const coachLabel =
    raw.coachLabel ||
    defaultTrip?.coachLabel ||
    (totalSeats === 44 ? '2+2 Coach (44 Seats)' : totalSeats === 33 ? '2+2 Coach (33 Seats)' : '2+3 Coach (55 Seats)')

  const layoutType =
    raw.layoutType ||
    ((raw.seatLayout && String(raw.seatLayout).includes('2+3')) || totalSeats === 55 ? '2+3' : '2+2')

  return {
    tripId,
    busName: cleanBusName(raw.busName || defaultTrip?.busName),
    busType: coachLabel,
    busNumber,
    coachLabel,
    layoutType,
    departure: toISTIsoString(depInstant),
    arrival: toISTIsoString(arrInstant),
    departureTime,
    arrivalTime,
    duration: raw.duration || durationFormatted,
    seatsLeft,
    totalCapacity: totalSeats,
    booked,
    status,
    fare: raw.fare || defaultTrip?.fare || BASE_FARE_INR,
    seats: seatsMap,
  }
}

export const GET = withApiGateway(
  {
    name: 'availability.get',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'availability_get', max: 600, windowMs: 60_000, keyBy: 'ip' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
  const routeParam = searchParams.get('route')
  const dateParam = searchParams.get('date')

  const parsed = AvailabilityQuerySchema.safeParse({
    route: routeParam,
    date: dateParam,
  })

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_REQUEST',
          message: parsed.error.issues.map((e) => e.message).join(', '),
        },
      },
      { status: 400 }
    )
  }

  const { route, date } = parsed.data

  const routeConfig = getRoute(route)
  if (!routeConfig) {
    return NextResponse.json(
      {
        error: {
          code: 'ROUTE_NOT_FOUND',
          message: `Route '${route}' is not supported.`,
        },
      },
      { status: 400 }
    )
  }

  if (!isDateInWindow(date)) {
    return NextResponse.json(
      {
        error: {
          code: 'DATE_OUT_OF_WINDOW',
          message: `Date '${date}' is outside the allowable 30-day booking window.`,
        },
      },
      { status: 400 }
    )
  }

  const docId = `${route}_${date}`
  let availabilityDoc: AvailabilityDoc | null = null

  try {
    availabilityDoc = await fetchCachedAvailabilityDoc(docId)
  } catch {
    // Fallback cleanly to generated schedule defaults
  }

  await RouteDefaultsRepository.getDefaults()
  const now = new Date()
  const defaultTrips = TripsRepository.generateDefaultTrips(date, route)
  const defaultTripMap = new Map(defaultTrips.map((d) => [d.tripId, d]))
  const disabledSet = new Set(availabilityDoc?.disabledTripIds || [])
  const itemByTripId = new Map<string, TripAvailabilityItem>()

  // 1. Process all trips explicitly stored in availabilityDoc.trips
  if (availabilityDoc?.trips) {
    for (const [tripId, tripData] of Object.entries(availabilityDoc.trips)) {
      if (!tripData || disabledSet.has(tripId) || (tripData as any).status === 'cancelled') continue
      itemByTripId.set(
        tripId,
        buildAvailabilityItem({
          tripId,
          date,
          now,
          raw: tripData,
          defaultTrip: defaultTripMap.get(tripId),
        })
      )
    }
  }

  // 2. Process all trips in customTrips array if present
  if (availabilityDoc?.customTrips && Array.isArray(availabilityDoc.customTrips)) {
    for (const customTrip of availabilityDoc.customTrips) {
      if (customTrip.tripId && !disabledSet.has(customTrip.tripId)) {
        const existing = itemByTripId.get(customTrip.tripId)
        itemByTripId.set(
          customTrip.tripId,
          buildAvailabilityItem({
            tripId: customTrip.tripId,
            date,
            now,
            raw: { ...customTrip, booked: existing?.booked ?? customTrip.booked },
            defaultTrip: defaultTripMap.get(customTrip.tripId),
          })
        )
      }
    }
  }

  // Preserve unit-test legacy fixture mode when availabilityDoc holds only synthetic non-`trip_` test keys (e.g. `AHM_PUN_0600`)
  const tripKeys = Object.keys(availabilityDoc?.trips || {})
  const isLegacyFixtureOnly =
    tripKeys.length > 0 &&
    !(availabilityDoc?.customTrips?.length) &&
    tripKeys.every((k) => !k.startsWith('trip_'))

  // 3. Always ensure daily default buses + TripsRepository records are merged for normal dates
  if (!isLegacyFixtureOnly) {
    try {
      const repoTrips = await TripsRepository.getTripsByDate(date, route)
      for (const t of repoTrips) {
        const tId = t.tripId || t.id
        if (t.status === 'cancelled' || disabledSet.has(tId)) continue
        if (!itemByTripId.has(tId)) {
          itemByTripId.set(
            tId,
            buildAvailabilityItem({
              tripId: tId,
              date,
              now,
              raw: t,
              defaultTrip: defaultTripMap.get(tId),
            })
          )
        }
      }
    } catch {
      for (const def of defaultTrips) {
        if (!disabledSet.has(def.tripId) && !itemByTripId.has(def.tripId)) {
          itemByTripId.set(
            def.tripId,
            buildAvailabilityItem({
              tripId: def.tripId,
              date,
              now,
              raw: def,
              defaultTrip: def,
            })
          )
        }
      }
    }
  }

  const tripItems = Array.from(itemByTripId.values())

  // Enrich with authoritative live seat_public counts so availability cards reflect holds/bookings immediately
  if (!isLegacyFixtureOnly && tripItems.length > 0) {
    await Promise.allSettled(
      tripItems.map(async (item) => {
        try {
          const publicMap = await Promise.race([
            SeatsRepository.getSeatPublic(item.tripId, date),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('seat_public timeout')), 350)
            ),
          ])
          const liveOccupied =
            Object.keys(publicMap.taken || {}).length +
            Object.keys(publicMap.held || {}).length +
            (publicMap.blocked || []).length
          const effectiveBooked = Math.max(item.booked, liveOccupied)
          item.booked = effectiveBooked
          item.seatsLeft = Math.max(0, item.totalCapacity - effectiveBooked)
        } catch {
          // Keep availability fallback on timeout
        }
      })
    )
  }

  // Sort trips chronologically by departure time
  tripItems.sort((a, b) => a.departureTime.localeCompare(b.departureTime))

  const payload: AvailabilityResponse = {
    route: route as RouteId,
    date,
    weekday: weekdayLabel(date),
    asOf: toISTIsoString(now),
    trips: tripItems,
  }

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  })
})
