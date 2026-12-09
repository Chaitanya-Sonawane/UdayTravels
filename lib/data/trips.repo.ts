import { getAdminDb } from '../firebase/admin'
import { firestoreMeter } from '../firebase/meter'
import { RouteDefaultsRepository } from './route-defaults.repo'
import { type RouteId } from '../config/routes'

export interface TripDocument {
  id: string
  tripId: string
  routeId: string
  busId: string
  busName?: string
  busNumber?: string
  templateId?: 'BUS_55' | 'BUS_44' | 'BUS_33'
  coachLabel?: string
  seatLayout?: string
  travelDate: string
  departureTime: string
  arrivalTime: string
  duration?: string
  fare: number
  status: 'active' | 'completed' | 'cancelled'
  availableSeats: number
  bookedSeats: string[]
  totalSeats: number
  createdAt: string
  updatedAt: string
}

export interface CreateTripInput {
  routeId: string
  busId: string
  travelDate: string
  departureTime: string
  arrivalTime?: string
  fare?: number
  status?: 'active' | 'completed' | 'cancelled'
}

function calculateArrivalTime(departureTime: string, durationMin = 165): string {
  const parts = departureTime.split(':')
  const h = parts[0] !== undefined ? parseInt(parts[0], 10) : NaN
  const m = parts[1] !== undefined ? parseInt(parts[1], 10) : NaN
  if (isNaN(h) || isNaN(m)) return '09:00'
  const totalMin = h * 60 + m + durationMin
  const arrH = Math.floor(totalMin / 60) % 24
  const arrM = totalMin % 60
  return `${String(arrH).padStart(2, '0')}:${String(arrM).padStart(2, '0')}`
}

const LEGACY_DEFAULT_TRIP_RE =
  /^trip_(AHM_PUN_1400|PUN_AHM_0630|PUN_AHM_1000|PUN_AHM_1700)_\d{8}$/

const inFlightEnsureTrips = new Map<string, Promise<TripDocument[]>>()

export class TripsRepository {
  private static collectionName = 'trips'

  static async getTripsByDate(travelDate: string, routeId?: string): Promise<TripDocument[]> {
    firestoreMeter.recordRead(this.collectionName, `date_${travelDate}`)
    try {
      await RouteDefaultsRepository.getDefaults()
      const db = getAdminDb()
      const query = db.collection(this.collectionName).where('travelDate', '==', travelDate)
      const snap = await Promise.race([
        query.get(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Firestore timeout')), 350)
        ),
      ])
      const defaults = this.generateDefaultTrips(travelDate, routeId)
      const defaultMap = new Map(defaults.map((d) => [d.tripId, d]))

      const rawDocs = snap.docs
        .map((doc) => doc.data() as TripDocument)
        .filter((doc) => !routeId || doc.routeId === routeId)
        .filter((doc) => !LEGACY_DEFAULT_TRIP_RE.test(doc.tripId || doc.id || ''))

      if (snap.empty || rawDocs.length === 0) {
        return await this.ensureTripsForDate(travelDate, routeId)
      }

      const cancelledIds = new Set(
        rawDocs.filter((d) => d.status === 'cancelled').map((d) => d.tripId || d.id)
      )

      // Merge Firestore docs with canonical daily defaults so booking updates or partial writes never drop or corrupt daily buses
      const mergedMap = new Map<string, TripDocument>()
      for (const def of defaults) {
        if (!cancelledIds.has(def.tripId)) {
          mergedMap.set(def.tripId, def)
        }
      }

      for (const doc of rawDocs) {
        const tId = doc.tripId || doc.id
        if (doc.status === 'cancelled') {
          mergedMap.delete(tId)
          continue
        }
        const def = defaultMap.get(tId)
        mergedMap.set(tId, {
          ...(def || {}),
          ...doc,
          tripId: tId,
          id: doc.id || tId,
          departureTime: doc.departureTime || def?.departureTime || '06:30',
          arrivalTime: doc.arrivalTime || def?.arrivalTime || '09:45',
          busNumber: doc.busNumber || def?.busNumber || 'MH 16 DP 4951',
          busName: doc.busName || def?.busName || 'Uday Bus',
          coachLabel: doc.coachLabel || def?.coachLabel || '2+3 Coach (55 Seats)',
          totalSeats: doc.totalSeats || def?.totalSeats || 55,
          duration: doc.duration || def?.duration || '03h 15m',
          fare: doc.fare || def?.fare || 200,
        })
      }

      const merged = Array.from(mergedMap.values()).sort((a, b) =>
        (a.departureTime || '').localeCompare(b.departureTime || '')
      )
      return merged.length > 0 ? merged : await this.ensureTripsForDate(travelDate, routeId)
    } catch {
      return this.generateDefaultTrips(travelDate, routeId)
    }
  }

  static async getTripById(tripId: string): Promise<TripDocument | null> {
    firestoreMeter.recordRead(this.collectionName, tripId)
    try {
      const db = getAdminDb()
      const doc = await Promise.race([
        db.collection(this.collectionName).doc(tripId).get(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Firestore timeout')), 350)
        ),
      ])
      if (!doc.exists) {
        return null
      }
      return doc.data() as TripDocument
    } catch {
      return null
    }
  }

  static async createTrip(input: CreateTripInput): Promise<TripDocument> {
    firestoreMeter.recordWrite(this.collectionName, 'new')
    const db = getAdminDb()
    const now = new Date().toISOString()
    const hhmm = input.departureTime.replace(':', '')
    const id = `trip_${input.routeId}_${hhmm}_${input.travelDate.replace(/-/g, '')}`
    const arrivalTime = input.arrivalTime || calculateArrivalTime(input.departureTime)

    const tripDoc: TripDocument = {
      id,
      tripId: id,
      routeId: input.routeId,
      busId: input.busId || 'bus_mh16dp4951',
      travelDate: input.travelDate,
      departureTime: input.departureTime,
      arrivalTime,
      fare: input.fare ?? 200,
      status: input.status || 'active',
      availableSeats: 50,
      bookedSeats: [],
      totalSeats: 50,
      createdAt: now,
      updatedAt: now,
    }

    await db.collection(this.collectionName).doc(id).set(tripDoc, { merge: true })
    return tripDoc
  }

  static async updateTrip(tripId: string, updates: Partial<TripDocument>): Promise<void> {
    firestoreMeter.recordWrite(this.collectionName, tripId)
    const db = getAdminDb()
    const now = new Date().toISOString()
    await db.collection(this.collectionName).doc(tripId).set(
      {
        ...updates,
        updatedAt: now,
      },
      { merge: true }
    )
  }

  static async recordBookingInTrip(
    tripId: string,
    seatCount: number,
    bookedSeatIds: string[]
  ): Promise<void> {
    firestoreMeter.recordWrite(this.collectionName, tripId)
    const db = getAdminDb()
    const docRef = db.collection(this.collectionName).doc(tripId)
    try {
      await db.runTransaction(async (t) => {
        const snap = await t.get(docRef)
        if (!snap.exists) return
        const current = snap.data() as TripDocument
        const currentBooked = new Set(current.bookedSeats || [])
        for (const s of bookedSeatIds) currentBooked.add(s)
        const updatedBooked = Array.from(currentBooked)
        const available = Math.max(0, current.totalSeats - updatedBooked.length)

        t.update(docRef, {
          bookedSeats: updatedBooked,
          availableSeats: available,
          updatedAt: new Date().toISOString(),
        })
      })
    } catch {
      // Non-fatal trip booking count sync error
    }
  }

  static async recordCancellationInTrip(
    tripId: string,
    seatCount: number,
    cancelledSeatIds: string[]
  ): Promise<void> {
    firestoreMeter.recordWrite(this.collectionName, tripId)
    const db = getAdminDb()
    const docRef = db.collection(this.collectionName).doc(tripId)
    try {
      await db.runTransaction(async (t) => {
        const snap = await t.get(docRef)
        if (!snap.exists) return
        const current = snap.data() as TripDocument
        const cancelledSet = new Set(cancelledSeatIds)
        const updatedBooked = (current.bookedSeats || []).filter((s) => !cancelledSet.has(s))
        const available = Math.min(current.totalSeats, current.totalSeats - updatedBooked.length)

        t.update(docRef, {
          bookedSeats: updatedBooked,
          availableSeats: available,
          updatedAt: new Date().toISOString(),
        })
      })
    } catch {
      // Non-fatal trip cancellation count sync error
    }
  }

  static generateDefaultTrips(travelDate: string, filterRouteId?: string): TripDocument[] {
    const routeKeys: RouteId[] = filterRouteId
      ? [filterRouteId as RouteId]
      : (['AHM_PUN', 'PUN_AHM'] as RouteId[])

    const trips: TripDocument[] = []
    const now = new Date().toISOString()
    const defaultsList = RouteDefaultsRepository.getDefaultsSync()

    for (const rKey of routeKeys) {
      const defs = defaultsList.filter((d) => d.routeId === rKey && d.active !== false)
      for (const d of defs) {
        const hhmm = d.departureTime.replace(':', '')
        const id = `trip_${rKey}_${hhmm}_${travelDate.replace(/-/g, '')}`

        trips.push({
          id,
          tripId: id,
          routeId: rKey,
          busId: d.busId,
          busNumber: d.busNumber,
          busName: d.busName,
          templateId: d.templateId,
          coachLabel: d.coachLabel,
          travelDate,
          departureTime: d.departureTime,
          arrivalTime: d.arrivalTime,
          duration: '03h 15m',
          fare: d.fare,
          status: 'active',
          availableSeats: d.totalSeats,
          bookedSeats: [],
          totalSeats: d.totalSeats,
          createdAt: now,
          updatedAt: now,
        })
      }
    }
    return trips
  }

  static async ensureTripsForDate(travelDate: string, routeId?: string): Promise<TripDocument[]> {
    const cacheKey = `${routeId || 'ALL'}_${travelDate}`
    const pending = inFlightEnsureTrips.get(cacheKey)
    if (pending) return pending

    const generated = this.generateDefaultTrips(travelDate, routeId)
    const runner = (async () => {
      try {
        const db = getAdminDb()
        await Promise.allSettled(
          generated.map(async (trip) => {
            try {
              const ref = db.collection(this.collectionName).doc(trip.id)
              const snap = await Promise.race([
                ref.get(),
                new Promise<never>((_, reject) =>
                  setTimeout(() => reject(new Error('Firestore timeout')), 500)
                ),
              ])
              if (!snap.exists) {
                await Promise.race([
                  ref.set(trip),
                  new Promise<never>((_, reject) =>
                    setTimeout(() => reject(new Error('Firestore timeout')), 500)
                  ),
                ])
              }
            } catch {
              // Non-blocking in offline / slow sandbox
            }
          })
        )
      } catch {
        // Return generated defaults immediately
      } finally {
        inFlightEnsureTrips.delete(cacheKey)
      }
      return generated
    })()

    inFlightEnsureTrips.set(cacheKey, runner)
    return runner
  }
}
