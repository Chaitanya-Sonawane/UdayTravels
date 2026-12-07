import { beforeEach, describe, expect, it } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'
import { TripsRepository } from '@/lib/data/trips.repo'
import {
  GET as getRouteDefaults,
  PUT as putRouteDefaults,
  POST as postRouteDefaults,
  DELETE as deleteRouteDefaults,
} from '@/app/api/admin/route-defaults/route'
import { GET as getAvailability } from '@/app/api/availability/route'
import { GET as getSeats } from '@/app/api/seats/route'
import AdminPage from '@/app/admin/page'
import { DefaultRouteSettingsSection } from '@/components/admin/DefaultRouteSettingsSection'
import { todayIST } from '@/lib/time/ist'

describe('Admin Section 2: Default Routes, Price & 3 Bus Structure Patterns', () => {
  beforeEach(async () => {
    RouteDefaultsRepository.resetCache()
    const db = getAdminDb()
    for (const col of ['settings', 'trips', 'availability']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('exposes the 2 default route directions (4 default schedules) and 3 bus patterns via GET /api/admin/route-defaults', async () => {
    const res = await getRouteDefaults(new Request('http://localhost/api/admin/route-defaults'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.success).toBe(true)
    expect(data.patterns.map((p: any) => p.id)).toEqual(['BUS_55', 'BUS_44', 'BUS_33'])
    expect(data.routes.some((r: any) => r.key === 'AHM_PUN_0530')).toBe(true)
    expect(data.routes.some((r: any) => r.key === 'AHM_PUN_0630')).toBe(true)
    expect(data.routes.some((r: any) => r.key === 'PUN_AHM_1630')).toBe(true)
    expect(data.routes.some((r: any) => r.key === 'PUN_AHM_1830')).toBe(true)
  })

  it('edits fare and switches bus structure pattern (BUS_33 serpentine) on a default route and auto-applies to availability & seats', async () => {
    const putRes = await putRouteDefaults(
      new Request('http://localhost/api/admin/route-defaults', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'AHM_PUN_0530',
          fare: 260,
          templateId: 'BUS_33',
          departureTime: '05:45',
        }),
      })
    )
    expect(putRes.status).toBe(200)
    const putData = await putRes.json()
    expect(putData.route.fare).toBe(260)
    expect(putData.route.templateId).toBe('BUS_33')
    expect(putData.route.totalSeats).toBe(33)
    expect(putData.route.departureTime).toBe('05:45')

    const targetDate = todayIST()
    const trips = TripsRepository.generateDefaultTrips(targetDate, 'AHM_PUN')
    const editedTrip = trips.find((t) => t.templateId === 'BUS_33')
    expect(editedTrip).toBeDefined()
    expect(editedTrip?.fare).toBe(260)
    expect(editedTrip?.totalSeats).toBe(33)

    const availRes = await getAvailability(
      new Request(`http://localhost/api/availability?route=AHM_PUN&date=${targetDate}`)
    )
    expect(availRes.status).toBe(200)
    const availJson = await availRes.json()
    const matchAvail = availJson.trips.find((t: any) => t.departureTime === '05:45')
    expect(matchAvail).toBeDefined()
    expect(matchAvail.fare).toBe(260)
    expect(matchAvail.totalCapacity).toBe(33)

    const seatsRes = await getSeats(
      new Request(`http://localhost/api/seats?route=AHM_PUN&date=${targetDate}&tripId=${matchAvail.tripId}`)
    )
    expect(seatsRes.status).toBe(200)
    const seatsJson = await seatsRes.json()
    expect(seatsJson.fare).toBe(260)
    expect(seatsJson.totalSeats).toBe(33)
    expect(seatsJson.templateId).toBe('BUS_33')
  })

  it('adds a new bus schedule onto a default route and deletes custom added schedules', async () => {
    const postRes = await postRouteDefaults(
      new Request('http://localhost/api/admin/route-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId: 'AHM_PUN',
          departureTime: '11:15',
          arrivalTime: '14:30',
          fare: 240,
          templateId: 'BUS_44',
        }),
      })
    )
    expect(postRes.status).toBe(201)
    const postJson = await postRes.json()
    const added = postJson.routes.find((r: any) => r.departureTime === '11:15' && r.isCustom)
    expect(added).toBeDefined()
    expect(added.totalSeats).toBe(44)
    expect(added.fare).toBe(240)

    const delRes = await deleteRouteDefaults(
      new Request(`http://localhost/api/admin/route-defaults?key=${added.key}`, {
        method: 'DELETE',
      })
    )
    expect(delRes.status).toBe(200)
    const delJson = await delRes.json()
    expect(delJson.routes.some((r: any) => r.key === added.key)).toBe(false)
  })

  it('renders Section 2 navigation, Bus Schedule date controls, and Bus Numbers without verbose Pattern text', () => {
    const adminHtml = renderToString(<AdminPage />)
    expect(adminHtml).toContain('1. Manual Office Booking')
    expect(adminHtml).toContain('2. Bus Schedule &amp; Seat Patterns')

    const sec2Html = renderToString(<DefaultRouteSettingsSection />)
    expect(sec2Html).not.toContain('Default Routes, Ticket Price &amp; 3 Bus Seat Structure Patterns')
    expect(sec2Html).not.toContain('Both routes run daily automatically')
    expect(sec2Html).not.toContain('Pattern 1')
    expect(sec2Html).not.toContain('Front 1 | 2,3,4')
    expect(sec2Html).toContain('Fleet Buses')
    expect(sec2Html).toContain('MH 16 DP 4951')
    expect(sec2Html).toContain('MH 16 DV 1003')
    expect(sec2Html).toContain('MH 16 DP 3951')
    expect(sec2Html).toContain('55 Seats')
    expect(sec2Html).toContain('44 Seats')
    expect(sec2Html).toContain('33 Seats')
    expect(sec2Html).toContain('Daily Defaults')
    expect(sec2Html).toContain('Today')
    expect(sec2Html).toContain('Tomorrow')
    expect(sec2Html).toContain('Ahilyanagar → Pune')
    expect(sec2Html).toContain('Pune → Ahilyanagar')
    expect(sec2Html).toContain('Add Bus Schedule')
  })
})
