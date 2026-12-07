import { describe, it, expect, beforeEach } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { getAdminDb } from '@/lib/firebase/admin'
import { suggestAdminOfficeSeats } from '@/lib/domain/seats/admin-preferences'
import { POST as postManualBooking } from '@/app/api/admin/manual-booking/route'
import AdminPage from '@/app/admin/page'
import { OfficeManualBookingConsole } from '@/components/admin/OfficeManualBookingConsole'
import type { SeatState } from '@/lib/domain/seats/rules'

describe('Admin Office Manual Seat Entry, Family Preferences & Live Bus Filling', () => {
  beforeEach(async () => {
    const db = getAdminDb()
    for (const col of ['bus_seats', 'seat_public', 'tickets', 'bookings', 'availability']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('suggests 3 nearby bench seats for 3-seat family in 2+3 BUS_55 and 3 nearby cluster in 2+2 BUS_44', () => {
    const emptySeats: Record<string, SeatState> = {}
    const res55 = suggestAdminOfficeSeats({
      templateId: 'BUS_55',
      seatStates: emptySeats,
      count: 3,
      genders: ['optional', 'optional', 'optional'],
      isFamily: true,
      preference: 'auto',
    })
    expect(res55.length).toBeGreaterThan(0)
    expect(res55[0]?.strategy).toBe('THREE_NEARBY_BENCH')
    expect(res55[0]?.seatIds).toEqual(['A3', 'A4', 'A5'])

    const res44 = suggestAdminOfficeSeats({
      templateId: 'BUS_44',
      seatStates: emptySeats,
      count: 3,
      genders: ['optional', 'optional', 'optional'],
      isFamily: true,
      preference: 'auto',
    })
    expect(res44.length).toBeGreaterThan(0)
    expect(res44[0]?.strategy).toBe('THREE_NEARBY_CLUSTER')
    expect(res44[0]?.seatIds).toEqual(['A1', 'A2', 'B1'])
  })

  it('suggests ONE column preference for 4-seat and 5-seat family bookings', () => {
    const emptySeats: Record<string, SeatState> = {}

    const res4 = suggestAdminOfficeSeats({
      templateId: 'BUS_55',
      seatStates: emptySeats,
      count: 4,
      genders: ['optional', 'optional', 'optional', 'optional'],
      isFamily: true,
      preference: 'one_column',
    })
    expect(res4[0]?.strategy).toBe('ONE_COLUMN_BLOCK')
    expect(res4[0]?.seatIds).toEqual(['A1', 'A2', 'B1', 'B2'])

    const res4Straight = suggestAdminOfficeSeats({
      templateId: 'BUS_55',
      seatStates: emptySeats,
      count: 4,
      genders: ['optional', 'optional', 'optional', 'optional'],
      isFamily: true,
      preference: 'straight_column',
    })
    expect(res4Straight[0]?.strategy).toBe('STRAIGHT_COLUMN')
    expect(res4Straight[0]?.seatIds).toEqual(['A1', 'B1', 'C1', 'D1'])

    const res5 = suggestAdminOfficeSeats({
      templateId: 'BUS_55',
      seatStates: emptySeats,
      count: 5,
      genders: ['optional', 'optional', 'optional', 'optional', 'optional'],
      isFamily: true,
      preference: 'one_column',
    })
    expect(res5[0]?.strategy).toBe('ONE_COLUMN_BLOCK')
    expect(res5[0]?.seatIds).toEqual(['A3', 'A4', 'A5', 'B3', 'B4'])
  })

  it('skips already booked seats cleanly when auto-suggesting nearby 3-seat and 4-seat column blocks', () => {
    const partialSeats: Record<string, SeatState> = {
      A4: { state: 'CONFIRMED', gender: 'M' },
      A1: { state: 'CONFIRMED', gender: 'M' },
    }
    const res3 = suggestAdminOfficeSeats({
      templateId: 'BUS_55',
      seatStates: partialSeats,
      count: 3,
      genders: ['optional', 'optional', 'optional'],
      isFamily: true,
    })
    // A3..A5 is blocked by A4, so should skip cleanly to B3, B4, B5 (or Front 2,3,4)
    expect(res3[0]?.seatIds).not.toContain('A4')
    expect(res3[0]?.seatIds.length).toBe(3)

    const res4 = suggestAdminOfficeSeats({
      templateId: 'BUS_55',
      seatStates: partialSeats,
      count: 4,
      genders: ['optional', 'optional', 'optional', 'optional'],
      isFamily: true,
      preference: 'one_column',
    })
    expect(res4[0]?.seatIds).not.toContain('A1')
    expect(res4[0]?.seatIds).toEqual(['B1', 'B2', 'C1', 'C2'])
  })

  it('accepts optional gender and mixed family co-passengers in POST /api/admin/manual-booking', async () => {
    const req = new Request('http://localhost:3000/api/admin/manual-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        routeId: 'AHM_PUN',
        travelDate: '2026-12-20',
        tripId: 'AHM_PUN_0530',
        busName: 'Uday Bus',
        busNumber: 'MH 16 DP 4951',
        seatLayout: '3+2 Seater',
        isFamily: true,
        pickup: { name: 'Office · 5:30 AM', pickupTime: '05:30' },
        drop: { name: 'Shivajinagar, Pune' },
        passengers: [
          { seat: 'A3', name: 'Rajesh Sharma', age: 40, gender: 'optional' },
          { seat: 'A4', name: 'Meera Sharma', age: 36, gender: 'female' },
          { seat: 'A5', name: 'Aarav Sharma', age: 9, gender: 'optional' },
        ],
        contactMobile: '9876543210',
        paymentMethod: 'CASH',
        farePerSeat: 200,
      }),
    })

    const res = await postManualBooking(req)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(json.ticket.passengers).toHaveLength(3)
    expect(json.ticket.fare.totalPaise).toBe(60000)
  })

  it('renders /admin first page with From-To, Date, Count, Starting/Ending dropdowns, Use Preference, and Live Bus Filling', () => {
    const html = renderToString(<AdminPage />)
    expect(html).toContain('Manual Office Seat Entry')
    expect(html).toContain('From → To Route')
    expect(html).toContain('Travel Date')
    expect(html).toContain('Seat Count')
    expect(html).toContain('Starting Point')
    expect(html).toContain('Ending Point')
    expect(html).toContain('Use Preference')
    expect(html).toContain('Passenger Details')
    expect(html).toContain('Live Bus Filling by Route')
    expect(html).toContain('Ahilyanagar → Pune')
    expect(html).toContain('Pune → Ahilyanagar')
    expect(html).toContain('Confirm &amp; Generate Ticket')

    const consoleHtml = renderToString(<OfficeManualBookingConsole />)
    expect(consoleHtml).toContain('Family Booking')
  })
})
