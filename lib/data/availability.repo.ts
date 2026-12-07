import { getAdminDb } from '../firebase/admin'
import { firestoreMeter } from '../firebase/meter'
import { AvailabilityDoc } from '../schema/availability'
import { BASE_FARE_INR, SEATS_PER_BUS } from '../config/rules'
import { TripsRepository } from './trips.repo'
import { AppError, ErrorCodes } from '../errors/app-error'

export class AvailabilityRepository {
  private static getDocId(routeId: string, date: string): string {
    return `${routeId}_${date}`
  }

  static async getAvailabilityDoc(
    routeId: string,
    date: string
  ): Promise<AvailabilityDoc | null> {
    const docId = this.getDocId(routeId, date)
    firestoreMeter.recordRead('availability', docId)
    const db = getAdminDb()
    const snap = await db.collection('availability').doc(docId).get()
    if (!snap.exists) return null
    return snap.data() as AvailabilityDoc
  }

  static async readAvailabilitySnapInTx(
    t: FirebaseFirestore.Transaction,
    routeId: string,
    date: string
  ): Promise<{ docRef: FirebaseFirestore.DocumentReference; docId: string; docData: AvailabilityDoc }> {
    const docId = this.getDocId(routeId, date)
    const db = getAdminDb()
    const docRef = db.collection('availability').doc(docId)
    firestoreMeter.recordRead('availability', docId)
    const snap = await t.get(docRef)
    const docData = snap.exists ? (snap.data() as AvailabilityDoc) : {}
    return { docRef, docId, docData }
  }

  static applyBookedAdjustmentInTx(
    t: FirebaseFirestore.Transaction,
    snapshot: { docRef: FirebaseFirestore.DocumentReference; docId: string; docData: AvailabilityDoc },
    routeId: string,
    date: string,
    tripId: string,
    delta: number
  ): number {
    const { docRef, docId, docData } = snapshot
    const defaultTrip = TripsRepository.generateDefaultTrips(date, routeId).find(
      (d) => d.tripId === tripId
    )

    let currentBooked = 0
    let capacity = defaultTrip?.totalSeats || SEATS_PER_BUS

    // Check customTrips array or trips object
    if (docData.customTrips) {
      const ct = docData.customTrips.find((c) => c.tripId === tripId)
      if (ct) {
        currentBooked = ct.booked || 0
        capacity = ct.totalSeats || defaultTrip?.totalSeats || SEATS_PER_BUS
      }
    } else if (docData.trips?.[tripId]) {
      const tr = docData.trips[tripId]
      currentBooked = tr.booked || 0
      capacity = tr.totalSeats || defaultTrip?.totalSeats || SEATS_PER_BUS
    }

    let nextBooked: number
    if (delta < 0) {
      nextBooked = Math.max(0, currentBooked + delta)
    } else {
      nextBooked = currentBooked + delta
      if (nextBooked > capacity) {
        throw new AppError(
          ErrorCodes.CONFLICT,
          `Cannot book seats: capacity of ${capacity} exceeded (attempted ${nextBooked})`
        )
      }
    }

    const isoNow = new Date().toISOString()
    firestoreMeter.recordWrite('availability', docId)

    if (docData.customTrips) {
      const updatedCustom = docData.customTrips.map((ct) => {
        if (ct.tripId === tripId) {
          return { ...ct, booked: nextBooked, updatedAt: isoNow }
        }
        return ct
      })
      t.set(docRef, { customTrips: updatedCustom, updatedAt: isoNow }, { merge: true })
    } else {
      const existingEntry = docData.trips?.[tripId] || {}
      const hydratedEntry = defaultTrip
        ? {
            busName: defaultTrip.busName || 'Uday Bus',
            busNumber: defaultTrip.busNumber,
            coachLabel: defaultTrip.coachLabel,
            busType: defaultTrip.coachLabel,
            departureTime: defaultTrip.departureTime,
            arrivalTime: defaultTrip.arrivalTime,
            durationMin: 195,
            duration: defaultTrip.duration || '03h 15m',
            fare: defaultTrip.fare || BASE_FARE_INR,
            totalSeats: defaultTrip.totalSeats,
            ...existingEntry,
            booked: nextBooked,
            updatedAt: isoNow,
          }
        : {
            ...existingEntry,
            booked: nextBooked,
            updatedAt: isoNow,
          }

      t.set(
        docRef,
        {
          trips: {
            [tripId]: hydratedEntry,
          },
          updatedAt: isoNow,
        },
        { merge: true }
      )
    }

    return nextBooked
  }

  /**
   * Adjusts the booked seat counter atomically inside a Firestore transaction.
   * Ensures booked count never drops below 0 or exceeds bus capacity.
   */
  static async adjustBookedInTx(
    t: FirebaseFirestore.Transaction,
    routeId: string,
    date: string,
    tripId: string,
    delta: number
  ): Promise<number> {
    const snapshot = await this.readAvailabilitySnapInTx(t, routeId, date)
    return this.applyBookedAdjustmentInTx(t, snapshot, routeId, date, tripId, delta)
  }
}
