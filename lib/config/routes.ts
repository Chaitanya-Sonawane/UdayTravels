export type RouteId = 'AHM_PUN' | 'PUN_AHM'

export interface RouteConfig {
  id: RouteId
  name: string
  origin: string
  destination: string
  departures: readonly string[]
  durationMin: number
  cancellation: string
  boardingPoints: readonly string[]
  dropPoints: readonly string[]
}

export interface TripConfig {
  tripId: string
  routeId: RouteId
  departureTime: string // HH:mm format, e.g. "06:00"
  durationMin: number
}

export const ROUTES: Record<RouteId, RouteConfig> = {
  AHM_PUN: {
    id: 'AHM_PUN',
    name: 'Ahilyanagar -> Pune',
    origin: 'Ahilyanagar',
    destination: 'Pune',
    departures: ['05:30', '06:30'] as const,
    durationMin: 195,
    cancellation: 'until 20:00 the day before travel',
    boardingPoints: ['Office · 5:30 AM', 'Office · 6:30 AM'],
    dropPoints: [
      'Wakadewadi',
      'Sangamwadi',
      'Yerwada',
      'Shastri Nagar',
      'Ramwadi',
      'Four Points',
      'Wadgaonsheri',
      'Chandan Nagar',
      'Tata Guard Room',
      'Kharadi Byepass',
      'Wagholi',
    ],
  },
  PUN_AHM: {
    id: 'PUN_AHM',
    name: 'Pune -> Ahilyanagar',
    origin: 'Pune',
    destination: 'Ahilyanagar',
    departures: ['16:30', '18:30'] as const,
    durationMin: 195,
    cancellation: 'not on travel day (cancel before it)',
    boardingPoints: [
      'Wakadewadi · 18:30',
      'Sangamwadi · 18:30',
      'Yerwada · 18:45',
      'Shastri Nagar · 18:50',
      'Ramwadi · 18:50',
      'Four Points · 18:50',
      'Wadgaonsheri · 18:50',
      'Chandan Nagar · 18:55',
      'Tata Guard Room · 18:55',
      'Kharadi Byepass · 19:00',
      'Wagholi · 19:15',
    ],
    dropPoints: [
      'Office',
      'Ekveera Chowk',
      'Yashoda Nagar',
      'HDFC Bank',
      'Wani Nagar',
      'Petrol Pump',
      'Bhistbagh',
      'Balaji Kaman',
      'Sonanagar',
      'Professor Chowk',
      'Premdan Chowk',
      'Zopadi Canteen',
      'Sarda College',
      'Delhi Gate',
      'Nepti Naka Chowk',
      'Swastik Chowk',
      'Vinayak Nagar',
      'Kinetic Chowk',
      'Rangoli Hotel',
      'Ambika Nagar Stop',
    ],
  },
} as const

export function getRoute(routeId: string): RouteConfig | undefined {
  if (routeId in ROUTES) {
    return ROUTES[routeId as RouteId]
  }
  return undefined
}

export function listTrips(routeId: string): TripConfig[] {
  const route = getRoute(routeId)
  if (!route) return []

  return route.departures.map((departureTime) => {
    const hhmm = departureTime.replace(':', '')
    const tripId = `${route.id}_${hhmm}`
    return {
      tripId,
      routeId: route.id,
      departureTime,
      durationMin: route.durationMin,
    }
  })
}

export function parseTripId(tripId: string): { routeId: RouteId; departureTime: string; hhmm: string } | null {
  const match = tripId.match(/^(AHM_PUN|PUN_AHM)_(\d{2})(\d{2})$/)
  if (!match) return null

  const [, routeId, hh, mm] = match
  if (!routeId || !hh || !mm) return null

  return {
    routeId: routeId as RouteId,
    departureTime: `${hh}:${mm}`,
    hhmm: `${hh}${mm}`,
  }
}
