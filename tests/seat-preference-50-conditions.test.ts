import { BUS_33_TEMPLATE, BUS_44_TEMPLATE, BUS_55_TEMPLATE } from '@/lib/domain/seats/bus-templates'
import { suggestAdminOfficeSeats } from '@/lib/domain/seats/admin-preferences'
import { describe, expect, it } from 'vitest'
import {
  ALL_SEAT_ROWS,
  evaluate,
  neighbours,
  normalizeSeats,
  suggestSeats,
  threeSeatBenchOf,
  isThreeSeatSide,
  type Gender,
  type Prefs,
  type SeatState,
} from '@/lib/domain/seats/rules'

describe('50 Condition-Based User Preference Seat Selection Tests', () => {
  const now = 1_796_000_000_000
  const departureAt = now + 24 * 60 * 60 * 1000

  function makeSeat(state: SeatState['state'], gender?: Gender, holdOffsetMs?: number): SeatState {
    return {
      state,
      ...(gender ? { gender } : {}),
      ...(holdOffsetMs !== undefined ? { holdExpiresAt: now + holdOffsetMs } : {}),
    }
  }

  function blockSeats(seats: string[], state: SeatState['state'] = 'CONFIRMED', gender: Gender = 'M') {
    const map: Record<string, SeatState> = {}
    for (const s of seats) map[s] = makeSeat(state, gender)
    return map
  }

  function isWindowSeat(s: string): boolean {
    if (s === '1' || s === '4' || s === 'J6') return true
    const col = s.slice(1)
    return col === '1' || col === '5'
  }

  function isAisleSeat(s: string): boolean {
    if (s === '2' || s === '3') return true
    const col = s.slice(1)
    return col === '2' || col === '3'
  }

  function areaOf(s: string): 'front' | 'middle' | 'rear' {
    if (['1', '2', '3', '4'].includes(s)) return 'front'
    if (s.startsWith('J')) return 'rear'
    const row = s.charAt(0)
    if (['A', 'B', 'C'].includes(row)) return 'front'
    if (['D', 'E', 'F', 'G'].includes(row)) return 'middle'
    return 'rear'
  }

  // Helper verifying no gender rule violation in any suggestion
  function assertGenderSafe(seats: Record<string, SeatState>, pax: { gender: Gender; age: number }[], seatIds: string[]) {
    const res = evaluate(
      seats,
      {
        family: false,
        acceptAdjacent: false,
        pax: pax.map((p, i) => ({ seatId: seatIds[i]!, gender: p.gender, age: p.age })),
      },
      now,
      departureAt
    )
    expect(res.ok).toBe(true)
  }

  // =========================================================================
  // BLOCK A: Single Passenger — Seat Type & Coach Area Preferences (Cases 1–16)
  // =========================================================================
  it('01. solo female prefers window + front -> recommends front/A-C window seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'F', age: 26, prefs: { seatType: 'window', area: 'front' } }] }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('front')
  })

  it('02. solo male prefers window + front -> recommends seat 1 or A1/front window', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 29, prefs: { seatType: 'window', area: 'front' } }] }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('front')
  })

  it('03. solo female prefers aisle + front -> picks 2, 3, or A-C aisle seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'F', age: 30, prefs: { seatType: 'aisle', area: 'front' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('front')
  })

  it('04. solo male prefers aisle + front -> picks 2, 3, or A-C aisle seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 31, prefs: { seatType: 'aisle', area: 'front' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('front')
  })

  it('05. solo female prefers window + middle -> picks D-G window seat (beats occupied/front same-gender bonus)', () => {
    const seats = { A1: makeSeat('CONFIRMED', 'F') } // front next to female exists at A2 (250 without pref)
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'F', age: 27, prefs: { seatType: 'window', area: 'middle' } }] }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('middle')
  })

  it('06. solo male prefers window + middle -> picks D-G window seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 33, prefs: { seatType: 'window', area: 'middle' } }] }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('middle')
  })

  it('07. solo female prefers aisle + middle -> picks D-G aisle seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'F', age: 24, prefs: { seatType: 'aisle', area: 'middle' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('middle')
  })

  it('08. solo male prefers aisle + middle -> picks D-G aisle seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 28, prefs: { seatType: 'aisle', area: 'middle' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('middle')
  })

  it('09. solo female prefers window + rear -> prefers rear window seat (H1/I1/J1/J6)', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'F', age: 26, prefs: { seatType: 'window', area: 'rear' } }] }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('rear')
  })

  it('10. solo male prefers window + rear -> prefers J1/J6 rear window seat', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 26, prefs: { seatType: 'window', area: 'rear' } }] }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(res[0]!.seatIds[0]!).toMatch(/^J(1|6)$/)
  })

  it('11. solo female prefers aisle + rear -> prefers rear aisle seat (H2/I2/J2/J3)', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'F', age: 25, prefs: { seatType: 'aisle', area: 'rear' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('rear')
  })

  it('12. solo male prefers aisle + rear -> prefers rear aisle seat (J2/J3)', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 35, prefs: { seatType: 'aisle', area: 'rear' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('rear')
  })

  it('13. solo traveler with seatType=window and area=any returns window seats first', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'F', age: 22, prefs: { seatType: 'window', area: 'any' } }] }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
  })

  it('14. solo traveler with seatType=aisle and area=any returns aisle seats first', () => {
    const res = suggestSeats({}, { family: false, pax: [{ gender: 'M', age: 40, prefs: { seatType: 'aisle', area: 'any' } }] }, now, departureAt)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
  })

  it('15. solo traveler with seatType=any and area=rear picks J-row rear seats even if front occupied by same gender', () => {
    const seats = { A1: makeSeat('CONFIRMED', 'M') }
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'M', age: 30, prefs: { seatType: 'any', area: 'rear' } }] }, now, departureAt)
    expect(areaOf(res[0]!.seatIds[0]!)).toBe('rear')
  })

  it('16. solo traveler prefers front=1 when seat 1 free vs occupied skips to next best front window (4/A1)', () => {
    const seats = { '1': makeSeat('CONFIRMED', 'M') }
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'M', age: 30, prefs: { seatType: 'window', area: 'front' } }] }, now, departureAt)
    expect(['4', 'A1', 'A5', 'B1', 'B5']).toContain(res[0]!.seatIds[0]!)
  })

  // =========================================================================
  // BLOCK B: Gender Safety & 3-Seat Bench Overrides on Preferences (Cases 17–28)
  // =========================================================================
  it('17. female wanting front+window NEVER gets A1 if A2 is booked by Male', () => {
    const seats = { A2: makeSeat('CONFIRMED', 'M') }
    const pax = [{ gender: 'F' as const, age: 25, prefs: { seatType: 'window' as const, area: 'front' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('A1')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('18. male wanting front+window NEVER gets 4 if 3 on front 3-bench [2,3,4] is booked by Female', () => {
    const seats = { '3': makeSeat('CONFIRMED', 'F') }
    const pax = [{ gender: 'M' as const, age: 29, prefs: { seatType: 'window' as const, area: 'front' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('4')
      expect(s.seatIds).not.toContain('2')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('19. female wanting middle+window NEVER gets D5 when D3 (same 3-bench) is booked by Male', () => {
    const seats = { D3: makeSeat('CONFIRMED', 'M') }
    const pax = [{ gender: 'F' as const, age: 27, prefs: { seatType: 'window' as const, area: 'middle' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('D5')
      expect(s.seatIds).not.toContain('D4')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('20. solo female prefers aisle+front skips A2 when A1 is held (unexpired) by Male', () => {
    const seats = { A1: makeSeat('HELD', 'M', 180_000) }
    const pax = [{ gender: 'F' as const, age: 24, prefs: { seatType: 'aisle' as const, area: 'front' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('A2')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('21. expired Male hold on A1 allows Female wanting front+aisle to pick A2', () => {
    const seats = { A1: makeSeat('HELD', 'M', -5000) }
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'F', age: 24, prefs: { seatType: 'aisle', area: 'front' } }] }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    expect(isAisleSeat(res[0]!.seatIds[0]!)).toBe(true)
  })

  it('22. BLOCKED seats are ignored for gender restriction so adjacent window remains usable if free', () => {
    const seats = { A2: makeSeat('BLOCKED') }
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'F', age: 24, prefs: { seatType: 'window', area: 'front' } }] }, now, departureAt)
    expect(res.some((s) => s.seatIds.includes('A1') || s.seatIds.includes('4'))).toBe(true)
  })

  it('23. solo female prefers rear+window chooses next to another Female over empty seat when area+type tie', () => {
    const seats = { H2: makeSeat('CONFIRMED', 'F') }
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'F', age: 29, prefs: { seatType: 'window', area: 'rear' } }] }, now, departureAt)
    expect(res[0]!.seatIds[0]).toBe('H1')
    expect(res[0]!.reason).toBe('NEXT_TO_SAME_GENDER')
  })

  it('24. solo male prefers middle+window chooses D5 when D4 is Male (same-gender bonus + pref)', () => {
    const seats = { D4: makeSeat('CONFIRMED', 'M') }
    const res = suggestSeats(seats, { family: false, pax: [{ gender: 'M', age: 30, prefs: { seatType: 'window', area: 'middle' } }] }, now, departureAt)
    expect(res[0]!.seatIds[0]).toBe('D5')
    expect(res[0]!.reason).toBe('NEXT_TO_SAME_GENDER')
  })

  it('25. rear bench J1..J6 adjacency: J3 booked by Male blocks J2 & J4 for Female', () => {
    const seats = { J3: makeSeat('CONFIRMED', 'M') }
    const pax = [{ gender: 'F' as const, age: 25, prefs: { seatType: 'any' as const, area: 'rear' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('J2')
      expect(s.seatIds).not.toContain('J4')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('26. seat_public doc format (taken/held/blocked) works cleanly with preferences', () => {
    const publicSeats = normalizeSeats({
      taken: { '1': 'M', '4': 'M', A1: 'F' },
      held: { A2: { gender: 'F', expiresAt: now + 60_000 } },
      blocked: ['B1'],
    })
    const pax = [{ gender: 'M' as const, age: 28, prefs: { seatType: 'window' as const, area: 'front' as const } }]
    const res = suggestSeats(publicSeats, { family: false, pax }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    expect(res[0]!.seatIds).not.toContain('1')
    expect(res[0]!.seatIds).not.toContain('B1')
    assertGenderSafe(publicSeats, pax, res[0]!.seatIds)
  })

  it('27. fallback activates when all preferred area+type seats are taken', () => {
    const frontWindowSeats = ['1', '4', 'A1', 'A5', 'B1', 'B5', 'C1', 'C5']
    const seats = blockSeats(frontWindowSeats, 'CONFIRMED', 'M')
    const pax = [{ gender: 'M' as const, age: 26, prefs: { seatType: 'window' as const, area: 'front' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    assertGenderSafe(seats, pax, res[0]!.seatIds)
  })

  it('28. middle row preference falls back gracefully when rows D-G are completely booked', () => {
    const midSeats = ['D', 'E', 'F', 'G'].flatMap((r) => [1, 2, 3, 4, 5].map((c) => `${r}${c}`))
    const seats = blockSeats(midSeats, 'CONFIRMED', 'F')
    const pax = [{ gender: 'F' as const, age: 31, prefs: { seatType: 'window' as const, area: 'middle' as const } }]
    const res = suggestSeats(seats, { family: false, pax }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    assertGenderSafe(seats, pax, res[0]!.seatIds)
  })

  // =========================================================================
  // BLOCK C: Two Passengers (Same-Gender & Mixed-Gender + Split Prefs) (29–40)
  // =========================================================================
  it('29. 2 males both preferring front selects [2, 3] or [A1, A2] in front area', () => {
    const pax = [
      { gender: 'M' as const, age: 28, prefs: { area: 'front' as const } },
      { gender: 'M' as const, age: 29, prefs: { area: 'front' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'front')).toBe(true)
  })

  it('30. 2 females preferring rear selects rear pair (J1-J6 or H-I)', () => {
    const pax = [
      { gender: 'F' as const, age: 24, prefs: { area: 'rear' as const } },
      { gender: 'F' as const, age: 25, prefs: { area: 'rear' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'rear')).toBe(true)
  })

  it('31. 2 females preferring middle picks D1-D2 / E1-E2 / F1-F2 / G1-G2', () => {
    const pax = [
      { gender: 'F' as const, age: 24, prefs: { area: 'middle' as const } },
      { gender: 'F' as const, age: 25, prefs: { area: 'middle' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'middle')).toBe(true)
  })

  it('32. 2 same-gender pax: Pax0 prefers window, Pax1 prefers aisle -> prioritizes [row1, row2] with Pax0 at window!', () => {
    const pax = [
      { gender: 'M' as const, age: 30, prefs: { seatType: 'window' as const, area: 'front' as const } },
      { gender: 'M' as const, age: 28, prefs: { seatType: 'aisle' as const, area: 'front' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(isWindowSeat(res[0]!.seatIds[0]!)).toBe(true)
    expect(isAisleSeat(res[0]!.seatIds[1]!)).toBe(true)
  })

  it('33. 2 mixed-gender pax both preferring front+aisle -> recommends across-aisle front/row A-C pair', () => {
    const pax = [
      { gender: 'M' as const, age: 32, prefs: { seatType: 'aisle' as const, area: 'front' as const } },
      { gender: 'F' as const, age: 29, prefs: { seatType: 'aisle' as const, area: 'front' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    const top = res[0]!.seatIds
    expect(top.every((s) => areaOf(s) === 'front')).toBe(true)
    // Never adjacent
    expect(neighbours(top[0]!)).not.toContain(top[1]!)
  })

  it('34. 2 mixed-gender pax both preferring window -> never places them adjacent and avoids shared 3-bench', () => {
    const pax = [
      { gender: 'M' as const, age: 34, prefs: { seatType: 'window' as const, area: 'middle' as const } },
      { gender: 'F' as const, age: 30, prefs: { seatType: 'window' as const, area: 'middle' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    for (const s of res) {
      assertGenderSafe({}, pax, s.seatIds)
      if (isThreeSeatSide(s.seatIds[0]!) && isThreeSeatSide(s.seatIds[1]!)) {
        expect(threeSeatBenchOf(s.seatIds[0]!)).not.toContain(s.seatIds[1]!)
      }
    }
  })

  it('35. 2 mixed-gender pax preferring middle area -> places across aisle in D-G (e.g. D2 & D3)', () => {
    const pax = [
      { gender: 'M' as const, age: 27, prefs: { area: 'middle' as const, seatType: 'aisle' as const } },
      { gender: 'F' as const, age: 25, prefs: { area: 'middle' as const, seatType: 'aisle' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'middle')).toBe(true)
    expect(neighbours(res[0]!.seatIds[0]!)).not.toContain(res[0]!.seatIds[1]!)
  })

  it('36. 2 mixed-gender pax (men + women together) preferring rear area -> suggests Rear Bench J1..J6 together cleanly', () => {
    const pax = [
      { gender: 'M' as const, age: 27, prefs: { area: 'rear' as const } },
      { gender: 'F' as const, age: 25, prefs: { area: 'rear' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => s.startsWith('J'))).toBe(true)
    const evalRes = evaluate(
      {},
      { family: true, pax: pax.map((p, i) => ({ seatId: res[0]!.seatIds[i]!, gender: p.gender, age: p.age })) },
      now,
      departureAt
    )
    expect(evalRes.ok).toBe(true)
  })

  it('37. 2 mixed-gender pax with opposite per-seat prefs (Pax0=aisle/front, Pax1=aisle/front) when [1,2] & [A2,A3] free', () => {
    const seats = { '1': makeSeat('CONFIRMED', 'M') }
    const pax = [
      { gender: 'M' as const, age: 29, prefs: { seatType: 'aisle' as const, area: 'front' as const } },
      { gender: 'F' as const, age: 27, prefs: { seatType: 'aisle' as const, area: 'front' as const } },
    ]
    const res = suggestSeats(seats, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds).toEqual(expect.arrayContaining(['A2', 'A3']))
  })

  it('38. 2 females: 3-bench pair [A4, A5] allowed if A3 is free or Female, blocked if A3 is Male', () => {
    const seats = { A1: makeSeat('CONFIRMED', 'F'), B1: makeSeat('CONFIRMED', 'F'), C1: makeSeat('CONFIRMED', 'F'), A3: makeSeat('CONFIRMED', 'M'), '2': makeSeat('CONFIRMED', 'M') }
    const pax = [
      { gender: 'F' as const, age: 22, prefs: { area: 'front' as const } },
      { gender: 'F' as const, age: 24, prefs: { area: 'front' as const } },
    ]
    const res = suggestSeats(seats, { family: true, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('A4')
      expect(s.seatIds).not.toContain('A5')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('39. 2 males preferring window+rear avoids J2-J3 if J4-J5 occupied by Female, picks J1/J2? safe rear pair', () => {
    const seats = { J4: makeSeat('CONFIRMED', 'F') }
    const pax = [
      { gender: 'M' as const, age: 30, prefs: { seatType: 'window' as const, area: 'rear' as const } },
      { gender: 'M' as const, age: 32, prefs: { area: 'rear' as const } },
    ]
    const res = suggestSeats(seats, { family: true, pax }, now, departureAt)
    for (const s of res) {
      expect(s.seatIds).not.toContain('J3')
      expect(s.seatIds).not.toContain('J5')
      assertGenderSafe(seats, pax, s.seatIds)
    }
  })

  it('40. 2-pax when left side (cols 1-2) completely booked falls back to right 3-bench pairs cleanly', () => {
    const leftSeats = ALL_SEAT_ROWS.flatMap((r) => [`${r}1`, `${r}2`])
    const seats = blockSeats([...leftSeats, '1', '2', '3', '4', 'J1', 'J2', 'J3', 'J4', 'J5', 'J6'], 'CONFIRMED', 'M')
    const pax = [
      { gender: 'M' as const, age: 25, prefs: { area: 'middle' as const } },
      { gender: 'M' as const, age: 26, prefs: { area: 'middle' as const } },
    ]
    const res = suggestSeats(seats, { family: true, pax }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'middle')).toBe(true)
  })

  // =========================================================================
  // BLOCK D: Multi-Passenger Groups (3–6 Pax), Edge Counts & Invariants (41–50)
  // =========================================================================
  it('41. 3 same-gender males preferring middle picks [D3,D4,D5] / [E3,E4,E5] / etc.', () => {
    const pax = [
      { gender: 'M' as const, age: 25, prefs: { area: 'middle' as const } },
      { gender: 'M' as const, age: 26, prefs: { area: 'middle' as const } },
      { gender: 'M' as const, age: 27, prefs: { area: 'middle' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'middle')).toBe(true)
  })

  it('42. rear bench J1..J6 preference: 3 males prefer J1..J6 while 3 females prefer H/I over J1..J6 when available', () => {
    const malePax = [
      { gender: 'M' as const, age: 25, prefs: { area: 'rear' as const } },
      { gender: 'M' as const, age: 26, prefs: { area: 'rear' as const } },
      { gender: 'M' as const, age: 27, prefs: { area: 'rear' as const } },
    ]
    const maleRes = suggestSeats({}, { family: true, pax: malePax }, now, departureAt)
    expect(maleRes[0]!.seatIds.every((s) => s.startsWith('J'))).toBe(true)

    const femalePax = [
      { gender: 'F' as const, age: 25, prefs: { area: 'rear' as const } },
      { gender: 'F' as const, age: 26, prefs: { area: 'rear' as const } },
      { gender: 'F' as const, age: 27, prefs: { area: 'rear' as const } },
    ]
    const femaleRes = suggestSeats({}, { family: true, pax: femalePax }, now, departureAt)
    expect(femaleRes[0]!.seatIds.every((s) => s.startsWith('H') || s.startsWith('I'))).toBe(true)
  })

  it('43. 3 mixed-gender (2F + 1M) preferring front separates 2F on left & 1M across aisle in [2,3,1] or [A1,A2,A3]', () => {
    const pax = [
      { gender: 'F' as const, age: 30, prefs: { area: 'front' as const } },
      { gender: 'F' as const, age: 28, prefs: { area: 'front' as const } },
      { gender: 'M' as const, age: 32, prefs: { area: 'front' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res.length).toBeGreaterThan(0)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'front')).toBe(true)
    assertGenderSafe({}, pax, res[0]!.seatIds)
  })

  it('44. 3 mixed-gender (2M + 1F) preferring middle puts 2M on D1-D2 and 1F on D3 cleanly', () => {
    const pax = [
      { gender: 'M' as const, age: 30, prefs: { area: 'middle' as const } },
      { gender: 'M' as const, age: 28, prefs: { area: 'middle' as const } },
      { gender: 'F' as const, age: 27, prefs: { area: 'middle' as const } },
    ]
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'middle')).toBe(true)
    assertGenderSafe({}, pax, res[0]!.seatIds)
  })

  it('45. 4-pax rear priority: 4 males prefer J1..J6 rear quartet while 4 females prefer H/I 2x2 over J1..J6', () => {
    const malePax = Array.from({ length: 4 }, () => ({ gender: 'M' as const, age: 26, prefs: { area: 'rear' as const } }))
    const maleRes = suggestSeats({}, { family: true, pax: malePax }, now, departureAt)
    expect(maleRes[0]!.seatIds.every((s) => s.startsWith('J'))).toBe(true)

    const femalePax = Array.from({ length: 4 }, () => ({ gender: 'F' as const, age: 26, prefs: { area: 'rear' as const } }))
    const femaleRes = suggestSeats({}, { family: true, pax: femalePax }, now, departureAt)
    expect(femaleRes[0]!.seatIds.every((s) => s.startsWith('H') || s.startsWith('I'))).toBe(true)
  })

  it('46. 4 same-gender pax preferring middle picks 2x2 middle left block (e.g. D1,D2,E1,E2)', () => {
    const pax = Array.from({ length: 4 }, () => ({ gender: 'M' as const, age: 26, prefs: { area: 'middle' as const } }))
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'middle')).toBe(true)
  })

  it('47. 5 same-gender pax preferring front uses front row + A1 ([1,2,3,4,A1]) or Row A full', () => {
    const pax = Array.from({ length: 5 }, () => ({ gender: 'M' as const, age: 26, prefs: { area: 'front' as const } }))
    const res = suggestSeats({}, { family: true, pax }, now, departureAt)
    expect(res[0]!.seatIds.every((s) => areaOf(s) === 'front')).toBe(true)
  })

  it('48. 6 mixed-gender pax: allows J1..J6 together when family=true (area any/rear), honors middle pref, and separates blocks when family=false', () => {
    const anyPrefPax = [
      { gender: 'M' as const, age: 35, prefs: { area: 'any' as const } },
      { gender: 'M' as const, age: 32, prefs: { area: 'any' as const } },
      { gender: 'M' as const, age: 29, prefs: { area: 'any' as const } },
      { gender: 'F' as const, age: 28, prefs: { area: 'any' as const } },
      { gender: 'F' as const, age: 26, prefs: { area: 'any' as const } },
      { gender: 'F' as const, age: 24, prefs: { area: 'any' as const } },
    ]
    const familyAnyRes = suggestSeats({}, { family: true, pax: anyPrefPax }, now, departureAt)
    expect(familyAnyRes.length).toBeGreaterThan(0)
    expect(familyAnyRes[0]!.seatIds.every((id) => id.startsWith('J'))).toBe(true)

    const midPrefPax = anyPrefPax.map((p) => ({ ...p, prefs: { area: 'middle' as const } }))
    const nonFamilyRes = suggestSeats({}, { family: false, pax: midPrefPax }, now, departureAt)
    expect(nonFamilyRes.length).toBeGreaterThan(0)
    expect(nonFamilyRes[0]!.seatIds.every((id) => areaOf(id) === 'middle')).toBe(true)
    for (const s of nonFamilyRes) {
      assertGenderSafe({}, midPrefPax, s.seatIds)
    }
  })

  it('49. boundary passenger counts 0 and 7 return [] safely without crashing', () => {
    expect(suggestSeats({}, { family: false, pax: [] }, now, departureAt)).toEqual([])
    expect(
      suggestSeats(
        {},
        {
          family: true,
          pax: Array.from({ length: 7 }, () => ({ gender: 'M' as const, age: 25, prefs: { seatType: 'window' as const } })),
        },
        now,
        departureAt
      )
    ).toEqual([])
  })

  it('50. returns at most 3 deduplicated suggestions sorted descending by score with unique seat IDs', () => {
    const prefs: Prefs = { seatType: 'window', area: 'front' }
    const res = suggestSeats(
      {},
      { family: true, pax: [{ gender: 'M', age: 25, prefs }, { gender: 'M', age: 27, prefs }] },
      now,
      departureAt
    )
    expect(res.length).toBeLessThanOrEqual(3)
    expect(res.length).toBeGreaterThan(0)
    for (let i = 0; i < res.length; i++) {
      expect(new Set(res[i]!.seatIds).size).toBe(res[i]!.seatIds.length)
      if (i > 0) {
        expect(res[i - 1]!.score).toBeGreaterThanOrEqual(res[i]!.score)
      }
    }
  })
})

describe('Passenger preferences on the assigned coach', () => {
  it.each([
    { template: BUS_33_TEMPLATE, expected: ['21', '24', '25', '28'], aisle: ['22', '23', '26', '27'], frontAisle: '2', neighbour: '1' },
    { template: BUS_44_TEMPLATE, expected: ['G1', 'G4', 'H1', 'H4', 'I1', 'I4', 'J1', 'J5'], aisle: ['G2', 'G3', 'H2', 'H3', 'I2', 'I3'], frontAisle: 'A2', neighbour: 'A1' },
  ])('prioritizes window and aisle preferences on $template.id', ({ template, expected, aisle, frontAisle, neighbour }) => {
    const find = (prefs: Prefs, seatStates: Record<string, SeatState> = {}) => suggestAdminOfficeSeats({
      templateId: template.id,
      seatStates,
      count: 1,
      genders: ['M'],
      passengerPreferences: [prefs],
    })

    const rearWindow = find({ area: 'rear', seatType: 'window' })
    const rearAisle = find({ area: 'rear', seatType: 'aisle' })
    expect(expected).toContain(rearWindow[0]?.seatIds[0])
    expect(aisle).toContain(rearAisle[0]?.seatIds[0])

    // An expired hold neither blocks a neighbouring seat nor counts as a live neighbour.
    const seatStates: Record<string, SeatState> = Object.fromEntries(
      template.allSeatIds.filter((seat) => seat !== frontAisle)
        .map((seat) => [seat, { state: 'BLOCKED' as const }])
    )
    seatStates[neighbour] = { state: 'HELD', gender: 'F', holdExpiresAt: Date.now() - 1000 }
    const front = find({ area: 'front', seatType: 'aisle' }, seatStates)
    expect(front[0]?.seatIds).toEqual([frontAisle])
    expect(evaluate(seatStates, {
      template, pax: [{ seatId: frontAisle, gender: 'M', age: 30 }],
    }, Date.now()).ok).toBe(true)
  })

  it('gives first priority to front seats for males and only suggests J-line once front/main seats are fulfilled', () => {
    const now = Date.now()
    const recommend = (seatStates: Record<string, SeatState>, prefs?: Prefs) =>
      suggestSeats(seatStates, { family: false, pax: [{ gender: 'M', age: 30, prefs }] },
        now, now + 86400000, BUS_55_TEMPLATE)[0]?.seatIds

    expect(recommend({})).toEqual(['1'])
    expect(recommend({}, { seatType: 'aisle', area: 'any' })).toEqual(['2'])
    expect(recommend({ '1': { state: 'BLOCKED' } })).toEqual(['2'])
    expect(recommend({ '1': { state: 'HELD', gender: 'F', holdExpiresAt: now - 1 } })).toEqual(['1'])
    expect(recommend({}, { seatType: 'window', area: 'rear' })).toEqual(['J1'])
    // Partial booking on coach still prioritizes open front seat '1' instead of jumping to J1
    expect(recommend({ D4: { state: 'CONFIRMED', gender: 'F' } })).toEqual(['1'])

    // Once all front and A..I regular seats are fulfilled, solo male suggestion picks J-line ('J1')
    const allMainFulfilled: Record<string, SeatState> = {}
    for (const seat of BUS_55_TEMPLATE.allSeatIds) {
      if (!BUS_55_TEMPLATE.rearBench.includes(seat)) {
        allMainFulfilled[seat] = { state: 'CONFIRMED', gender: 'M' }
      }
    }
    expect(recommend(allMainFulfilled)).toEqual(['J1'])
  })

  it('keeps 55-seat suggestions within the assigned seat map before ranking', () => {
    const now = Date.now()
    const onlyFree = 'A1'
    const seatStates = Object.fromEntries(BUS_55_TEMPLATE.allSeatIds
      .filter((seat) => seat !== onlyFree)
      .map((seat) => [seat, { state: 'BLOCKED' as const }]))
    const results = suggestSeats(seatStates, { family: false, pax: [{ gender: 'F', age: 25 }] },
      now, now + 86400000, BUS_55_TEMPLATE)
    expect(results.map(({ seatIds }) => seatIds)).toEqual([[onlyFree]])
  })
})
