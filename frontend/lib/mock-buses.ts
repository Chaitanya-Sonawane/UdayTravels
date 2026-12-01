export type Route = 'nagar-pune' | 'pune-nagar'
export type BusStatus = 'available' | 'almost-full' | 'closed' | 'sold-out'
export type Bus = { id: string; departure: string; arrival: string; name: string; seatsLeft: number; fare: number; duration: string; totalSeats: number }

const outbound: Bus[] = [
  { id: 'express-01', departure: '05:30', arrival: '08:45', name: 'Uday Bus', seatsLeft: 44, fare: 200, duration: '03h 15m', totalSeats: 44 },
  { id: 'express-02', departure: '06:30', arrival: '09:45', name: 'Uday Bus', seatsLeft: 55, fare: 200, duration: '03h 15m', totalSeats: 55 },
]
const inbound: Bus[] = [
  { id: 'return-01', departure: '16:30', arrival: '19:45', name: 'Uday Bus', seatsLeft: 44, fare: 200, duration: '03h 15m', totalSeats: 44 },
  { id: 'return-02', departure: '18:30', arrival: '21:45', name: 'Uday Bus', seatsLeft: 55, fare: 200, duration: '03h 15m', totalSeats: 55 },
]
export async function getBuses(route: Route, date: string): Promise<Bus[]> { await new Promise((resolve) => setTimeout(resolve, 150)); const seed = date.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4; return (route === 'nagar-pune' ? outbound : inbound).map((bus, index) => ({ ...bus, seatsLeft: Math.max(0, bus.seatsLeft - ((seed + index) % 3)) })) }
export function getBusStatus(bus: Bus, now = '04:40'): BusStatus { if (bus.seatsLeft === 0) return 'sold-out'; if (now >= `${bus.departure.slice(0, 2)}:${String(Number(bus.departure.slice(3)) - 60).padStart(2, '0')}`) return 'closed'; if (bus.seatsLeft <= 10) return 'almost-full'; return 'available' }
