import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { TripsRepository, type TripDocument } from '@/lib/data/trips.repo'
import {
  createDriverToken,
  evaluateDriverAccessWindow,
  type DriverWindowEvaluation,
} from '@/lib/driver/driver-token'
import { getNextDate, todayIST } from '@/lib/time/ist'

export interface DriverAuthorizationRecord {
  id: string
  phone: string
  driverName: string
  routeId: RouteId | 'ALL'
  departureTime: string // 'ANY' or 'HH:mm'
  busNumber: string
  travelDate: string // '' = Daily recurring automatic; YYYY-MM-DD = date-specific
  active: boolean
  createdAt: string
  updatedAt: string
}

export interface UpsertDriverAuthInput {
  phone: string
  driverName?: string
  routeId?: RouteId | 'ALL'
  departureTime?: string
  busNumber?: string
  travelDate?: string
  active?: boolean
}

export type ResolvedDriverAccess =
  | { authorized: false }
  | {
      authorized: true
      phone: string
      driverName: string
      status: 'ACTIVE' | 'TOO_EARLY' | 'NO_TRIPS'
      driverToken: string | null
      tripInfo: {
        tripId: string
        routeId: RouteId
        routeName: string
        origin: string
        destination: string
        travelDate: string
        departureTime: string
        busNumber: string
        driverName: string
      } | null
      window: DriverWindowEvaluation | null
      assignments: DriverAuthorizationRecord[]
    }

const COL_ROSTER = 'driver_authorizations'
const COL_DISPATCH_LINKS = 'driver_dispatch_links'
const memoryFallbackRoster = new Map<string, DriverAuthorizationRecord>()

export function normalizeDriverPhone(raw: string | undefined | null): string {
  const digits = String(raw || '').replace(/\D/g, '')
  if (digits.length < 10) return ''
  return digits.slice(-10)
}

function makeAuthorizationId(phone: string, routeId: string, departureTime: string): string {
  const safeDep = (departureTime || 'ANY').replace(/[^0-9A-Za-z]/g, '') || 'ANY'
  return `drv_${phone}_${routeId}_${safeDep}`
}

export class DriverRosterRepository {
  static async listAll(): Promise<DriverAuthorizationRecord[]> {
    firestoreMeter.recordRead(COL_ROSTER, 'all')
    try {
      const db = getAdminDb()
      const snap = await Promise.race([
        db.collection(COL_ROSTER).get(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 500)),
      ])
      const list: DriverAuthorizationRecord[] = []
      for (const doc of snap.docs) {
        const d = doc.data() as Partial<DriverAuthorizationRecord>
        const phone = normalizeDriverPhone(d.phone)
        if (!phone) continue
        list.push({
          id: doc.id,
          phone,
          driverName: String(d.driverName || ''),
          routeId: (d.routeId as RouteId | 'ALL') || 'ALL',
          departureTime: String(d.departureTime || 'ANY'),
          busNumber: String(d.busNumber || ''),
          travelDate: String(d.travelDate || ''),
          active: d.active !== false,
          createdAt: String(d.createdAt || ''),
          updatedAt: String(d.updatedAt || ''),
        })
      }
      return list.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    } catch {
      return Array.from(memoryFallbackRoster.values()).sort((a, b) =>
        (b.updatedAt || '').localeCompare(a.updatedAt || '')
      )
    }
  }

  static async upsertAuthorization(
    input: UpsertDriverAuthInput
  ): Promise<DriverAuthorizationRecord> {
    const phone = normalizeDriverPhone(input.phone)
    if (!phone) {
      throw new Error('A valid 10-digit driver mobile number is required.')
    }
    const routeId: RouteId | 'ALL' =
      input.routeId && (input.routeId === 'ALL' || input.routeId in ROUTES)
        ? input.routeId
        : 'ALL'
    const departureTime =
      input.departureTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.departureTime)
        ? input.departureTime
        : 'ANY'
    const now = new Date().toISOString()
    const id = makeAuthorizationId(phone, routeId, departureTime)

    const existing = memoryFallbackRoster.get(id)
    const record: DriverAuthorizationRecord = {
      id,
      phone,
      driverName: (input.driverName || '').trim(),
      routeId,
      departureTime,
      busNumber: (input.busNumber || '').trim(),
      travelDate:
        input.travelDate && /^\d{4}-\d{2}-\d{2}$/.test(input.travelDate)
          ? input.travelDate
          : '',
      active: input.active !== false,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    }

    memoryFallbackRoster.set(id, record)
    firestoreMeter.recordWrite(COL_ROSTER, id)
    try {
      const db = getAdminDb()
      await Promise.race([
        db.collection(COL_ROSTER).doc(id).set(record, { merge: true }),
        new Promise<void>((resolve) => setTimeout(resolve, 450)),
      ])
    } catch {}
    return record
  }

  static async removeAuthorization(id: string): Promise<void> {
    memoryFallbackRoster.delete(id)
    firestoreMeter.recordWrite(COL_ROSTER, id)
    try {
      const db = getAdminDb()
      await Promise.race([
        db.collection(COL_ROSTER).doc(id).delete(),
        new Promise<void>((resolve) => setTimeout(resolve, 450)),
      ])
    } catch {}
  }

  static resetMemoryForTests(): void {
    memoryFallbackRoster.clear()
  }

  static async findMatchingAssignments(phoneRaw: string): Promise<DriverAuthorizationRecord[]> {
    const phone = normalizeDriverPhone(phoneRaw)
    if (!phone) return []

    const roster = await this.listAll()
    const matches = roster.filter((r) => r.phone === phone && r.active)

    // Also inspect admin dispatch links that stored driverPhone directly
    try {
      const db = getAdminDb()
      const snap = await Promise.race([
        db.collection(COL_DISPATCH_LINKS).get(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 400)),
      ])
      for (const doc of snap.docs) {
        const d = doc.data() as Record<string, any>
        const linkPhone = normalizeDriverPhone(d.driverPhone)
        if (linkPhone !== phone) continue
        const routeId = (d.routeId in ROUTES ? d.routeId : 'ALL') as RouteId | 'ALL'
        const dep = typeof d.departureTime === 'string' ? d.departureTime : 'ANY'
        const synthId = `dispatch_${doc.id}`
        if (!matches.some((m) => m.routeId === routeId && m.departureTime === dep)) {
          matches.push({
            id: synthId,
            phone,
            driverName: String(d.driverName || ''),
            routeId,
            departureTime: dep,
            busNumber: String(d.busNumber || ''),
            travelDate: typeof d.travelDate === 'string' ? d.travelDate : '',
            active: true,
            createdAt: String(d.updatedAt || ''),
            updatedAt: String(d.updatedAt || ''),
          })
        }
      }
    } catch {}

    return matches
  }

  static async resolveDriverTripForPhone(
    phoneRaw: string,
    now: Date = new Date()
  ): Promise<ResolvedDriverAccess> {
    const phone = normalizeDriverPhone(phoneRaw)
    if (!phone) return { authorized: false }

    const assignments = await this.findMatchingAssignments(phone)
    if (assignments.length === 0) {
      return { authorized: false }
    }

    const driverName = assignments.find((a) => a.driverName)?.driverName || 'Assigned Driver'
    const today = todayIST(now)
    const tomorrow = getNextDate(today, 1)

    const [todayTrips, tomorrowTrips] = await Promise.all([
      TripsRepository.getTripsByDate(today).catch(() => [] as TripDocument[]),
      TripsRepository.getTripsByDate(tomorrow).catch(() => [] as TripDocument[]),
    ])

    const allTrips = [...todayTrips, ...tomorrowTrips]
    const candidates: Array<{
      trip: TripDocument
      assignment: DriverAuthorizationRecord
      window: DriverWindowEvaluation
    }> = []

    for (const trip of allTrips) {
      if (trip.status === 'cancelled') continue
      for (const assignment of assignments) {
        if (assignment.travelDate && assignment.travelDate !== trip.travelDate) continue
        if (assignment.routeId !== 'ALL' && assignment.routeId !== trip.routeId) continue
        if (
          assignment.departureTime !== 'ANY' &&
          assignment.departureTime !== trip.departureTime
        ) {
          continue
        }
        const routeId = (trip.routeId in ROUTES ? trip.routeId : 'AHM_PUN') as RouteId
        const windowInfo = evaluateDriverAccessWindow(
          {
            travelDate: trip.travelDate,
            departureTime: trip.departureTime,
            adminPreview: false,
          },
          now
        )
        if (windowInfo.status !== 'EXPIRED') {
          candidates.push({
            trip: { ...trip, routeId },
            assignment,
            window: windowInfo,
          })
        }
        break
      }
    }

    // Sort active trips: upcoming active trips (soonest first) ahead of already-departed trips (most recent first)
    const nowMs = now.getTime()
    const activeMatch = candidates
      .filter((c) => c.window.status === 'ACTIVE')
      .sort((a, b) => {
        const aUpcoming = a.window.departureMs >= nowMs
        const bUpcoming = b.window.departureMs >= nowMs
        if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
        if (aUpcoming) return a.window.departureMs - b.window.departureMs
        return b.window.departureMs - a.window.departureMs
      })[0]

    const upcomingMatch = candidates
      .filter((c) => c.window.status === 'TOO_EARLY')
      .sort((a, b) => a.window.opensAtMs - b.window.opensAtMs)[0]

    const chosen = activeMatch || upcomingMatch
    if (!chosen) {
      return {
        authorized: true,
        phone,
        driverName,
        status: 'NO_TRIPS',
        driverToken: null,
        tripInfo: null,
        window: null,
        assignments,
      }
    }

    const rId = chosen.trip.routeId as RouteId
    const routeCfg = ROUTES[rId]
    const effectiveBus = chosen.assignment.busNumber || chosen.trip.busNumber || 'MH 16 DP 4951'
    const driverToken = createDriverToken({
      tripId: chosen.trip.tripId,
      routeId: rId,
      travelDate: chosen.trip.travelDate,
      departureTime: chosen.trip.departureTime,
      busNumber: effectiveBus,
      driverName,
      driverPhone: phone,
      adminPreview: false,
    })

    return {
      authorized: true,
      phone,
      driverName,
      status: chosen.window.status === 'ACTIVE' ? 'ACTIVE' : 'TOO_EARLY',
      driverToken,
      tripInfo: {
        tripId: chosen.trip.tripId,
        routeId: rId,
        routeName: routeCfg?.name || rId,
        origin: routeCfg?.origin || 'Ahilyanagar',
        destination: routeCfg?.destination || 'Pune',
        travelDate: chosen.trip.travelDate,
        departureTime: chosen.trip.departureTime,
        busNumber: effectiveBus,
        driverName,
      },
      window: chosen.window,
      assignments,
    }
  }
}
