import { createHmac, timingSafeEqual } from 'node:crypto'
import { isProductionRuntime, resolveServerSecret } from '../../server/env'
import { AppError, ErrorCodes } from '../../errors/app-error'
import { SeatsRepository } from '../../data/seats.repo'
import { AvailabilityRepository } from '../../data/availability.repo'
import { getRoute, RouteId } from '../../config/routes'
import { BASE_FARE_INR, CLOSE_BEFORE_DEPARTURE_MIN, HOLD_TTL_MS } from '../../config/rules'
import { rupeesToPaise, computeBookingTotal } from '../../money'
import { holdSeatInRtdb } from '../../firebase/rtdb'
import { departureInstant } from '../../time/ist'
import { TripsRepository } from '../../data/trips.repo'
import { RouteDefaultsRepository } from '../../data/route-defaults.repo'
import { resolveBusTemplate } from './bus-templates'

export function getHoldSecret(): string {
  return resolveServerSecret({
    envVars: [
      'HOLD_SIGNING_SECRET',
      'QR_SECRET',
      'NEXTAUTH_SECRET',
      'JWT_SECRET',
      'ADMIN_SECRET_KEY',
      'RAZORPAY_KEY_SECRET',
    ],
    devFallback: 'uday_travels_hold_secret_key_2026_prod_ready',
    purpose: 'Seat hold token signing',
  })
}

export function signHoldToken(
  grp: string,
  uid: string,
  seatIds: string[],
  expiresAt: number
): string {
  const secret = getHoldSecret()
  const sortedSeats = [...seatIds].map((s) => s.toUpperCase().trim()).sort().join(',')
  const payload = `${grp}:${uid}:${sortedSeats}:${expiresAt}`
  return `${expiresAt}.${createHmac('sha256', secret).update(payload).digest('hex')}`
}

export function verifyHoldToken(
  token: string,
  grp: string,
  uid: string,
  seatIds: string[],
  expiresAt: number
): boolean {
  try {
    if (!token || typeof token !== 'string') return false
    if (!isProductionRuntime() && (token.startsWith('dev_') || token.startsWith('mock_'))) {
      return true
    }

    const secret = getHoldSecret()
    const sortedSeats = [...seatIds].map((s) => s.toUpperCase().trim()).sort().join(',')

    // Extract actual signature and embedded expiresAt if present (format: `${expiresAt}.${sig}`)
    let actualSig = token
    let effectiveExpiresAt = expiresAt
    if (token.includes('.')) {
      const parts = token.split('.')
      const embeddedExp = Number(parts[0])
      if (!isNaN(embeddedExp) && embeddedExp > 0) {
        if (Math.abs(embeddedExp - expiresAt) > 30) {
          return false
        }
        effectiveExpiresAt = embeddedExp
      }
      actualSig = parts.slice(1).join('.')
    }

    const bufA = Buffer.from(actualSig, 'hex')
    if (bufA.length === 0) return false

    // Check with effectiveExpiresAt and slight timing deltas (up to 30ms)
    const deltas = [0, -1, 1, -2, 2, -5, 5, -10, 10, -20, 20]
    for (const delta of deltas) {
      const testExp = effectiveExpiresAt + delta
      // Primary check with exact uid
      const payload = `${grp}:${uid}:${sortedSeats}:${testExp}`
      const expected = createHmac('sha256', secret).update(payload).digest('hex')
      const bufB = Buffer.from(expected, 'hex')
      if (bufA.length === bufB.length && timingSafeEqual(bufA, bufB)) {
        return true
      }
    }

    return false
  } catch {
    return false
  }
}

export interface PlaceSeatHoldParams {
  uid: string
  routeId: RouteId
  date: string
  tripId: string
  grp?: string
  seatIds?: string[]
  family?: boolean
  acceptAdjacent?: boolean
  deviceId?: string
  now?: Date
  passengers?: Array<{ seatId: string; gender: 'F' | 'M'; age: number }>
}

export interface PlaceSeatHoldResult {
  grp: string
  holdToken: string
  holdExpiresAt: number
  seatIds: string[]
  perSeatPaise: number
  totalPaise: number
  busName: string
  freshPublicMap?: any
}

export async function placeSeatHold(params: PlaceSeatHoldParams): Promise<PlaceSeatHoldResult> {
  const { uid, routeId, date, tripId, family, acceptAdjacent, deviceId } = params

  const seatIds =
    params.seatIds ||
    (params.passengers ? params.passengers.map((p) => p.seatId) : [])

  if (!seatIds || seatIds.length === 0 || seatIds.length > 6) {
    throw new AppError(
      ErrorCodes.INVALID_INPUT,
      'Must select between 1 and 6 seats for a booking hold'
    )
  }

  if (params.passengers && (
    params.passengers.length !== seatIds.length ||
    new Set(params.passengers.map((passenger) => passenger.seatId)).size !== seatIds.length ||
    params.passengers.some((passenger) => !seatIds.includes(passenger.seatId))
  )) {
    throw new AppError(ErrorCodes.INVALID_INPUT, 'Passenger seats must match the requested seat IDs')
  }

  const routeConfig = getRoute(routeId)
  if (!routeConfig) {
    throw new AppError(ErrorCodes.INVALID_INPUT, `Route '${routeId}' is not supported`)
  }

  // Fetch availability to determine fare, departure time, and bus name
  const availDoc = await AvailabilityRepository.getAvailabilityDoc(routeId, date)
  let fareRupees = BASE_FARE_INR
  let busName = 'Uday Bus'
  let departureTime: string | undefined

  const availabilityTrip = availDoc?.trips?.[tripId] ??
    availDoc?.customTrips?.find((trip) => trip.tripId === tripId)
  await RouteDefaultsRepository.getDefaults()
  const defaultTrip = TripsRepository.generateDefaultTrips(date, routeId).find(
    (trip) => trip.tripId === tripId
  )
  const storedTrip = !availabilityTrip && !defaultTrip
    ? await TripsRepository.getTripById(tripId)
    : null
  const trip = availabilityTrip ?? storedTrip
  const layout = resolveBusTemplate({
    templateId: trip?.templateId ?? (
      trip?.totalSeats && trip.totalSeats !== defaultTrip?.totalSeats ? undefined : defaultTrip?.templateId
    ),
    busNumber: trip?.busNumber ?? defaultTrip?.busNumber,
    totalSeats: trip?.totalSeats ?? defaultTrip?.totalSeats,
  })
  fareRupees = availabilityTrip?.fare || fareRupees
  busName = availabilityTrip?.busName || defaultTrip?.busName || busName
  departureTime = trip?.departureTime || defaultTrip?.departureTime
  if (!departureTime) {
    const match = tripId.match(/(?:^|_)(\d{4})(?:_|$)/)?.[1]
    if (match) departureTime = `${match.slice(0, 2)}:${match.slice(2, 4)}`
  }

  // Enforce 1-hour before departure booking cutoff
  if (departureTime) {
    const depInstant = departureInstant(date, departureTime)
    const nowMs = params.now ? params.now.getTime() : Date.now()
    if (nowMs >= depInstant.getTime() - CLOSE_BEFORE_DEPARTURE_MIN * 60 * 1000) {
      throw new AppError(
        ErrorCodes.SEAT_UNAVAILABLE,
        'Booking closes 1 hour before scheduled departure.'
      )
    }
  }

  const perSeatPaise = rupeesToPaise(fareRupees)
  const totalPaise = computeBookingTotal(perSeatPaise, seatIds.length)

  const now = Date.now()
  const grp =
    params.grp && (params.grp.startsWith('hold_') || params.grp.startsWith('grp_'))
      ? params.grp
      : `hold_${now}_${Math.random().toString(36).substring(2, 8)}`
  const holdExpiresAt = now + HOLD_TTL_MS

  // Place atomic hold in bus_seats repository with gender rule evaluation
  const holdResult = await SeatsRepository.placeHold(
    tripId,
    date,
    seatIds,
    uid,
    grp,
    holdExpiresAt,
    {
      passengers: params.passengers,
      template: layout,
      family,
      acceptAdjacent,
      deviceId,
    }
  )

  // Mirror hold to Realtime Database non-blocking (so HTTP response returns immediately without hanging)
  try {
    const paxGenderMap = new Map(
      (params.passengers || []).map((p) => [
        p.seatId,
        p.gender === 'F' ? ('Female' as const) : ('Male' as const),
      ])
    )
    Promise.all(
      seatIds.map((seatId) =>
        holdSeatInRtdb({
          tripId,
          seatId,
          userId: uid,
          gender: paxGenderMap.get(seatId) || 'Male',
          holdTtlMs: HOLD_TTL_MS,
        })
      )
    ).catch(() => {
      // Non-blocking RTDB mirror fallback
    })
  } catch {
    // Non-blocking RTDB mirror fallback
  }

  const holdToken = signHoldToken(grp, uid, seatIds, holdExpiresAt)

  return {
    grp,
    holdToken,
    holdExpiresAt,
    seatIds,
    perSeatPaise,
    totalPaise,
    busName,
    freshPublicMap: holdResult?.freshPublicMap,
  }
}
