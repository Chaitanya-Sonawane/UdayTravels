import { describe, it, expect, beforeEach } from 'vitest'
import { clearDevMemoryStore, getAdminDb } from '../lib/firebase/admin'
import { GET as getSeats } from '../app/api/seats/route'
import { POST as holdSeats } from '../app/api/seats/hold/route'
import { GET as getAvailability } from '../app/api/availability/route'
import { POST as createOrder } from '../app/api/payments/create-order/route'
import { POST as verifyPayment } from '../app/api/payments/verify/route'
import { UsersRepository } from '../lib/data/users.repo'
import { WalletsRepository } from '../lib/data/wallets.repo'
import { SeatsRepository } from '../lib/data/seats.repo'
import { cancelBooking } from '../lib/payments/cancel'
import { normalizeSeats } from '../lib/domain/seats/rules'
import { todayIST } from '../lib/time/ist'
import fs from 'node:fs'
import path from 'node:path'

function futureDateIST(daysAhead: number): string {
  const base = new Date(`${todayIST()}T00:00:00Z`)
  base.setUTCDate(base.getUTCDate() + daysAhead)
  return base.toISOString().slice(0, 10)
}

function makePhoneJwt(uid: string, mobile: string): string {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const p = Buffer.from(
    JSON.stringify({
      uid,
      sub: uid,
      user_id: uid,
      phone_number: `+91${mobile}`,
      firebase: { sign_in_provider: 'phone', identities: {} },
    })
  ).toString('base64url')
  return `${h}.${p}.sig`
}

describe('Real-Time Seat Occupancy Across 10 Newly Created Phone Accounts', () => {
  beforeEach(() => {
    clearDevMemoryStore()
  })

  it('creates 10 phone accounts, books 1 seat each sequentially, and verifies real-time occupied seat visibility across all accounts + cancellation sync', async () => {
    const db = getAdminDb()
    const route = 'AHM_PUN'
    const travelDate = futureDateIST(2)
    const compactDate = travelDate.replace(/-/g, '')
    const tripId = `trip_AHM_PUN_0530_${compactDate}`

    // Seed clean availability doc for route + date
    await db.collection('availability').doc(`${route}_${travelDate}`).set({
      route,
      date: travelDate,
      trips: {
        [tripId]: {
          tripId,
          busName: 'Uday Bus',
          totalSeats: 55,
          booked: 0,
          fare: 200,
          departureTime: '05:30',
          arrivalTime: '08:45',
        },
      },
    })

    // 1. Create 10 brand new phone-registered accounts with wallets seeded for wallet checkout
    const accounts = await Promise.all(
      Array.from({ length: 10 }, async (_, idx) => {
        const n = idx + 1
        const uid = `usr_phone_rt_${n}`
        const mobile = `98765432${String(10 + idx).padStart(2, '0')}`
        const name = `Traveller ${n}`
        // Alternate Male / Female accounts; place women on F-safe seats & men on separate seats so adjacency passes cleanly
        const gender = n % 2 === 0 ? 'F' : 'M'
        await UsersRepository.createUser(uid, {
          name,
          mobile,
          age: 27,
          gender: gender === 'F' ? 'woman' : 'man',
        })
        await db.runTransaction(async (t) => {
          const wDoc = await WalletsRepository.getWalletDocInTx(t, uid)
          WalletsRepository.creditInTx(t, uid, 50000, 'ADMIN_CREDIT', `seed_${n}`, 'Wallet topup', wDoc)
        })
        return { uid, mobile, name, gender, token: makePhoneJwt(uid, mobile) }
      })
    )

    // Pick 10 seats across rows A-E (Left cols 1/2 are isolated per row; Row A=Male, Row B=Female, etc.)
    // Wait: let's choose seats such that male/female rows match:
    // Odd indices (Male): A1, B1, C1, D1, E1
    // Even indices (Female): F1, G1, H1, I1, J1
    const assignedSeats = ['A1', 'F1', 'B1', 'G1', 'C1', 'H1', 'D1', 'I1', 'E1', 'J1']
    const expectedTaken: Record<string, 'M' | 'F'> = {}
    const bookedTicketNos: string[] = []

    for (let i = 0; i < accounts.length; i++) {
      const acct = accounts[i]!
      const seatId = assignedSeats[i]!

      // Step A: Before Account[i] holds/books, Account[i] checks GET /api/seats and sees all i previously confirmed seats
      const preSeatsRes = await getSeats(
        new Request(
          `http://localhost/api/seats?route=${route}&date=${travelDate}&tripId=${tripId}`,
          { headers: { Authorization: `Bearer ${acct.token}` } }
        )
      )
      expect(preSeatsRes.status).toBe(200)
      const preData = await preSeatsRes.json()

      expect(preData.seatsLeft).toBe(55 - i)
      expect(preData.publicMap.taken).toEqual(expectedTaken)

      // Ensure client normalizeSeats(publicMap) marks all prior confirmed seats accurately
      const normalized = normalizeSeats(preData.publicMap)
      for (const [prevSeat, prevGender] of Object.entries(expectedTaken)) {
        expect(normalized[prevSeat]?.state).toBe('CONFIRMED')
        expect(normalized[prevSeat]?.gender).toBe(prevGender)
        expect(preData.seats[prevSeat]).toBe(prevGender === 'F' ? 'female' : 'male')
      }

      // Verify zero legacy literal dotted keys exist in raw seat_public document
      const rawSeatPublicSnap = await db.collection('seat_public').doc(`${tripId}_${travelDate}`).get()
      if (rawSeatPublicSnap.exists) {
        const rawKeys = Object.keys(rawSeatPublicSnap.data() || {})
        expect(rawKeys.some((k) => k.startsWith('taken.') || k.startsWith('held.'))).toBe(false)
      }

      // Also verify /api/availability reflects live occupied count so far
      const availRes = await getAvailability(
        new Request(`http://localhost/api/availability?route=${route}&date=${travelDate}`)
      )
      expect(availRes.status).toBe(200)
      const availData = await availRes.json()
      const tripSummary = availData.trips.find((t: any) => t.tripId === tripId)
      expect(tripSummary?.booked).toBe(i)
      expect(tripSummary?.seatsLeft).toBe(55 - i)

      // Step B: Account[i] holds its own seat
      const grp = `grp_rt_${i + 1}_${Date.now()}`
      const holdRes = await holdSeats(
        new Request('http://localhost/api/seats/hold', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${acct.token}`,
          },
          body: JSON.stringify({
            routeId: route,
            date: travelDate,
            tripId,
            grp,
            family: false,
            acceptAdjacent: false,
            passengers: [{ seatId, gender: acct.gender, age: 27 }],
          }),
        })
      )
      expect(holdRes.status).toBe(200)
      const holdJson = await holdRes.json()
      expect(holdJson.holdToken).toBeTruthy()

      // Immediately check from ANOTHER account (observer) that the held seat shows up in real time BEFORE payment!
      const observerAcct = accounts[(i + 1) % accounts.length]!
      const duringHoldRes = await getSeats(
        new Request(
          `http://localhost/api/seats?route=${route}&date=${travelDate}&tripId=${tripId}`,
          { headers: { Authorization: `Bearer ${observerAcct.token}` } }
        )
      )
      const duringHoldData = await duringHoldRes.json()
      expect(duringHoldData.publicMap.held[seatId]).toBeDefined()
      expect(duringHoldData.publicMap.held[seatId].gender).toBe(acct.gender)
      expect(duringHoldData.seats[seatId]).toBe('held')
      expect(duringHoldData.seatsLeft).toBe(55 - (i + 1))

      // Step C: Account[i] creates an order and confirms via wallet
      const orderRes = await createOrder(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${acct.token}`,
          },
          body: JSON.stringify({
            routeId: route,
            travelDate,
            tripId,
            grp,
            holdToken: holdJson.holdToken,
            contactMobile: acct.mobile,
            pickup: { pointId: 'pickup_office', name: 'Office' },
            drop: { pointId: 'drop_yerwada', name: 'Yerwada' },
            passengers: [
              {
                seat: seatId,
                name: acct.name,
                age: 27,
                gender: acct.gender === 'F' ? 'female' : 'male',
              },
            ],
            useWallet: true,
          }),
        })
      )
      expect(orderRes.status).toBe(200)
      const orderJson = await orderRes.json()
      expect(orderJson.razorpayPaise).toBe(0)
      expect(orderJson.orderId).toBe('INTERNAL_WALLET_ONLY')

      const confirmRes = await verifyPayment(
        new Request('http://localhost/api/payments/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${acct.token}`,
          },
          body: JSON.stringify({
            grp,
          }),
        })
      )
      expect(confirmRes.status).toBe(200)
      const confirmJson = await confirmRes.json()
      expect(confirmJson.ticketNo).toBeTruthy()
      bookedTicketNos.push(confirmJson.ticketNo)

      expectedTaken[seatId] = acct.gender as 'M' | 'F'

      // Immediately after confirmation, verify seat_public moved seat from held -> taken (no dotted keys)
      const postConfirmDoc = await SeatsRepository.getSeatPublic(tripId, travelDate)
      expect(postConfirmDoc.taken).toEqual(expectedTaken)
      expect(postConfirmDoc.held[seatId]).toBeUndefined()
    }

    // After all 10 accounts booked: every account sees all 10 occupied seats cleanly
    for (const acct of accounts) {
      const res = await getSeats(
        new Request(
          `http://localhost/api/seats?route=${route}&date=${travelDate}&tripId=${tripId}`,
          { headers: { Authorization: `Bearer ${acct.token}` } }
        )
      )
      const data = await res.json()
      expect(Object.keys(data.publicMap.taken)).toHaveLength(10)
      expect(data.publicMap.taken).toEqual(expectedTaken)
      expect(data.seatsLeft).toBe(45)
    }

    // Attempt by Account 10 to double-book Account 1's seat (A1) -> MUST fail cleanly with conflict/unavailable
    const doubleBookAttempt = await holdSeats(
      new Request('http://localhost/api/seats/hold', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accounts[9]!.token}`,
        },
        body: JSON.stringify({
          routeId: route,
          date: travelDate,
          tripId,
          passengers: [{ seatId: 'A1', gender: 'F', age: 25 }],
        }),
      })
    )
    expect(doubleBookAttempt.ok).toBe(false)

    // Cancel Account 1's ticket -> verify ALL accounts immediately see A1 available again (9 taken)
    await cancelBooking({ ticketNo: bookedTicketNos[0]!, callerUid: accounts[0]!.uid })
    const afterCancelRes = await getSeats(
      new Request(
        `http://localhost/api/seats?route=${route}&date=${travelDate}&tripId=${tripId}`,
        { headers: { Authorization: `Bearer ${accounts[4]!.token}` } }
      )
    )
    const afterCancelData = await afterCancelRes.json()
    expect(afterCancelData.publicMap.taken['A1']).toBeUndefined()
    expect(afterCancelData.seats['A1']).toBe('available')
    expect(Object.keys(afterCancelData.publicMap.taken)).toHaveLength(9)
    expect(afterCancelData.seatsLeft).toBe(46)
  })

  it('keeps client live background polling, visibility refresh, and RTDB cancellation cleanup wired in app/seats/page.tsx', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'app/seats/page.tsx'), 'utf-8')
    expect(src).toContain('startLivePolling()')
    expect(src).toContain("cache: 'no-store'")
    expect(src).toContain("window.addEventListener('focus', handleVisibilityOrFocus)")
    expect(src).toContain("document.addEventListener('visibilitychange', handleVisibilityOrFocus)")
    expect(src).toContain("else if (sData.status === 'available')")
    expect(src).toContain('delete updatedTaken[sId]')
  })
})
