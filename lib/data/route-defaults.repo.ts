import { getAdminDb } from '../firebase/admin'
import { firestoreMeter } from '../firebase/meter'
import { BUS_TEMPLATES, type BusTemplateId } from '../domain/seats/bus-templates'
import { type RouteId } from '../config/routes'
import { todayIST } from '../time/ist'
import {
  BUILTIN_DEFAULT_ROUTES,
  type DefaultRouteConfig,
  type DefaultRouteKey,
} from './route-defaults.constants'

export {
  BUILTIN_DEFAULT_ROUTES,
  type DefaultRouteConfig,
  type DefaultRouteKey,
}

const BUILTIN_KEY_SET = new Set(BUILTIN_DEFAULT_ROUTES.map((r) => r.key))

const TEMPLATE_DEFAULTS: Record<
  BusTemplateId,
  { busId: string; busNumber: string; coachLabel: string; totalSeats: number }
> = {
  BUS_55: {
    busId: 'bus_mh16dp4951',
    busNumber: BUS_TEMPLATES.BUS_55.busNumber,
    coachLabel: '2+3 Coach (55 Seats)',
    totalSeats: BUS_TEMPLATES.BUS_55.capacity,
  },
  BUS_44: {
    busId: 'bus_mh16dv1003',
    busNumber: BUS_TEMPLATES.BUS_44.busNumber,
    coachLabel: '2+2 Coach (44 Seats)',
    totalSeats: BUS_TEMPLATES.BUS_44.capacity,
  },
  BUS_33: {
    busId: 'bus_mh16dp3951',
    busNumber: BUS_TEMPLATES.BUS_33.busNumber,
    coachLabel: '2+2 Coach (33 Seats)',
    totalSeats: BUS_TEMPLATES.BUS_33.capacity,
  },
}

let cachedDefaults: DefaultRouteConfig[] | null = null
let cachedDefaultsAt = 0
let inFlightDefaultsPromise: Promise<DefaultRouteConfig[]> | null = null
const DEFAULTS_CACHE_TTL_MS = 15_000

function addMinutesHhMm(timeStr: string, minutesToAdd = 195): string {
  const [hStr, mStr] = timeStr.split(':')
  const h = parseInt(hStr || '0', 10)
  const m = parseInt(mStr || '0', 10)
  const total = (((h * 60 + m + minutesToAdd) % (24 * 60)) + 24 * 60) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function hydrateEntry(
  raw: Partial<DefaultRouteConfig>,
  fallbackTemplate: BusTemplateId = 'BUS_55'
): DefaultRouteConfig {
  const tplId: BusTemplateId =
    raw.templateId === 'BUS_55' || raw.templateId === 'BUS_44' || raw.templateId === 'BUS_33'
      ? raw.templateId
      : fallbackTemplate
  const tplMeta = TEMPLATE_DEFAULTS[tplId]
  const routeId: RouteId = raw.routeId === 'PUN_AHM' ? 'PUN_AHM' : 'AHM_PUN'
  const depTime = raw.departureTime || '06:00'
  return {
    key: raw.key || `${routeId}_${depTime.replace(':', '')}`,
    routeId,
    departureTime: depTime,
    arrivalTime: raw.arrivalTime || addMinutesHhMm(depTime, 195),
    fare: typeof raw.fare === 'number' && raw.fare >= 50 ? raw.fare : 200,
    templateId: tplId,
    busId: raw.busId || tplMeta.busId,
    busNumber: raw.busNumber || tplMeta.busNumber,
    busName: raw.busName || 'Uday Bus',
    coachLabel: tplMeta.coachLabel,
    totalSeats: tplMeta.totalSeats,
    active: typeof raw.active === 'boolean' ? raw.active : true,
    isCustom: Boolean(raw.isCustom && !BUILTIN_KEY_SET.has(raw.key || '')),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  }
}

export class RouteDefaultsRepository {
  private static collectionName = 'settings'
  private static docId = 'route_defaults'

  static resetCache(): void {
    cachedDefaults = null
    cachedDefaultsAt = 0
    inFlightDefaultsPromise = null
  }

  static getDefaultsSync(): DefaultRouteConfig[] {
    if (cachedDefaults && cachedDefaults.length > 0) {
      return cachedDefaults.map((r) => ({ ...r }))
    }
    return BUILTIN_DEFAULT_ROUTES.map((r) => ({ ...r }))
  }

  static async getDefaults(): Promise<DefaultRouteConfig[]> {
    const isTest = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test')
    const now = Date.now()
    if (!isTest && cachedDefaults && now - cachedDefaultsAt < DEFAULTS_CACHE_TTL_MS) {
      return cachedDefaults.map((r) => ({ ...r }))
    }
    if (!isTest && inFlightDefaultsPromise) {
      return inFlightDefaultsPromise.then((list) => list.map((r) => ({ ...r })))
    }

    const load = (async (): Promise<DefaultRouteConfig[]> => {
      firestoreMeter.recordRead(this.collectionName, this.docId)
      try {
        const db = getAdminDb()
        const snap = await Promise.race([
          db.collection(this.collectionName).doc(this.docId).get(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Firestore timeout')), 450)
          ),
        ])

        const stored = snap.exists
          ? (snap.data()?.routes as Record<string, Partial<DefaultRouteConfig>> | undefined)
          : undefined

        const mergedBuiltins = BUILTIN_DEFAULT_ROUTES.map((base) => {
          const over = stored?.[base.key]
          if (!over) return { ...base }
          return hydrateEntry({ ...base, ...over, key: base.key, routeId: base.routeId, isCustom: false }, base.templateId)
        })

        const customEntries: DefaultRouteConfig[] = []
        if (stored) {
          for (const [k, raw] of Object.entries(stored)) {
            if (BUILTIN_KEY_SET.has(k) || !raw) continue
            customEntries.push(hydrateEntry({ ...raw, key: k, isCustom: true }))
          }
        }

        const combined = [...mergedBuiltins, ...customEntries].sort((a, b) => {
          if (a.routeId !== b.routeId) return a.routeId.localeCompare(b.routeId)
          return a.departureTime.localeCompare(b.departureTime)
        })

        cachedDefaults = combined
        cachedDefaultsAt = Date.now()
        return combined.map((r) => ({ ...r }))
      } catch {
        return this.getDefaultsSync()
      } finally {
        inFlightDefaultsPromise = null
      }
    })()

    if (!isTest) {
      inFlightDefaultsPromise = load
    }
    return load
  }

  private static async persistAll(routes: DefaultRouteConfig[], targetKey?: string): Promise<void> {
    const nowIso = new Date().toISOString()
    cachedDefaults = routes
    cachedDefaultsAt = Date.now()
    inFlightDefaultsPromise = null

    const db = getAdminDb()
    const routesMap: Record<string, DefaultRouteConfig> = {}
    for (const r of routes) {
      routesMap[r.key] = r
    }

    firestoreMeter.recordWrite(this.collectionName, this.docId)
    await db.collection(this.collectionName).doc(this.docId).set({
      routes: routesMap,
      updatedAt: nowIso,
    })

    // Propagate updated schedule settings to upcoming trip docs (`travelDate >= today`)
    const target = targetKey ? routes.find((r) => r.key === targetKey) : undefined
    if (target) {
      try {
        const today = todayIST()
        const snap = await db
          .collection('trips')
          .where('routeId', '==', target.routeId)
          .get()
        for (const doc of snap.docs) {
          const data = doc.data()
          const tripId = String(data.tripId || doc.id || '')
          const tDate = String(data.travelDate || '')
          if (tDate >= today && tripId.includes(target.key)) {
            const bookedCount = Array.isArray(data.bookedSeats) ? data.bookedSeats.length : 0
            await doc.ref.set(
              {
                departureTime: target.departureTime,
                arrivalTime: target.arrivalTime,
                fare: target.fare,
                templateId: target.templateId,
                busId: target.busId,
                busNumber: target.busNumber,
                coachLabel: target.coachLabel,
                totalSeats: target.totalSeats,
                availableSeats: Math.max(0, target.totalSeats - bookedCount),
                status: target.active ? 'active' : 'cancelled',
                updatedAt: nowIso,
              },
              { merge: true }
            )
          }
        }
      } catch {
        // Non-fatal propagation catch
      }
    }
  }

  static async updateDefaultRoute(input: {
    key: DefaultRouteKey
    fare?: number
    templateId?: BusTemplateId
    departureTime?: string
    arrivalTime?: string
    busNumber?: string
    active?: boolean
  }): Promise<DefaultRouteConfig[]> {
    const current = await this.getDefaults()
    const nowIso = new Date().toISOString()

    const updated = current.map((item) => {
      if (item.key !== input.key) return item
      const nextTpl: BusTemplateId = input.templateId || item.templateId
      const tplMeta = TEMPLATE_DEFAULTS[nextTpl]
      const patternChanged = input.templateId && input.templateId !== item.templateId
      const nextBusNumber =
        input.busNumber?.trim() || (patternChanged ? tplMeta.busNumber : item.busNumber)
      const nextDep = input.departureTime || item.departureTime
      const nextArr =
        input.arrivalTime ||
        (input.departureTime && input.departureTime !== item.departureTime
          ? addMinutesHhMm(input.departureTime, 195)
          : item.arrivalTime)

      return {
        ...item,
        departureTime: nextDep,
        arrivalTime: nextArr,
        fare: typeof input.fare === 'number' ? input.fare : item.fare,
        templateId: nextTpl,
        busId: tplMeta.busId,
        busNumber: nextBusNumber,
        coachLabel: tplMeta.coachLabel,
        totalSeats: tplMeta.totalSeats,
        active: typeof input.active === 'boolean' ? input.active : item.active,
        updatedAt: nowIso,
      }
    })

    await this.persistAll(updated, input.key)
    return updated.map((r) => ({ ...r }))
  }

  static async addRoute(input: {
    routeId: RouteId
    departureTime: string
    arrivalTime?: string
    fare: number
    templateId: BusTemplateId
    busNumber?: string
  }): Promise<DefaultRouteConfig[]> {
    const current = await this.getDefaults()
    const hhmm = input.departureTime.replace(':', '')
    const baseKey = `${input.routeId}_${hhmm}`
    let key = baseKey
    let suffix = 2
    while (current.some((r) => r.key === key)) {
      key = `${baseKey}_${suffix}`
      suffix++
    }

    const newItem = hydrateEntry(
      {
        key,
        routeId: input.routeId,
        departureTime: input.departureTime,
        arrivalTime: input.arrivalTime || addMinutesHhMm(input.departureTime, 195),
        fare: input.fare,
        templateId: input.templateId,
        busNumber: input.busNumber?.trim() || TEMPLATE_DEFAULTS[input.templateId].busNumber,
        active: true,
        isCustom: true,
        updatedAt: new Date().toISOString(),
      },
      input.templateId
    )

    const updated = [...current, newItem].sort((a, b) => {
      if (a.routeId !== b.routeId) return a.routeId.localeCompare(b.routeId)
      return a.departureTime.localeCompare(b.departureTime)
    })

    await this.persistAll(updated)
    return updated.map((r) => ({ ...r }))
  }

  static async deleteRoute(key: DefaultRouteKey): Promise<DefaultRouteConfig[]> {
    if (BUILTIN_KEY_SET.has(key)) {
      // Built-in default routes cannot be permanently deleted; mark inactive cleanly
      return this.updateDefaultRoute({ key, active: false })
    }
    const current = await this.getDefaults()
    const updated = current.filter((r) => r.key !== key)
    await this.persistAll(updated)
    return updated.map((r) => ({ ...r }))
  }
}
