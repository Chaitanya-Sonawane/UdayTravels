import { describe, it, expect } from 'vitest'
import { GET as getAvailability } from '@/app/api/availability/route'
import { GET as getSeats } from '@/app/api/seats/route'
import { todayIST } from '@/lib/time/ist'

describe('Public Availability & Seats APIs', () => {
  it('allows unauthenticated users to fetch bus availability without 401', async () => {
    const today = todayIST()
    // Request with NO Authorization header
    const req = new Request(`http://localhost:3000/api/availability?route=AHM_PUN&date=${today}`)
    const res = await getAvailability(req)

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.route).toBe('AHM_PUN')
    expect(data.date).toBe(today)
    expect(Array.isArray(data.trips)).toBe(true)
    expect(data.trips.length).toBeGreaterThan(0)
  })

  it('allows unauthenticated users to view seat map without 401', async () => {
    const today = todayIST()
    // First get a tripId
    const availReq = new Request(`http://localhost:3000/api/availability?route=AHM_PUN&date=${today}`)
    const availRes = await getAvailability(availReq)
    const availData = await availRes.json()
    const tripId = availData.trips[0].tripId

    // Request with NO Authorization header
    const req = new Request(
      `http://localhost:3000/api/seats?route=AHM_PUN&date=${today}&tripId=${tripId}`
    )
    const res = await getSeats(req)

    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.tripId).toBe(tripId)
    expect(data.seats).toBeDefined()
    expect(data.publicMap).toBeDefined()
  })

  it('always returns both configured daily default buses with exact timings for AHM_PUN and PUN_AHM', async () => {
    const today = todayIST()

    const ahmReq = new Request(`http://localhost:3000/api/availability?route=AHM_PUN&date=${today}`)
    const ahmRes = await getAvailability(ahmReq)
    expect(ahmRes.status).toBe(200)
    const ahmData = await ahmRes.json()
    const ahmDeps = ahmData.trips.map((t: any) => ({
      dep: t.departureTime,
      arr: t.arrivalTime,
      bus: t.busNumber,
      cap: t.totalCapacity,
    }))
    expect(ahmDeps).toEqual(
      expect.arrayContaining([
        { dep: '05:30', arr: '08:45', bus: 'MH 16 DV 1003', cap: 44 },
        { dep: '06:30', arr: '09:45', bus: 'MH 16 DP 4951', cap: 55 },
      ])
    )

    const punReq = new Request(`http://localhost:3000/api/availability?route=PUN_AHM&date=${today}`)
    const punRes = await getAvailability(punReq)
    expect(punRes.status).toBe(200)
    const punData = await punRes.json()
    const punDeps = punData.trips.map((t: any) => ({
      dep: t.departureTime,
      arr: t.arrivalTime,
      bus: t.busNumber,
      cap: t.totalCapacity,
    }))
    expect(punDeps).toEqual(
      expect.arrayContaining([
        { dep: '16:30', arr: '19:45', bus: 'MH 16 DV 1003', cap: 44 },
        { dep: '18:30', arr: '21:45', bus: 'MH 16 DP 4951', cap: 55 },
      ])
    )
  })
})
