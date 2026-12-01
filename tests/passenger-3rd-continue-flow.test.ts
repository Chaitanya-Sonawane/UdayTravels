import { describe, it, expect, beforeEach } from 'vitest'
import { useBookingStore } from '@/lib/booking-store'

describe('Passenger 3rd Info Input & Continue to Select Seats Flow', () => {
  beforeEach(() => {
    useBookingStore.getState().clear()
  })

  it('allows upserting passengers beyond initial array length when passengerCount is increased', () => {
    const store = useBookingStore.getState()
    store.setPassengerCount(3)

    expect(useBookingStore.getState().passengers.length).toBe(3)

    // Passenger 1 details
    useBookingStore.getState().updatePassenger('passenger-1', {
      name: 'Rohan Deshmukh',
      age: '28',
      gender: 'man',
    })

    // Passenger 2 details
    useBookingStore.getState().updatePassenger('passenger-2', {
      name: 'Priya Deshmukh',
      age: '26',
      gender: 'woman',
    })

    // Passenger 3 initially kept blank/incomplete
    const stateBefore = useBookingStore.getState().passengers
    expect(stateBefore[0]?.name).toBe('Rohan Deshmukh')
    expect(stateBefore[1]?.name).toBe('Priya Deshmukh')
    expect(stateBefore[2]?.name).toBe('')
    expect(stateBefore[2]?.gender).toBeUndefined()

    // Now fill in Passenger 3 details (name, age, and gender)
    useBookingStore.getState().updatePassenger('passenger-3', {
      name: 'Aarav Deshmukh',
      age: '5',
      gender: 'man',
    })

    const stateAfter = useBookingStore.getState().passengers
    expect(stateAfter[2]?.name).toBe('Aarav Deshmukh')
    expect(stateAfter[2]?.age).toBe('5')
    expect(stateAfter[2]?.gender).toBe('man')

    // Verify all 3 passengers are complete
    const incomplete = stateAfter.findIndex(
      (p) => !p.name.trim() || !p.age || !p.gender
    )
    expect(incomplete).toBe(-1)
  })

  it('upserts a passenger with new id even if not previously in store', () => {
    const store = useBookingStore.getState()
    // Directly update an uninitialized passenger id
    store.updatePassenger('passenger-3', {
      name: 'Suresh Patil',
      age: '45',
      gender: 'man',
    })

    const pax = useBookingStore.getState().passengers
    const found = pax.find((p) => p.id === 'passenger-3')
    expect(found).toBeDefined()
    expect(found?.name).toBe('Suresh Patil')
    expect(found?.gender).toBe('man')
  })

  it('setPassengers accurately updates passengers array, passengerCount and selected', () => {
    const store = useBookingStore.getState()
    const newPax = [
      { id: 'p-1', name: 'User One', age: '30', gender: 'man' as const },
      { id: 'p-2', name: 'User Two', age: '28', gender: 'woman' as const },
      { id: 'p-3', name: 'User Three', age: '10', gender: 'man' as const },
    ]

    store.setPassengers(newPax)
    expect(useBookingStore.getState().passengerCount).toBe(3)
    expect(useBookingStore.getState().passengers.length).toBe(3)
    expect(useBookingStore.getState().passengers[2]?.name).toBe('User Three')
  })
})
