export type HireBusSeater = 33 | 44 | 55

export interface HireFleetBus {
  busId: string
  busNumber: string
  displayAliases: string[]
  capacity: HireBusSeater
  label: string
  acAvailable: boolean
  defaultRouteIds: string[]
}

export const HIRE_FLEET_BUSES: HireFleetBus[] = [
  {
    busId: 'bus_mh16dp3951',
    busNumber: 'MH 16 DP 3951',
    displayAliases: ['MH 16 DP 3951'],
    capacity: 33,
    label: '33-Seater Pushback Coach',
    acAvailable: true,
    defaultRouteIds: [],
  },
  {
    busId: 'bus_mh16dv1003',
    busNumber: 'MH 16 DV 1003',
    displayAliases: ['MH 16 DV 1003'],
    capacity: 44,
    label: '44-Seater Executive Coach',
    acAvailable: true,
    defaultRouteIds: ['AHM_PUN', 'PUN_AHM'],
  },
  {
    busId: 'bus_mh16dp4951',
    busNumber: 'MH 16 DP 4951',
    displayAliases: ['MH 16 DP 495', 'MH 16 DP 4951'],
    capacity: 55,
    label: '55-Seater Luxury Coach',
    acAvailable: true,
    defaultRouteIds: ['AHM_PUN', 'PUN_AHM'],
  },
]

export const HIRE_BUS_BY_ID: Record<string, HireFleetBus> = Object.fromEntries(
  HIRE_FLEET_BUSES.map((b) => [b.busId, b])
)

export const HIRE_BUS_CAPACITIES: HireBusSeater[] = [33, 44, 55]

export interface RefundRuleTier {
  days: number
  percent: number
}

export interface HireRateDoc {
  perKmRate: {
    33: number
    44: number
    55: number
  }
  acExtraPerKm: number
  minKmPerDay: number
  driverAllowancePerDay: number
  nightHaltCharge: number
  advancePercent: number
  refundPercentByDaysBefore: RefundRuleTier[]
  updatedBy?: string
  updatedAt?: string
}

export const DEFAULT_HIRE_RATES: HireRateDoc = {
  perKmRate: {
    33: 38,
    44: 46,
    55: 54,
  },
  acExtraPerKm: 8,
  minKmPerDay: 250,
  driverAllowancePerDay: 800,
  nightHaltCharge: 1500,
  advancePercent: 30,
  refundPercentByDaysBefore: [
    { days: 7, percent: 100 },
    { days: 3, percent: 50 },
    { days: 0, percent: 0 },
  ],
  updatedBy: 'system',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

export interface HireDistanceDoc {
  pairKey: string
  pickupCity: string
  dropCity: string
  km: number
  updatedBy?: string
  updatedAt?: string
}

export function normalizeCityKey(city: string): string {
  return String(city || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export function buildPairKey(pickup: string, drop: string): string {
  const a = normalizeCityKey(pickup)
  const b = normalizeCityKey(drop)
  if (!a || !b) return ''
  return `${a}_${b}`
}

export const DEFAULT_HIRE_DISTANCES: HireDistanceDoc[] = [
  { pairKey: 'ahilyanagar_pune', pickupCity: 'Ahilyanagar', dropCity: 'Pune', km: 120 },
  { pairKey: 'ahilyanagar_shirdi', pickupCity: 'Ahilyanagar', dropCity: 'Shirdi', km: 85 },
  { pairKey: 'ahilyanagar_nashik', pickupCity: 'Ahilyanagar', dropCity: 'Nashik', km: 155 },
  { pairKey: 'ahilyanagar_mumbai', pickupCity: 'Ahilyanagar', dropCity: 'Mumbai', km: 255 },
  { pairKey: 'ahilyanagar_chhatrapati_sambhajinagar', pickupCity: 'Ahilyanagar', dropCity: 'Chhatrapati Sambhajinagar', km: 115 },
  { pairKey: 'pune_shirdi', pickupCity: 'Pune', dropCity: 'Shirdi', km: 185 },
  { pairKey: 'pune_mumbai', pickupCity: 'Pune', dropCity: 'Mumbai', km: 150 },
  { pairKey: 'pune_nashik', pickupCity: 'Pune', dropCity: 'Nashik', km: 210 },
  { pairKey: 'pune_mahabaleshwar', pickupCity: 'Pune', dropCity: 'Mahabaleshwar', km: 120 },
  { pairKey: 'pune_lonavala', pickupCity: 'Pune', dropCity: 'Lonavala', km: 68 },
  { pairKey: 'pune_kolhapur', pickupCity: 'Pune', dropCity: 'Kolhapur', km: 235 },
]

export interface HireDriverPreset {
  id: string
  name: string
  mobile: string
}

export const DEFAULT_HIRE_DRIVERS: HireDriverPreset[] = [
  { id: 'drv_suresh', name: 'Suresh Pawar', mobile: '9822011122' },
  { id: 'drv_ramesh', name: 'Ramesh Shinde', mobile: '9822033344' },
  { id: 'drv_ganesh', name: 'Ganesh Kale', mobile: '9822055566' },
  { id: 'drv_nitin', name: 'Nitin Jadhav', mobile: '9822077788' },
]

export const HIRE_ESTIMATE_DISCLAIMER =
  'Estimate only. Tolls and parking extra. Final price confirmed by Uday Travels.'

export const MAX_OPEN_HIRE_REQUESTS_PER_MOBILE = 3

export const HIRE_OPEN_STATUSES = ['requested', 'quoted', 'confirmed', 'assigned'] as const

export function getDatesInRange(startDate: string, endDate?: string | null): string[] {
  const start = String(startDate || '').trim()
  const end = String(endDate || start).trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return []
  }
  if (end < start) return []

  const dates: string[] = []
  const cursor = new Date(`${start}T00:00:00.000Z`)
  const limit = new Date(`${end}T00:00:00.000Z`)
  let guard = 0
  while (cursor <= limit && guard < 62) {
    dates.push(cursor.toISOString().slice(0, 10))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    guard += 1
  }
  return dates
}

export function diffDaysBetweenDates(laterDate: string, earlierDate: string): number {
  const a = new Date(`${laterDate}T00:00:00.000Z`).getTime()
  const b = new Date(`${earlierDate}T00:00:00.000Z`).getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.round((a - b) / (24 * 60 * 60 * 1000))
}
