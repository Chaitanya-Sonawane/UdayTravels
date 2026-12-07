import { createHmac, timingSafeEqual } from 'node:crypto'
import { RouteId } from '@/lib/config/routes'
import { departureInstant, toISTIsoString } from '@/lib/time/ist'
import { formatTime12h } from '@/lib/time/cancellation-format'
import { resolveServerSecret } from '@/lib/server/env'

export interface DriverDispatchPayload {
  tripId: string
  routeId: RouteId
  travelDate: string
  departureTime: string
  busNumber: string
  driverName?: string
  driverPhone?: string
  adminPreview?: boolean
  issuedAt: number
}

export type DriverWindowStatus = 'ACTIVE' | 'TOO_EARLY' | 'EXPIRED'

export interface DriverWindowEvaluation {
  status: DriverWindowStatus
  effectiveUnlocked: boolean
  opensAtIso: string
  departureIso: string
  closesAtIso: string
  opensAtMs: number
  departureMs: number
  minutesUntilOpen: number
  unlockTimeLabel: string
  departureTimeLabel: string
}

const DRIVER_UNLOCK_LEAD_MS = 60 * 60 * 1000 // 1 hour before trip departure
const DRIVER_LINK_POST_TRIP_MS = 12 * 60 * 60 * 1000 // stays valid for 12h after departure

function getSigningKey(): string {
  const secret = resolveServerSecret({
    envVars: ['DRIVER_SECRET', 'ADMIN_SECRET_KEY'],
    devFallback: 'uday_admin_secret_2026',
    purpose: 'Driver dispatch token signing',
  })
  return createHmac('sha256', secret).update('uday-driver-dispatch-v1').digest('hex')
}

function signData(encodedPayload: string): string {
  return createHmac('sha256', getSigningKey()).update(encodedPayload).digest('base64url')
}

export function createDriverToken(
  input: Omit<DriverDispatchPayload, 'issuedAt'> & { issuedAt?: number }
): string {
  const payload: DriverDispatchPayload = {
    tripId: input.tripId,
    routeId: input.routeId,
    travelDate: input.travelDate,
    departureTime: input.departureTime,
    busNumber: input.busNumber,
    driverName: input.driverName?.trim() || undefined,
    driverPhone: input.driverPhone?.trim() || undefined,
    adminPreview: Boolean(input.adminPreview),
    issuedAt: input.issuedAt ?? Date.now(),
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = signData(encoded)
  return `${encoded}.${sig}`
}

export function verifyDriverToken(token: string | null | undefined): DriverDispatchPayload | null {
  if (!token || typeof token !== 'string') return null
  const parts = token.trim().split('.')
  if (parts.length !== 2) return null

  const [encoded, providedSig] = parts
  if (!encoded || !providedSig) return null

  const expectedSig = signData(encoded)
  try {
    const a = Buffer.from(providedSig, 'utf8')
    const b = Buffer.from(expectedSig, 'utf8')
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return null
    }
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DriverDispatchPayload
    if (!decoded.tripId || !decoded.routeId || !decoded.travelDate || !decoded.departureTime) {
      return null
    }
    return decoded
  } catch {
    return null
  }
}

export function evaluateDriverAccessWindow(
  payload: Pick<DriverDispatchPayload, 'travelDate' | 'departureTime' | 'adminPreview'>,
  now: Date = new Date()
): DriverWindowEvaluation {
  const depInstant = departureInstant(payload.travelDate, payload.departureTime)
  const opensAt = new Date(depInstant.getTime() - DRIVER_UNLOCK_LEAD_MS)
  const closesAt = new Date(depInstant.getTime() + DRIVER_LINK_POST_TRIP_MS)

  const nowMs = now.getTime()
  const opensAtMs = opensAt.getTime()
  const departureMs = depInstant.getTime()
  const closesAtMs = closesAt.getTime()

  let status: DriverWindowStatus = 'ACTIVE'
  if (nowMs < opensAtMs) {
    status = 'TOO_EARLY'
  } else if (nowMs > closesAtMs) {
    status = 'EXPIRED'
  }

  const minutesUntilOpen = Math.max(0, Math.ceil((opensAtMs - nowMs) / (60 * 1000)))
  const effectiveUnlocked = status === 'ACTIVE' || Boolean(payload.adminPreview && status !== 'EXPIRED')

  const opensIso = toISTIsoString(opensAt)
  const opensHhmm = opensIso.slice(11, 16)

  return {
    status,
    effectiveUnlocked,
    opensAtIso: opensIso,
    departureIso: toISTIsoString(depInstant),
    closesAtIso: toISTIsoString(closesAt),
    opensAtMs,
    departureMs,
    minutesUntilOpen,
    unlockTimeLabel: formatTime12h(opensHhmm, payload.travelDate),
    departureTimeLabel: formatTime12h(payload.departureTime, payload.travelDate),
  }
}
