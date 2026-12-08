import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { BookingPickupPoint, BookingDropPoint } from './types/route'

export type RiderGender = 'woman' | 'man'
export type SeatStatus = 'available' | 'male' | 'female' | 'for-male' | 'for-female' | 'held' | 'booked' | 'blocked'
export type Seat = { id: string; status: SeatStatus }

export interface PassengerPrefs {
  seatType?: 'window' | 'aisle' | 'any'
  area?: 'front' | 'middle' | 'rear' | 'any'
}

export type Passenger = {
  id: string
  name: string
  age: string
  gender?: RiderGender
  seatId?: string
  prefs?: PassengerPrefs
}

export type BookingJourney = {
  from: string
  to: string
  routeId?: string
  tripId?: string
  date: string
  busId: string
  busName: string
  departure: string
  arrival: string
  fare: number
  duration?: string
}

type BookingState = {
  journey: BookingJourney
  passengerCount: number
  passengers: Passenger[]
  family: boolean
  acceptAdjacent: boolean
  selected: string[]
  boarding: string
  dropping: string
  pickupSnapshot?: BookingPickupPoint | null
  dropSnapshot?: BookingDropPoint | null
  holdExpiresAt?: number
  grp?: string
  holdToken?: string
  heldSeatIds?: string[]
  loadedSeats: Seat[]
  setJourney: (journey: Partial<BookingJourney>) => void
  setPassengerCount: (count: number) => void
  setPassengers: (passengers: Passenger[]) => void
  updatePassenger: (id: string, updates: Partial<Passenger>) => void
  setPassengerPrefs: (id: string, prefs: Partial<PassengerPrefs>) => void
  assignSeat: (passengerId: string, seatId: string) => void
  clearSeat: (passengerId: string) => void
  toggleFamily: () => void
  setAcceptAdjacent: (accept: boolean) => void
  setStops: (
    boarding: string,
    dropping: string,
    pickupSnapshot?: BookingPickupPoint | null,
    dropSnapshot?: BookingDropPoint | null
  ) => void
  setLoadedSeats: (seats: Seat[]) => void
  clearHold: () => void
  setHold: (grp: string, holdToken: string, expiresAt: number, seatIds?: string[]) => void
  clear: () => void
}

const createPassenger = (index: number): Passenger => ({
  id: `passenger-${index + 1}`,
  name: '',
  age: '',
  prefs: { seatType: 'any', area: 'any' },
})

export const defaultSeats: Seat[] = Array.from({ length: 50 }, (_, index) => {
  const row = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'][Math.floor(index / 5)]
  const number = (index % 5) + 1
  const id = `${row}${number}`
  return { id, status: 'available' }
})

export const mockSeats: Seat[] = defaultSeats

export const useBookingStore = create<BookingState>()(
  persist(
    (set) => ({
      journey: {
        from: 'Ahilyanagar',
        to: 'Pune',
        routeId: 'AHM_PUN',
        tripId: '',
        date: '',
        busId: '',
        busName: '',
        departure: '',
        arrival: '',
        fare: 200,
      },
      passengerCount: 1,
      passengers: [createPassenger(0)],
      family: false,
      acceptAdjacent: false,
      selected: [],
      boarding: '',
      dropping: '',
      pickupSnapshot: null,
      dropSnapshot: null,
      loadedSeats: defaultSeats,
      setJourney: (newJourney) =>
        set((state) => {
          const routeChanged =
            (newJourney.routeId && newJourney.routeId !== state.journey.routeId) ||
            (newJourney.from && newJourney.from !== state.journey.from) ||
            (newJourney.to && newJourney.to !== state.journey.to)

          return {
            journey: { ...state.journey, ...newJourney },
            ...(routeChanged
              ? {
                  boarding: '',
                  dropping: '',
                  pickupSnapshot: null,
                  dropSnapshot: null,
                }
              : {}),
          }
        }),
      setPassengerCount: (count) =>
        set((state) => {
          const safeCount = Math.max(1, Math.min(6, count))
          const passengers = Array.from({ length: safeCount }, (_, index) => state.passengers[index] ?? createPassenger(index))
          const selected = passengers.flatMap((passenger) => (passenger.seatId ? [passenger.seatId] : []))
          return { passengerCount: safeCount, passengers, selected }
        }),
      setPassengers: (passengers) =>
        set(() => {
          const safeCount = Math.max(1, Math.min(6, passengers.length))
          const selected = passengers.flatMap((passenger) => (passenger.seatId ? [passenger.seatId] : []))
          return { passengerCount: safeCount, passengers: passengers.slice(0, safeCount), selected }
        }),
      updatePassenger: (id, updates) =>
        set((state) => {
          const index = state.passengers.findIndex((passenger) => passenger.id === id)
          if (index >= 0) {
            const passengers = [...state.passengers]
            const target = passengers[index]
            if (target) {
              passengers[index] = { ...target, ...updates, id: target.id }
            }
            return { passengers }
          }
          return {
            passengers: [
              ...state.passengers,
              {
                id,
                name: '',
                age: '',
                prefs: { seatType: 'any', area: 'any' },
                ...updates,
              },
            ],
          }
        }),
      setPassengerPrefs: (id, prefs) =>
        set((state) => {
          const index = state.passengers.findIndex((passenger) => passenger.id === id)
          if (index >= 0) {
            const passengers = [...state.passengers]
            const target = passengers[index]
            if (target) {
              passengers[index] = { ...target, id: target.id, prefs: { ...target.prefs, ...prefs } }
            }
            return { passengers }
          }
          return {
            passengers: [
              ...state.passengers,
              {
                id,
                name: '',
                age: '',
                prefs: { seatType: 'any', area: 'any', ...prefs },
              },
            ],
          }
        }),
      assignSeat: (passengerId, seatId) =>
        set((state) => {
          const passengers = state.passengers.map((passenger) =>
            passenger.seatId === seatId || passenger.id === passengerId
              ? { ...passenger, seatId: passenger.id === passengerId ? seatId : undefined }
              : passenger
          )
          return { passengers, selected: passengers.flatMap((passenger) => (passenger.seatId ? [passenger.seatId] : [])) }
        }),
      clearSeat: (passengerId) =>
        set((state) => {
          const passengers = state.passengers.map((passenger) =>
            passenger.id === passengerId ? { ...passenger, seatId: undefined } : passenger
          )
          return { passengers, selected: passengers.flatMap((passenger) => (passenger.seatId ? [passenger.seatId] : [])) }
        }),
      toggleFamily: () => set((state) => ({ family: !state.family })),
      setAcceptAdjacent: (acceptAdjacent) => set({ acceptAdjacent }),
      setStops: (boarding, dropping, pickupSnapshot, dropSnapshot) =>
        set((state) => ({
          boarding,
          dropping,
          pickupSnapshot: pickupSnapshot !== undefined ? pickupSnapshot : state.pickupSnapshot,
          dropSnapshot: dropSnapshot !== undefined ? dropSnapshot : state.dropSnapshot,
        })),
      setLoadedSeats: (loadedSeats) => set({ loadedSeats }),
      clearHold: () => set({ grp: undefined, holdToken: undefined, holdExpiresAt: undefined, heldSeatIds: undefined }),
      setHold: (grp, holdToken, expiresAt, seatIds) =>
        set((state) => ({
          grp,
          holdToken,
          holdExpiresAt: expiresAt,
          heldSeatIds: seatIds ?? (state.grp === grp ? state.heldSeatIds : undefined),
        })),
      clear: () =>
        set({
          passengerCount: 1,
          passengers: [createPassenger(0)],
          selected: [],
          boarding: '',
          dropping: '',
          pickupSnapshot: null,
          dropSnapshot: null,
          holdExpiresAt: undefined,
          grp: undefined,
          holdToken: undefined,
          heldSeatIds: undefined,
          family: false,
          acceptAdjacent: false,
          loadedSeats: defaultSeats,
        }),
    }),
    {
      name: 'uday-booking-store',
      storage: createJSONStorage(() => {
        if (typeof window !== 'undefined') {
          return window.sessionStorage
        }
        return {
          getItem: () => null,
          setItem: () => {},
          removeItem: () => {},
        }
      }),
    }
  )
)

if (typeof window !== 'undefined') {
  ;(window as any).__BOOKING_STORE__ = useBookingStore
}
