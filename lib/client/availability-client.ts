'use client'

export interface TripAvailabilityItem {
  tripId: string
  busName: string
  busType?: string
  busNumber?: string
  coachLabel?: string
  departureTime: string
  arrivalTime: string
  duration?: string
  seatsLeft: number
  totalCapacity: number
  booked: number
  status: string
  fare: number
  layoutType?: string
}

export function formatTimeShort(timeStr?: string): string {
  if (!timeStr) return '06:00'
  if (timeStr.includes('AM') || timeStr.includes('PM')) {
    return timeStr.replace(/\s*[AP]M/, '')
  }
  const parts = timeStr.split(':')
  const hh = parseInt(parts[0] ?? '0', 10)
  const mm = parts[1] || '00'
  if (isNaN(hh)) return timeStr
  const hhPadded = hh < 10 ? `0${hh}` : `${hh}`
  return `${hhPadded}:${mm}`
}

export function formatDateDisplay(dateStr: string): string {
  try {
    const parts = dateStr.split('-').map(Number)
    const y = parts[0] ?? 2026
    const m = parts[1] ?? 12
    const d = parts[2] ?? 1
    const dStr = d < 10 ? `0${d}` : `${d}`
    const mStr = m < 10 ? `0${m}` : `${m}`
    return `${dStr}/${mStr}/${y}`
  } catch {
    return dateStr
  }
}

export const DEFAULT_TRIPS_BY_ROUTE: Record<'AHM_PUN' | 'PUN_AHM', TripAvailabilityItem[]> = {
  AHM_PUN: [
    {
      tripId: 'AHM_PUN_0530',
      busName: 'Uday Bus',
      busType: '44-seater coach',
      busNumber: 'MH 16 DV 1003',
      coachLabel: '44-seater coach',
      departureTime: '05:30',
      arrivalTime: '08:45',
      duration: '3h 15m',
      seatsLeft: 44,
      totalCapacity: 44,
      booked: 0,
      status: 'available',
      fare: 200,
    },
    {
      tripId: 'AHM_PUN_0630',
      busName: 'Uday Bus',
      busType: '55-seater coach',
      busNumber: 'MH 16 DP 4951',
      coachLabel: '55-seater coach',
      departureTime: '06:30',
      arrivalTime: '09:45',
      duration: '3h 15m',
      seatsLeft: 55,
      totalCapacity: 55,
      booked: 0,
      status: 'available',
      fare: 200,
    },
  ],
  PUN_AHM: [
    {
      tripId: 'PUN_AHM_1630',
      busName: 'Uday Bus',
      busType: '44-seater coach',
      busNumber: 'MH 16 DV 1003',
      coachLabel: '44-seater coach',
      departureTime: '16:30',
      arrivalTime: '19:45',
      duration: '3h 15m',
      seatsLeft: 44,
      totalCapacity: 44,
      booked: 0,
      status: 'available',
      fare: 200,
    },
    {
      tripId: 'PUN_AHM_1830',
      busName: 'Uday Bus',
      busType: '55-seater coach',
      busNumber: 'MH 16 DP 4951',
      coachLabel: '55-seater coach',
      departureTime: '18:30',
      arrivalTime: '21:45',
      duration: '3h 15m',
      seatsLeft: 55,
      totalCapacity: 55,
      booked: 0,
      status: 'available',
      fare: 200,
    },
  ],
}

const AVAILABILITY_CACHE_TTL_MS = 25000
const availabilityCache = new Map<
  string,
  { trips: TripAvailabilityItem[]; updatedAt: number }
>()

export function getCachedAvailabilityTrips(
  targetRoute: 'AHM_PUN' | 'PUN_AHM',
  targetDate: string
): TripAvailabilityItem[] | null {
  const key = `${targetRoute}:${targetDate}`
  const hit = availabilityCache.get(key)
  if (!hit) return null
  if (Date.now() - hit.updatedAt > AVAILABILITY_CACHE_TTL_MS) {
    availabilityCache.delete(key)
    return null
  }
  return hit.trips
}

export function setCachedAvailabilityTrips(
  targetRoute: 'AHM_PUN' | 'PUN_AHM',
  targetDate: string,
  trips: TripAvailabilityItem[]
): void {
  availabilityCache.set(`${targetRoute}:${targetDate}`, {
    trips,
    updatedAt: Date.now(),
  })
}

export async function fetchAvailabilityTrips(
  targetRoute: 'AHM_PUN' | 'PUN_AHM',
  targetDate: string
): Promise<TripAvailabilityItem[]> {
  try {
    const res = await fetch(`/api/availability?route=${targetRoute}&date=${targetDate}`, {
      cache: 'no-store',
    })
    if (res.ok) {
      const data = await res.json()
      if (Array.isArray(data.trips) && data.trips.length > 0) {
        const mapped = data.trips.map((t: any) => ({
          tripId: t.tripId || t.id,
          busName: t.busName || 'Uday Express',
          busType: t.busType || (t.layoutType === '2+2' ? '44-seater coach' : '50-seater coach'),
          busNumber: t.busNumber || 'MH 16 DV 1003',
          coachLabel: t.coachLabel || '44-seater coach',
          departureTime: formatTimeShort(t.departureTime),
          arrivalTime: formatTimeShort(t.arrivalTime),
          duration: t.duration ? String(t.duration).replace(/^0(\d)h/, '$1h') : '3h 30m',
          seatsLeft:
            typeof t.availableSeats === 'number'
              ? t.availableSeats
              : typeof t.seatsLeft === 'number'
              ? t.seatsLeft
              : 32,
          totalCapacity: t.totalSeats || 44,
          booked: Array.isArray(t.bookedSeats) ? t.bookedSeats.length : 0,
          status: t.status || 'available',
          fare: t.fare || 200,
          layoutType: t.layoutType || '2+2',
        }))
        setCachedAvailabilityTrips(targetRoute, targetDate, mapped)
        return mapped
      }
    }
  } catch {
    // Fallback cleanly to default schedule when offline or aborted
  }
  return getCachedAvailabilityTrips(targetRoute, targetDate) || DEFAULT_TRIPS_BY_ROUTE[targetRoute]
}
