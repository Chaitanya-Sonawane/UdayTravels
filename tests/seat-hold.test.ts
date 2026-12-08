import { suggestAdminOfficeSeats } from '../lib/domain/seats/admin-preferences'
import { describe, it, expect } from 'vitest'
import {
  placeSeatHold,
  signHoldToken,
  verifyHoldToken,
} from '../lib/domain/seats/hold'
import { SeatsRepository } from '../lib/data/seats.repo'
import { AppError } from '../lib/errors/app-error'
import { todayIST } from '../lib/time/ist'

function getFutureDateIST(daysAhead: number): string {
  const dt = new Date(`${todayIST()}T00:00:00Z`)
  dt.setUTCDate(dt.getUTCDate() + daysAhead)
  return dt.toISOString().slice(0, 10)
}

describe('Seat Hold & State Machine', () => {
  const tripId = 'AHM_PUN_0600'
  const date = getFutureDateIST(5)

  describe('Cryptographic Hold Tokens', () => {
    it('signs and verifies a valid hold token', () => {
      const grp = 'hold_test_123'
      const uid = 'user_abc'
      const seatIds = ['A1', 'A2']
      const expiresAt = Date.now() + 300000

      const token = signHoldToken(grp, uid, seatIds, expiresAt)
      expect(token).toBeDefined()
      expect(typeof token).toBe('string')

      const isValid = verifyHoldToken(token, grp, uid, seatIds, expiresAt)
      expect(isValid).toBe(true)
    })

    it('rejects tampered or mismatched hold parameters', () => {
      const grp = 'hold_test_123'
      const uid = 'user_abc'
      const seatIds = ['A1', 'A2']
      const expiresAt = Date.now() + 300000

      const token = signHoldToken(grp, uid, seatIds, expiresAt)

      // Tampered user ID
      expect(verifyHoldToken(token, grp, 'user_attacker', seatIds, expiresAt)).toBe(false)
      // Tampered seat IDs
      expect(verifyHoldToken(token, grp, uid, ['A1', 'A3'], expiresAt)).toBe(false)
      // Tampered expiration
      expect(verifyHoldToken(token, grp, uid, seatIds, expiresAt + 1000)).toBe(false)
    })
  })

  describe('Seat Hold Acquisition and Conflicts', () => {
    it('successfully acquires a hold on available seats', async () => {
      const result = await placeSeatHold({
        uid: 'user_1',
        routeId: 'AHM_PUN',
        date,
        tripId,
        seatIds: ['B1', 'B2'],
      })

      expect(result.grp).toBeDefined()
      expect(result.holdToken).toBeDefined()
      expect(result.holdExpiresAt - Number(result.grp.split('_')[1])).toBe(10 * 60 * 1000)
      expect(result.seatIds).toEqual(['B1', 'B2'])
      expect(result.perSeatPaise).toBe(20000)
      expect(result.totalPaise).toBe(40000)

      const doc = await SeatsRepository.getBusSeats(tripId, date)
      expect(doc.seats['B1']?.state).toBe('HELD')
      expect(doc.seats['B1']?.heldBy).toBe('user_1')
      expect('fam' in (doc.seats['B1'] || {})).toBe(false)
      expect(Object.values(doc.seats['B1'] || {})).not.toContain(undefined)
      expect(doc.seats['B2']?.state).toBe('HELD')
    })

    it('prevents another user from holding already held unexpired seats', async () => {
      // First user holds C1
      await placeSeatHold({
        uid: 'user_1',
        routeId: 'AHM_PUN',
        date,
        tripId,
        seatIds: ['C1'],
      })

      // Second user attempts to hold C1
      await expect(
        placeSeatHold({
          uid: 'user_2',
          routeId: 'AHM_PUN',
          date,
          tripId,
          seatIds: ['C1'],
        })
      ).rejects.toThrow(AppError)
    })

    it('only grants a contested seat to one concurrent booking', async () => {
      const attempts = await Promise.allSettled(
        ['user_concurrent_1', 'user_concurrent_2'].map((uid) =>
          placeSeatHold({ uid, routeId: 'AHM_PUN', date, tripId, seatIds: ['I1'] })
        )
      )
      expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(1)
    })

    it.each([
      [55, 'A5', '25'],
      [44, 'A4', 'A5'],
      [33, '25', 'A1'],
    ])('holds only seats on the configured %i-seat coach', async (totalSeats, valid, invalid) => {
      const db = (await import('../lib/firebase/admin')).getAdminDb()
      const configuredTripId = `configured_${totalSeats}`
      await db.collection('availability').doc(`AHM_PUN_${date}`).set({
        trips: {
          [configuredTripId]: { totalSeats, departureTime: '06:00' },
        },
      }, { merge: true })

      const params = { uid: 'user_configured', routeId: 'AHM_PUN' as const, date, tripId: configuredTripId }
      await expect(placeSeatHold({ ...params, seatIds: [valid] })).resolves.toMatchObject({ seatIds: [valid] })
      await expect(placeSeatHold({ ...params, seatIds: [invalid] })).rejects.toThrow(AppError)
    })

    it.each([33, 44])('holds a preferred rear aisle seat on the %i-seat coach', async (totalSeats) => {
      const db = (await import('../lib/firebase/admin')).getAdminDb()
      const assignedTripId = `preference_${totalSeats}`
      const templateId = `BUS_${totalSeats}`
      await db.collection('availability').doc(`AHM_PUN_${date}`).set({
        trips: { [assignedTripId]: { templateId, totalSeats, departureTime: '06:00' } },
      }, { merge: true })

      const [recommendation] = suggestAdminOfficeSeats({
        templateId, seatStates: {}, count: 1, genders: ['F'],
        passengerPreferences: [{ area: 'rear', seatType: 'aisle' }],
      })
      const seatId = recommendation!.seatIds[0]!
      const params = { uid: 'user_preferred', routeId: 'AHM_PUN' as const, date, tripId: assignedTripId }
      await expect(placeSeatHold({
        ...params, passengers: [{ seatId, gender: 'F', age: 25 }],
      })).resolves.toMatchObject({ seatIds: [seatId] })
      await expect(placeSeatHold({ ...params, uid: 'other_preferred_user', seatIds: [seatId] }))
        .rejects.toThrow(AppError)
    })

    it('rejects mismatched passenger and seat lists before creating a hold', async () => {
      const params = { uid: 'user_seat_list', routeId: 'AHM_PUN' as const, date, tripId }
      await expect(placeSeatHold({
        ...params,
        seatIds: ['G1'],
        passengers: [{ seatId: 'G2', gender: 'F', age: 25 }],
      })).rejects.toMatchObject({ code: 'INVALID_INPUT' })
      const result = await placeSeatHold({ ...params, uid: 'user_other_list', seatIds: ['G2'] })
      expect(result.seatIds).toEqual(['G2'])
    })

    it('allows a new hold when prior hold has expired (lazy-expiry)', async () => {
      // Place hold with expired timestamp
      const expiredTime = Date.now() - 1000
      await SeatsRepository.placeHold(tripId, date, ['D1'], 'user_1', 'hold_old', expiredTime)

      // Another user should now be able to hold D1
      const newHold = await placeSeatHold({
        uid: 'user_2',
        routeId: 'AHM_PUN',
        date,
        tripId,
        seatIds: ['D1'],
      })

      expect(newHold.seatIds).toContain('D1')
      const doc = await SeatsRepository.getBusSeats(tripId, date)
      expect(doc.seats['D1']?.heldBy).toBe('user_2')
    })

    it('blocks booking seat holds within 1 hour before scheduled departure', async () => {
      // AHM_PUN_0600 departs at 06:00 IST on `date` -> 05:05 IST is 55 mins before departure
      const insideCutoff = new Date(`${date}T05:05:00+05:30`)
      await expect(
        placeSeatHold({
          uid: 'user_late',
          routeId: 'AHM_PUN',
          date,
          tripId,
          seatIds: ['E1'],
          now: insideCutoff,
        })
      ).rejects.toThrow('Booking closes 1 hour before scheduled departure.')
    })
  })
})
