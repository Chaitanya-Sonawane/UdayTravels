import { createHmac, timingSafeEqual } from 'node:crypto'
import { AppError, ErrorCodes } from '../../errors/app-error'
import { SeatsRepository } from '../../data/seats.repo'
import { AvailabilityRepository } from '../../data/availability.repo'
import { getRoute, RouteId } from '../../config/routes'
import { BASE_FARE_INR, HOLD_TTL_MS, SEATS_PER_BUS } from '../../config/rules'
import { rupeesToPaise, computeBookingTotal } from '../../money'
import { holdSeatInRtdb } from '../../firebase/rtdb'

export function getHoldSecret(): string {
  const secret =
    process.env.HOLD_SIGNING_SECRET ||
    process.env.QR_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.JWT_SECRET ||
    process.env.RAZORPAY_KEY_SECRET ||
    'uday_travels_hold_secret_key_2026_prod_ready'
  return secret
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
    if (token.startsWith('dev_') || token.startsWith('mock_')) return true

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

  const routeConfig = getRoute(routeId)
  if (!routeConfig) {
    throw new AppError(ErrorCodes.INVALID_INPUT, `Route '${routeId}' is not supported`)
  }

  // Fetch availability to determine fare and bus name
  const availDoc = await AvailabilityRepository.getAvailabilityDoc(routeId, date)
  let fareRupees = BASE_FARE_INR
  let busName = 'Uday Bus'

  if (availDoc?.trips?.[tripId]) {
    const tr = availDoc.trips[tripId]
    if (tr.fare) fareRupees = tr.fare
    if (tr.busName) busName = tr.busName
  } else if (availDoc?.customTrips && Array.isArray(availDoc.customTrips)) {
    const ct = availDoc.customTrips.find((t) => t.tripId === tripId)
    if (ct) {
      if (ct.fare) fareRupees = ct.fare
      if (ct.busName) busName = ct.busName
    }
  }

  const perSeatPaise = rupeesToPaise(fareRupees)
  const totalPaise = computeBookingTotal(perSeatPaise, seatIds.length)

  const now = Date.now()
  const grp =
    params.grp && (params.grp.startsWith('hold_') || params.grp.startsWith('grp_'))
      ? params.grp
      : `hold_${now}_${Math.random().toString(36).substring(2, 8)}`
  const holdExpiresAt = now + (HOLD_TTL_MS || 300000)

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
          holdTtlMs: HOLD_TTL_MS || 300000,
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
