import { type BusTemplateId } from '../domain/seats/bus-templates'
import { type RouteId } from '../config/routes'

export type DefaultRouteKey = string

export interface DefaultRouteConfig {
  key: DefaultRouteKey
  routeId: RouteId
  departureTime: string
  arrivalTime: string
  fare: number
  templateId: BusTemplateId
  busId: string
  busNumber: string
  busName: string
  coachLabel: string
  totalSeats: number
  active: boolean
  isCustom?: boolean
  updatedAt: string
}

export const BUILTIN_DEFAULT_ROUTES: DefaultRouteConfig[] = [
  {
    key: 'AHM_PUN_0530',
    routeId: 'AHM_PUN',
    departureTime: '05:30',
    arrivalTime: '08:45',
    fare: 200,
    templateId: 'BUS_44',
    busId: 'bus_mh16dv1003',
    busNumber: 'MH 16 DV 1003',
    busName: 'Uday Bus',
    coachLabel: '2+2 Coach (44 Seats)',
    totalSeats: 44,
    active: true,
    isCustom: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    key: 'AHM_PUN_0630',
    routeId: 'AHM_PUN',
    departureTime: '06:30',
    arrivalTime: '09:45',
    fare: 200,
    templateId: 'BUS_55',
    busId: 'bus_mh16dp4951',
    busNumber: 'MH 16 DP 4951',
    busName: 'Uday Bus',
    coachLabel: '2+3 Coach (55 Seats)',
    totalSeats: 55,
    active: true,
    isCustom: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    key: 'PUN_AHM_1630',
    routeId: 'PUN_AHM',
    departureTime: '16:30',
    arrivalTime: '19:45',
    fare: 200,
    templateId: 'BUS_44',
    busId: 'bus_mh16dv1003',
    busNumber: 'MH 16 DV 1003',
    busName: 'Uday Bus',
    coachLabel: '2+2 Coach (44 Seats)',
    totalSeats: 44,
    active: true,
    isCustom: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    key: 'PUN_AHM_1830',
    routeId: 'PUN_AHM',
    departureTime: '18:30',
    arrivalTime: '21:45',
    fare: 200,
    templateId: 'BUS_55',
    busId: 'bus_mh16dp4951',
    busNumber: 'MH 16 DP 4951',
    busName: 'Uday Bus',
    coachLabel: '2+3 Coach (55 Seats)',
    totalSeats: 55,
    active: true,
    isCustom: false,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
]
