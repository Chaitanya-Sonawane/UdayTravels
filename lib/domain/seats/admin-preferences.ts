import {
  getBusTemplate,
  type BusLayoutTemplate,
  type BusTemplateId,
} from './bus-templates'
import type { Prefs, SeatState } from './rules'

export type AdminSeatGenderInput = 'M' | 'F' | 'optional'

export type AdminPreferenceMode =
  | 'auto'
  | 'family_nearby'
  | 'one_column'
  | 'straight_column'
  | 'front'
  | 'rear'

export interface AdminSeatSuggestion {
  seatIds: string[]
  label: string
  strategy:
    | 'THREE_NEARBY_BENCH'
    | 'THREE_NEARBY_CLUSTER'
    | 'ONE_COLUMN_BLOCK'
    | 'STRAIGHT_COLUMN'
    | 'FRONT_BLOCK'
    | 'REAR_BENCH'
    | 'PAIR_BLOCK'
    | 'SINGLE_BEST'
    | 'FALLBACK_AVAILABLE'
  score: number
}

function isSeatAvailable(seatStates: Record<string, SeatState>, seatId: string): boolean {
  const entry = seatStates[seatId]
  if (!entry) return true
  if (entry.state === 'AVAILABLE') return true
  if (entry.state === 'HELD' && entry.holdExpiresAt && entry.holdExpiresAt <= Date.now()) {
    return true
  }
  return false
}

/**
 * Checks whether placing a passenger with `gender` in `seatId` conflicts with
 * an already-booked stranger on the bus (or another passenger in the same booking
 * when NOT in a family group).
 */
function hasStrangerGenderConflict(
  template: BusLayoutTemplate,
  seatStates: Record<string, SeatState>,
  seatId: string,
  gender: AdminSeatGenderInput
): boolean {
  if (gender === 'optional') return false
  const adjSeats = template.adjacentSeatsOf(seatId)
  for (const adj of adjSeats) {
    const existing = seatStates[adj]
    if (!existing || isSeatAvailable(seatStates, adj)) continue
    if (existing.state === 'CONFIRMED' || existing.state === 'HELD') {
      if (existing.gender && existing.gender !== gender) {
        return true
      }
    }
  }
  return false
}

function canAssignSeatsCleanly(
  template: BusLayoutTemplate,
  seatStates: Record<string, SeatState>,
  seatIds: string[],
  genders: AdminSeatGenderInput[],
  isFamily: boolean
): boolean {
  if (new Set(seatIds).size !== seatIds.length) return false

  for (let i = 0; i < seatIds.length; i++) {
    const sId = seatIds[i]!
    const g = genders[i] ?? 'optional'
    if (!isSeatAvailable(seatStates, sId)) return false
    if (hasStrangerGenderConflict(template, seatStates, sId, g)) return false
  }

  // Non-family bookings must still avoid placing Male & Female co-passengers adjacent
  if (!isFamily) {
    for (let i = 0; i < seatIds.length; i++) {
      const sA = seatIds[i]!
      const gA = genders[i] ?? 'optional'
      if (gA === 'optional') continue
      const adj = template.adjacentSeatsOf(sA)
      for (let j = 0; j < seatIds.length; j++) {
        if (i === j) continue
        const sB = seatIds[j]!
        const gB = genders[j] ?? 'optional'
        if (gB !== 'optional' && gA !== gB && adj.includes(sB)) {
          return false
        }
      }
    }
  }

  return true
}

/**
 * Generates ordered, preference-aware seat recommendations for office manual booking:
 * - 3 passengers (family/group): prioritizes 3 nearby seats (3-seat bench or 2+1 adjacent cluster)
 * - 4 or 5 passengers (family/group): prioritizes ONE column side block (e.g. A1,A2,B1,B2 or A3,A4,B3,B4 / A3,A4,A5,B3,B4)
 *   and also provides straight vertical column options (e.g. A1,B1,C1,D1).
 * - 1 or 2 passengers: standard safe pair/single suggestions respecting preferences.
 */
export function suggestAdminOfficeSeats(params: {
  templateId?: BusTemplateId | string | null
  seatStates: Record<string, SeatState>
  count: number
  genders?: AdminSeatGenderInput[]
  isFamily?: boolean
  preference?: AdminPreferenceMode
  passengerPreferences?: (Prefs | undefined)[]
}): AdminSeatSuggestion[] {
  const count = Math.max(1, Math.min(10, Math.floor(params.count)))
  const template = getBusTemplate(params.templateId)
  const isFamily =
    params.isFamily ?? (count >= 3 || Boolean(params.genders?.some((g) => g === 'optional')))
  const pref: AdminPreferenceMode = params.preference || 'auto'

  const genders: AdminSeatGenderInput[] = Array.from({ length: count }, (_, idx) => {
    return params.genders?.[idx] ?? (isFamily ? 'optional' : 'M')
  })

  const positions = new Map<string, { area: Prefs['area']; window: boolean; aisle: boolean }>()
  if (params.passengerPreferences?.some(Boolean)) {
    const frontRows = Math.ceil(template.rows.length / 3)
    const rearRows = Math.floor(template.rows.length / 3)
    const addRow = (left: string[], right: string[], area: Prefs['area']) => {
      left.forEach((seat, index) => {
        positions.set(seat, { area, window: index === 0, aisle: index === left.length - 1 && left.length > 1 })
      })
      right.forEach((seat, index) => {
        positions.set(seat, { area, window: index === right.length - 1, aisle: index === 0 })
      })
    }
    if (template.frontRow) addRow(template.frontRow.leftSeats, template.frontRow.rightSeats, 'front')
    template.rows.forEach((row, index) => addRow(
      row.leftSeats,
      row.rightSeats,
      index < frontRows ? 'front' : index >= template.rows.length - rearRows ? 'rear' : 'middle'
    ))
    template.rearBench.forEach((seat, index) => positions.set(seat, {
      area: 'rear', window: index === 0 || index === template.rearBench.length - 1, aisle: false,
    }))
  }

  const rearBenchSet = new Set(template.rearBench)
  const frontSeatSet = new Set(template.frontSeats)
  const rowIndexBySeat = new Map<string, number>()
  template.rows.forEach((r, rIdx) => {
    r.leftSeats.forEach((s) => rowIndexBySeat.set(s, rIdx))
    r.rightSeats.forEach((s) => rowIndexBySeat.set(s, rIdx))
  })
  const wantsRear =
    pref === 'rear' || Boolean(params.passengerPreferences?.some((p) => p?.area === 'rear'))
  const wantsMiddle = Boolean(params.passengerPreferences?.some((p) => p?.area === 'middle'))
  const allFemale = genders.every((g) => g === 'F')

  const results: AdminSeatSuggestion[] = []
  const seen = new Map<string, number>()

  const pushCandidate = (
    seatIds: string[],
    baseScore: number,
    label: string,
    strategy: AdminSeatSuggestion['strategy']
  ) => {
    if (seatIds.length !== count) return
    if (!canAssignSeatsCleanly(template, params.seatStates, seatIds, genders, isFamily)) return

    let bonus = 0
    if (pref === 'front') {
      const frontishCount = seatIds.filter(
        (s) =>
          template.frontSeats.includes(s) ||
          template.rows.slice(0, 3).some((r) => r.leftSeats.includes(s) || r.rightSeats.includes(s))
      ).length
      bonus += frontishCount * 35
    } else if (pref === 'rear') {
      const rearCount = seatIds.filter(
        (s) =>
          template.rearBench.includes(s) ||
          template.rows.slice(-3).some((r) => r.leftSeats.includes(s) || r.rightSeats.includes(s))
      ).length
      bonus += rearCount * 35
    } else if (pref === 'one_column' && (strategy === 'ONE_COLUMN_BLOCK' || strategy === 'STRAIGHT_COLUMN')) {
      bonus += 120
    } else if (pref === 'straight_column' && strategy === 'STRAIGHT_COLUMN') {
      bonus += 180
    } else if (
      pref === 'family_nearby' &&
      (strategy === 'THREE_NEARBY_BENCH' ||
        strategy === 'THREE_NEARBY_CLUSTER' ||
        strategy === 'ONE_COLUMN_BLOCK')
    ) {
      bonus += 100
    }

    // First priority to front seats when passenger has not opted for middle/rear
    let frontOrderBonus = 0
    if (!wantsRear && !wantsMiddle) {
      let rowScoreSum = 0
      for (const s of seatIds) {
        if (frontSeatSet.has(s)) {
          rowScoreSum += 22
        } else {
          const rIdx = rowIndexBySeat.get(s)
          if (rIdx !== undefined) {
            rowScoreSum += Math.max(2, 20 - rIdx * 2)
          }
        }
      }
      frontOrderBonus = Math.round(rowScoreSum / count)
    }

    // Defer J-line / rear bench until all front & regular seats are fulfilled (unless rear chosen or exact full-bench group)
    let rearDeferDelta = 0
    const rearCount = seatIds.filter((s) => rearBenchSet.has(s)).length
    if (rearCount > 0 && !wantsRear && !(isFamily && count === template.rearBench.length && genders.some((g) => g === 'M') && genders.some((g) => g === 'F'))) {
      rearDeferDelta = allFemale ? -(180 + 45 * rearCount) : -(120 + 30 * rearCount)
    }

    const passengerBonus = seatIds.reduce((total, seat, index) => {
      const wanted = params.passengerPreferences?.[index]
      const position = positions.get(seat)
      if (!wanted || !position) return total
      const matchesType = (wanted.seatType === 'window' && position.window) ||
        (wanted.seatType === 'aisle' && position.aisle)
      return total + (matchesType ? 100 : 0) + (wanted.area === position.area ? 100 : 0)
    }, 0)
    const score = baseScore + bonus + frontOrderBonus + rearDeferDelta + passengerBonus
    const key = [...seatIds].sort().join(',')
    const prevIdx = seen.get(key)
    if (prevIdx !== undefined) {
      const prev = results[prevIdx]
      if (prev && score > prev.score) {
        results[prevIdx] = { seatIds, label, strategy, score }
      }
      return
    }
    seen.set(key, results.length)
    results.push({ seatIds, label, strategy, score })
  }

  const rows = template.rows

  // CASE 1: Single seat
  if (count === 1) {
    const g = genders[0] || 'M'
    for (const sId of template.allSeatIds) {
      if (!isSeatAvailable(params.seatStates, sId)) continue
      const adj = template.adjacentSeatsOf(sId)
      const sameGenderAdj =
        g !== 'optional' &&
        adj.some((a) => !isSeatAvailable(params.seatStates, a) && params.seatStates[a]?.gender === g)
      pushCandidate(
        [sId],
        sameGenderAdj ? 300 : 220,
        sameGenderAdj ? `Seat ${sId} (Same-Gender Nearby)` : `Seat ${sId} (Best Available)`,
        'SINGLE_BEST'
      )
    }
  }

  // CASE 2: Two seats
  else if (count === 2) {
    const explicitMixedNonFamily =
      !isFamily && genders[0] !== 'optional' && genders[1] !== 'optional' && genders[0] !== genders[1]

    if (!explicitMixedNonFamily) {
      for (const r of rows) {
        if (r.leftSeats.length >= 2) {
          pushCandidate(
            [r.leftSeats[0]!, r.leftSeats[1]!],
            450,
            `Row ${r.rowLabel} Left Pair (${r.leftSeats[0]}, ${r.leftSeats[1]})`,
            'PAIR_BLOCK'
          )
        }
        if (r.rightSeats.length >= 2) {
          pushCandidate(
            [r.rightSeats[0]!, r.rightSeats[1]!],
            430,
            `Row ${r.rowLabel} Right Pair (${r.rightSeats[0]}, ${r.rightSeats[1]})`,
            'PAIR_BLOCK'
          )
        }
      }
      if (template.frontRow && template.frontRow.rightSeats.length >= 2) {
        pushCandidate(
          [template.frontRow.rightSeats[0]!, template.frontRow.rightSeats[1]!],
          435,
          `Front Pair (${template.frontRow.rightSeats[0]}, ${template.frontRow.rightSeats[1]})`,
          'FRONT_BLOCK'
        )
      }
    }

    // Across aisle pairs (always valid for mixed couples / family)
    for (const r of rows) {
      const lInner = r.leftSeats[r.leftSeats.length - 1]
      const rInner = r.rightSeats[0]
      if (lInner && rInner) {
        pushCandidate(
          [lInner, rInner],
          explicitMixedNonFamily ? 460 : 370,
          `Row ${r.rowLabel} Across-Aisle (${lInner}, ${rInner})`,
          'PAIR_BLOCK'
        )
      }
    }

    for (let i = 0; i <= template.rearBench.length - 2; i++) {
      const pair = template.rearBench.slice(i, i + 2)
      pushCandidate(pair, 390, `Rear Bench (${pair.join(', ')})`, 'REAR_BENCH')
    }
  }

  // CASE 3: Three seats — Family / 3 Nearby Seats Priority
  else if (count === 3) {
    // Priority 1: Same 3-seat right bench (e.g., A3, A4, A5 in 2+3 coach)
    for (const r of rows) {
      if (r.rightSeats.length >= 3) {
        const trio = r.rightSeats.slice(0, 3)
        pushCandidate(
          trio,
          560,
          `Row ${r.rowLabel} 3-Seat Family Bench (${trio.join(', ')})`,
          'THREE_NEARBY_BENCH'
        )
      }
    }

    // Front 3-seat bench (2, 3, 4)
    if (template.frontRow && template.frontRow.rightSeats.length >= 3) {
      const front3 = template.frontRow.rightSeats.slice(0, 3)
      pushCandidate(
        front3,
        545,
        `Front 3 Nearby Seats (${front3.join(', ')})`,
        'THREE_NEARBY_BENCH'
      )
    }

    // Priority 2: 3 nearby seats across two consecutive rows in same side/column
    for (let i = 0; i < rows.length - 1; i++) {
      const r1 = rows[i]!
      const r2 = rows[i + 1]!
      if (r1.leftSeats.length >= 2 && r2.leftSeats[0]) {
        const leftLShape = [r1.leftSeats[0]!, r1.leftSeats[1]!, r2.leftSeats[0]!]
        pushCandidate(
          leftLShape,
          515,
          `Left Column 3 Nearby (${leftLShape.join(', ')})`,
          'THREE_NEARBY_CLUSTER'
        )
      }
      if (r1.rightSeats.length >= 2 && r2.rightSeats[0]) {
        const rightLShape = [r1.rightSeats[0]!, r1.rightSeats[1]!, r2.rightSeats[0]!]
        pushCandidate(
          rightLShape,
          505,
          `Right Column 3 Nearby (${rightLShape.join(', ')})`,
          'THREE_NEARBY_CLUSTER'
        )
      }
    }

    // Priority 3: Same-row 2+1 across aisle (e.g. A1, A2, A3)
    for (const r of rows) {
      if (r.leftSeats.length >= 2 && r.rightSeats[0]) {
        const across3 = [r.leftSeats[0]!, r.leftSeats[1]!, r.rightSeats[0]!]
        pushCandidate(
          across3,
          495,
          `Row ${r.rowLabel} 3 Nearby Across Aisle (${across3.join(', ')})`,
          'THREE_NEARBY_CLUSTER'
        )
      }
    }

    // Priority 4: 3 consecutive Rear Bench seats
    for (let i = 0; i <= template.rearBench.length - 3; i++) {
      const trio = template.rearBench.slice(i, i + 3)
      pushCandidate(trio, 480, `Rear Bench 3 Nearby (${trio.join(', ')})`, 'REAR_BENCH')
    }
  }

  // CASE 4 or 5: Family / One-Column Preference ("one colu pref")
  else if (count === 4 || count === 5) {
    if (count === 4) {
      // Priority 1: Left 2-seat column across 2 adjacent rows (A1, A2, B1, B2)
      for (let i = 0; i < rows.length - 1; i++) {
        const r1 = rows[i]!
        const r2 = rows[i + 1]!
        if (r1.leftSeats.length >= 2 && r2.leftSeats.length >= 2) {
          const leftCol4 = [r1.leftSeats[0]!, r1.leftSeats[1]!, r2.leftSeats[0]!, r2.leftSeats[1]!]
          pushCandidate(
            leftCol4,
            580,
            `Left Column Block (${leftCol4.join(', ')})`,
            'ONE_COLUMN_BLOCK'
          )
        }
        // Right 2-seat column across 2 adjacent rows (A3, A4, B3, B4 or A4, A5, B4, B5)
        if (r1.rightSeats.length >= 2 && r2.rightSeats.length >= 2) {
          const rightCol4 = [r1.rightSeats[0]!, r1.rightSeats[1]!, r2.rightSeats[0]!, r2.rightSeats[1]!]
          pushCandidate(
            rightCol4,
            565,
            `Right Column Block (${rightCol4.join(', ')})`,
            'ONE_COLUMN_BLOCK'
          )
          if (r1.rightSeats.length >= 3 && r2.rightSeats.length >= 3) {
            const rightWindow4 = [r1.rightSeats[1]!, r1.rightSeats[2]!, r2.rightSeats[1]!, r2.rightSeats[2]!]
            pushCandidate(
              rightWindow4,
              555,
              `Right Window Column Block (${rightWindow4.join(', ')})`,
              'ONE_COLUMN_BLOCK'
            )
          }
        }
      }

      // Priority 2: Straight Single Vertical Column (4 consecutive rows, exact same seat slot: A1, B1, C1, D1 / A5, B5, C5, D5)
      for (let i = 0; i <= rows.length - 4; i++) {
        const slice4 = rows.slice(i, i + 4)
        const leftWin4 = slice4.map((r) => r.leftSeats[0]).filter((x): x is string => Boolean(x))
        if (leftWin4.length === 4) {
          pushCandidate(leftWin4, 520, `Single Left Window Column (${leftWin4.join(', ')})`, 'STRAIGHT_COLUMN')
        }
        const rightWin4 = slice4
          .map((r) => r.rightSeats[r.rightSeats.length - 1])
          .filter((x): x is string => Boolean(x))
        if (rightWin4.length === 4) {
          pushCandidate(rightWin4, 515, `Single Right Window Column (${rightWin4.join(', ')})`, 'STRAIGHT_COLUMN')
        }
      }

      // Priority 3: Front row 4 seats (1, 2, 3, 4) & Rear bench quartets (J1..J4)
      if (template.frontSeats.length >= 4) {
        const f4 = template.frontSeats.slice(0, 4)
        pushCandidate(f4, 500, `Front Row (${f4.join(', ')})`, 'FRONT_BLOCK')
      }
      for (let i = 0; i <= template.rearBench.length - 4; i++) {
        const r4 = template.rearBench.slice(i, i + 4)
        pushCandidate(r4, 485, `Rear Bench (${r4.join(', ')})`, 'REAR_BENCH')
      }
    } else {
      // count === 5: One-column family block across adjacent rows
      for (let i = 0; i < rows.length - 2; i++) {
        const r1 = rows[i]!
        const r2 = rows[i + 1]!
        const r3 = rows[i + 2]!
        if (r1.leftSeats.length >= 2 && r2.leftSeats.length >= 2 && r3.leftSeats[0]) {
          const leftCol5 = [
            r1.leftSeats[0]!,
            r1.leftSeats[1]!,
            r2.leftSeats[0]!,
            r2.leftSeats[1]!,
            r3.leftSeats[0]!,
          ]
          pushCandidate(
            leftCol5,
            580,
            `Left Column Block (${leftCol5.join(', ')})`,
            'ONE_COLUMN_BLOCK'
          )
        }
        if (r1.rightSeats.length >= 2 && r2.rightSeats.length >= 2 && r3.rightSeats[0]) {
          const rightCol5 = [
            r1.rightSeats[0]!,
            r1.rightSeats[1]!,
            r2.rightSeats[0]!,
            r2.rightSeats[1]!,
            r3.rightSeats[0]!,
          ]
          pushCandidate(
            rightCol5,
            560,
            `Right Column Block (${rightCol5.join(', ')})`,
            'ONE_COLUMN_BLOCK'
          )
        }
      }

      // 3-seat side + 2 from next row on same Right Column (2+3 coach)
      for (let i = 0; i < rows.length - 1; i++) {
        const r1 = rows[i]!
        const r2 = rows[i + 1]!
        if (r1.rightSeats.length >= 3 && r2.rightSeats.length >= 2) {
          const rightBench5 = [
            r1.rightSeats[0]!,
            r1.rightSeats[1]!,
            r1.rightSeats[2]!,
            r2.rightSeats[0]!,
            r2.rightSeats[1]!,
          ]
          pushCandidate(
            rightBench5,
            590,
            `Right Column 3+2 Block (${rightBench5.join(', ')})`,
            'ONE_COLUMN_BLOCK'
          )
        }
      }

      // Straight single vertical column of 5
      for (let i = 0; i <= rows.length - 5; i++) {
        const slice5 = rows.slice(i, i + 5)
        const leftWin5 = slice5.map((r) => r.leftSeats[0]).filter((x): x is string => Boolean(x))
        if (leftWin5.length === 5) {
          pushCandidate(leftWin5, 520, `Single Left Window Column (${leftWin5.join(', ')})`, 'STRAIGHT_COLUMN')
        }
        const rightWin5 = slice5
          .map((r) => r.rightSeats[r.rightSeats.length - 1])
          .filter((x): x is string => Boolean(x))
        if (rightWin5.length === 5) {
          pushCandidate(rightWin5, 515, `Single Right Window Column (${rightWin5.join(', ')})`, 'STRAIGHT_COLUMN')
        }
      }

      // Rear bench 5 seats
      for (let i = 0; i <= template.rearBench.length - 5; i++) {
        const r5 = template.rearBench.slice(i, i + 5)
        pushCandidate(r5, 495, `Rear Bench 5 Seats (${r5.join(', ')})`, 'REAR_BENCH')
      }
    }
  }

  // CASE 6..10: Larger groups — consecutive left/right column blocks or rear bench + adjacent rows
  else {
    const leftPool = rows.flatMap((r) => r.leftSeats).filter((s) => isSeatAvailable(params.seatStates, s))
    if (leftPool.length >= count) {
      const picked = leftPool.slice(0, count)
      pushCandidate(picked, 540, `Left Column Group (${picked.join(', ')})`, 'ONE_COLUMN_BLOCK')
    }
    const rightPool = rows.flatMap((r) => r.rightSeats).filter((s) => isSeatAvailable(params.seatStates, s))
    if (rightPool.length >= count) {
      const picked = rightPool.slice(0, count)
      pushCandidate(picked, 530, `Right Column Group (${picked.join(', ')})`, 'ONE_COLUMN_BLOCK')
    }
    if (template.rearBench.length === count) {
      pushCandidate([...template.rearBench], 525, `Full Rear Bench (${template.rearBench.join(', ')})`, 'REAR_BENCH')
    }
  }

  // Fallback: pick nearest contiguous available seats
  if (results.length < 3) {
    const freeAll = template.allSeatIds.filter((s) => isSeatAvailable(params.seatStates, s))
    if (freeAll.length >= count) {
      const firstSlice = freeAll.slice(0, count)
      pushCandidate(firstSlice, 150, `Best Free (${firstSlice.join(', ')})`, 'FALLBACK_AVAILABLE')
      if (freeAll.length >= count * 2) {
        const midIdx = Math.floor(freeAll.length / 2) - Math.floor(count / 2)
        const midSlice = freeAll.slice(Math.max(0, midIdx), Math.max(0, midIdx) + count)
        if (midSlice.length === count) {
          pushCandidate(midSlice, 140, `Mid Bus Free (${midSlice.join(', ')})`, 'FALLBACK_AVAILABLE')
        }
      }
    }
  }

  results.sort((a, b) => b.score - a.score)
  return results.slice(0, 4)
}
