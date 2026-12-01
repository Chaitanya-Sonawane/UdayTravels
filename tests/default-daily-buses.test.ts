import { describe, it, expect } from 'vitest'
import { ROUTES, listTrips } from '@/lib/config/routes'
import { DEFAULT_BUSES } from '@/lib/data/buses.constants'
import { TripsRepository } from '@/lib/data/trips.repo'

describe('Default Daily Buses Schedule (Only 2 Buses Per Route)', () => {
  it('configures strictly 05:30 and 06:30 from Ahilyanagar (Office) -> Pune', () => {
    expect(ROUTES.AHM_PUN.departures).toEqual(['05:30', '06:30'])
    const trips = listTrips('AHM_PUN')
    expect(trips.map((t) => t.departureTime)).toEqual(['05:30', '06:30'])
    expect(trips.length).toBe(2)
  })

  it('configures strictly 16:30 (4:30 PM) and 18:30 (6:30 PM) from Pune (Wakadewadi) -> Ahilyanagar', () => {
    expect(ROUTES.PUN_AHM.departures).toEqual(['16:30', '18:30'])
    const trips = listTrips('PUN_AHM')
    expect(trips.map((t) => t.departureTime)).toEqual(['16:30', '18:30'])
    expect(trips.length).toBe(2)
  })

  it('maintains strictly 2 active default fleet buses', () => {
    expect(DEFAULT_BUSES.length).toBe(2)
    expect(DEFAULT_BUSES.map((b) => b.busNumber)).toEqual([
      'MH 16 DP 4951',
      'MH 16 DV 1003',
    ])
  })

  it('TripsRepository.generateDefaultTrips generates strictly 2 trips per route and removes all other daily buses', () => {
    const ahmTrips = TripsRepository.generateDefaultTrips('2026-12-10', 'AHM_PUN')
    expect(ahmTrips.length).toBe(2)
    expect(ahmTrips.map((t) => t.departureTime)).toEqual(['05:30', '06:30'])
    expect(ahmTrips.map((t) => t.busNumber)).toEqual(['MH 16 DV 1003', 'MH 16 DP 4951'])

    const punTrips = TripsRepository.generateDefaultTrips('2026-12-10', 'PUN_AHM')
    expect(punTrips.length).toBe(2)
    expect(punTrips.map((t) => t.departureTime)).toEqual(['16:30', '18:30'])
    expect(punTrips.map((t) => t.busNumber)).toEqual(['MH 16 DV 1003', 'MH 16 DP 4951'])

    const allTrips = TripsRepository.generateDefaultTrips('2026-12-10')
    expect(allTrips.length).toBe(4)
  })
})
