import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { TripsRepository } from '@/lib/data/trips.repo'
import { ROUTES } from '@/lib/config/routes'
import {
  HIRE_FLEET_BUSES,
  HIRE_BUS_CAPACITIES,
  getDatesInRange,
  type HireBusSeater,
  type HireFleetBus,
} from './constants'
import type { BusBlockDoc } from './schema'

export interface BusConflictItem {
  date: string
  kind: 'hire' | 'manual' | 'route'
  label: string
  hireRequestId?: string | null
  tripId?: string | null
}

export interface FleetBusAvailabilityItem {
  bus: HireFleetBus
  available: boolean
  isLargerThanRequested: boolean
  blockedDates: string[]
  conflicts: BusConflictItem[]
}

export interface FleetAvailabilityResult {
  dates: string[]
  availableBusTypes: HireBusSeater[]
  buses: FleetBusAvailabilityItem[]
}

function normalizeBusNumberKey(busNo?: string | null): string {
  return String(busNo || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim()
}

function doesTripMatchFleetBus(trip: { busId?: string; busNumber?: string }, bus: HireFleetBus): boolean {
  if (trip.busId && trip.busId === bus.busId) return true
  const num = normalizeBusNumberKey(trip.busNumber)
  if (!num) return false
  return bus.displayAliases.some((alias) => normalizeBusNumberKey(alias) === num)
}

/**
 * Resolves active scheduled route trips for the requested dates without scanning bookings.
 */
export async function getScheduledRouteConflictsByDate(
  dates: string[]
): Promise<Map<string, Map<string, BusConflictItem[]>>> {
  const db = getAdminDb()
  const result = new Map<string, Map<string, BusConflictItem[]>>()
  if (dates.length === 0) return result

  const routeIds = Object.keys(ROUTES)
  const availRefs = dates.flatMap((date) =>
    routeIds.map((routeId) => db.collection('availability').doc(`${routeId}_${date}`))
  )

  const disabledMap = new Map<string, Set<string>>()
  const customByDate = new Map<string, any[]>()

  if (availRefs.length > 0) {
    firestoreMeter.recordRead('availability', `hire_check_${dates[0]}_${dates.length}`)
    try {
      const snaps = await Promise.race([
        db.getAll(...availRefs),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timeout')), 600)),
      ])
      snaps.forEach((snap, idx) => {
        if (!snap.exists) return
        const data = snap.data() as any
        const dateIdx = Math.floor(idx / routeIds.length)
        const routeId = routeIds[idx % routeIds.length]!
        const date = dates[dateIdx]!
        const key = `${routeId}_${date}`
        disabledMap.set(key, new Set(Array.isArray(data?.disabledTripIds) ? data.disabledTripIds : []))
        if (Array.isArray(data?.customTrips)) {
          const list = customByDate.get(date) || []
          customByDate.set(
            date,
            list.concat(data.customTrips.map((ct: any) => ({ ...ct, routeId: ct.routeId || routeId })))
          )
        }
        if (data?.trips && typeof data.trips === 'object') {
          for (const [tripId, tVal] of Object.entries<any>(data.trips)) {
            if (tVal?.status === 'cancelled') {
              const s = disabledMap.get(key) || new Set<string>()
              s.add(tripId)
              disabledMap.set(key, s)
            }
          }
        }
      })
    } catch {
      // Fall back safely to base trip schedule when offline/timeout
    }
  }

  await Promise.all(
    dates.map(async (date) => {
      const dateMap = new Map<string, BusConflictItem[]>()
      const trips = await TripsRepository.getTripsByDate(date)
      const customTrips = customByDate.get(date) || []
      const mergedTrips = [...trips]

      for (const ct of customTrips) {
        if (ct?.tripId && !mergedTrips.some((t) => t.tripId === ct.tripId)) {
          mergedTrips.push(ct)
        }
      }

      for (const trip of mergedTrips) {
        if (!trip || trip.status === 'cancelled') continue
        const routeKey = `${trip.routeId}_${date}`
        const disabled = disabledMap.get(routeKey)
        if (disabled?.has(trip.tripId)) continue

        for (const bus of HIRE_FLEET_BUSES) {
          if (doesTripMatchFleetBus(trip, bus)) {
            const arr = dateMap.get(bus.busId) || []
            arr.push({
              date,
              kind: 'route',
              label: `Scheduled route ${trip.routeId} (${trip.departureTime})`,
              tripId: trip.tripId,
            })
            dateMap.set(bus.busId, arr)
          }
        }
      }

      result.set(date, dateMap)
    })
  )

  return result
}

/**
 * Checks fleet availability using point lookups on `busBlocks/{busId}_{YYYY-MM-DD}`
 * plus active daily route trip schedules. Zero scan of `bookings`.
 */
export async function checkFleetAvailability(
  startDate: string,
  returnDate?: string | null,
  options?: {
    ignoreHireRequestId?: string | null
    requiredBusType?: HireBusSeater
  }
): Promise<FleetAvailabilityResult> {
  const dates = getDatesInRange(startDate, returnDate || startDate)
  if (dates.length === 0) {
    return {
      dates: [],
      availableBusTypes: [],
      buses: HIRE_FLEET_BUSES.map((bus) => ({
        bus,
        available: false,
        isLargerThanRequested: Boolean(options?.requiredBusType && bus.capacity > options.requiredBusType),
        blockedDates: [],
        conflicts: [],
      })),
    }
  }

  const db = getAdminDb()
  const blockRefs = HIRE_FLEET_BUSES.flatMap((bus) =>
    dates.map((date) => db.collection('busBlocks').doc(`${bus.busId}_${date}`))
  )

  const blockByKey = new Map<string, BusBlockDoc>()
  if (blockRefs.length > 0) {
    firestoreMeter.recordRead('busBlocks', `check_${dates[0]}_${dates.length}`)
    const snaps = await db.getAll(...blockRefs)
    for (const snap of snaps) {
      if (snap.exists) {
        const data = snap.data() as BusBlockDoc
        blockByKey.set(snap.id, data)
      }
    }
  }

  const routeConflicts = await getScheduledRouteConflictsByDate(dates)

  const buses: FleetBusAvailabilityItem[] = HIRE_FLEET_BUSES.map((bus) => {
    const conflicts: BusConflictItem[] = []
    const blockedSet = new Set<string>()

    for (const date of dates) {
      const block = blockByKey.get(`${bus.busId}_${date}`)
      if (block) {
        if (options?.ignoreHireRequestId && block.hireRequestId === options.ignoreHireRequestId) {
          // Same hire request being rescheduled/updated does not self-block
        } else {
          blockedSet.add(date)
          conflicts.push({
            date,
            kind: block.type === 'manual' ? 'manual' : 'hire',
            label:
              block.type === 'manual'
                ? `Manual block${block.reason ? `: ${block.reason}` : ''}`
                : `Assigned to hire ${block.hireRequestId || ''}`.trim(),
            hireRequestId: block.hireRequestId,
          })
        }
      }

      const dayRouteConflicts = routeConflicts.get(date)?.get(bus.busId) || []
      for (const rc of dayRouteConflicts) {
        blockedSet.add(date)
        conflicts.push(rc)
      }
    }

    return {
      bus,
      available: blockedSet.size === 0,
      isLargerThanRequested: Boolean(
        options?.requiredBusType && bus.capacity > options.requiredBusType
      ),
      blockedDates: Array.from(blockedSet).sort(),
      conflicts,
    }
  })

  const availableBusTypes = HIRE_BUS_CAPACITIES.filter((cap) =>
    buses.some((item) => item.available && item.bus.capacity === cap)
  )

  return {
    dates,
    availableBusTypes,
    buses,
  }
}
