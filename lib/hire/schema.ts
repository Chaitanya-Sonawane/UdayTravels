import { z } from 'zod'
import { todayIST } from '@/lib/time/ist'
import { HIRE_BUS_CAPACITIES, type HireBusSeater } from './constants'

export const HIRE_TRIP_TYPES = ['oneWay', 'roundTrip', 'local'] as const
export type HireTripType = (typeof HIRE_TRIP_TYPES)[number]

export const HIRE_STATUSES = [
  'requested',
  'quoted',
  'confirmed',
  'assigned',
  'completed',
  'rejected',
  'cancelled',
] as const
export type HireStatus = (typeof HIRE_STATUSES)[number]

export const PAYMENT_MODES = ['cash', 'UPI', 'bank'] as const
export type HirePaymentMode = (typeof PAYMENT_MODES)[number]

export interface HireEstimateResult {
  available: boolean
  amount: number | null
  label: string
  disclaimer: string
  pairKey: string | null
  distanceKm: number | null
  totalKm: number | null
  chargeableKm: number | null
  days: number
  nights: number
  ratePerKm: number
  driverAllowanceTotal: number
  nightHaltTotal: number
  suggestedAdvance: number | null
}

export interface StatusHistoryEntry {
  from: HireStatus | null
  to: HireStatus
  by: string
  at: string
  note?: string
}

export interface AssignedDriverInfo {
  name: string
  mobile: string
}

export interface HireRequestDoc {
  id: string
  customer: {
    name: string
    mobile: string
  }
  trip: {
    pickup: string
    drop: string
    pickupAddress?: string
    viaStops?: string
    purpose?: string
    tripType: HireTripType
    startDate: string
    startTime: string
    returnDate: string | null
    returnTime?: string | null
    passengers: number
  }
  busType: HireBusSeater
  ac: boolean
  amenities?: string[]
  notes: string
  estimate: HireEstimateResult | null
  finalPrice: number | null
  advanceAmount: number | null
  advanceReceivedAt?: string | null
  paymentMode?: HirePaymentMode | null
  status: HireStatus
  assignedBusId: string | null
  assignedBusNumber?: string | null
  assignedDriver: AssignedDriverInfo | null
  internalNote?: string
  rejectionReason?: string | null
  cancellationReason?: string | null
  refundAmount?: number | null
  refundWalletCredited?: boolean
  actualKm?: number | null
  collectedAmount?: number | null
  statusHistory: StatusHistoryEntry[]
  createdAt: string
  updatedAt: string
}

export interface BusBlockDoc {
  id: string
  busId: string
  busNumber: string
  date: string
  type: 'hire' | 'manual'
  hireRequestId: string | null
  reason?: string | null
  assignedDriverMobile?: string | null
  assignedDriverName?: string | null
  createdBy?: string
  createdAt: string
}

export const CreateHireRequestSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter customer name').max(80),
    mobile: z
      .string()
      .trim()
      .regex(/^[6-9]\d{9}$/, 'Enter valid 10-digit Indian mobile number'),
    pickupLocation: z.string().trim().min(2, 'Enter pickup location').max(120),
    dropLocation: z.string().trim().min(2, 'Enter drop location').max(120),
    pickupAddress: z.string().trim().max(200).optional().default(''),
    viaStops: z.string().trim().max(240).optional().default(''),
    purpose: z.string().trim().max(60).optional().default(''),
    tripType: z.enum(HIRE_TRIP_TYPES),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid start time'),
    returnDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid return date')
      .optional()
      .nullable(),
    returnTime: z
      .string()
      .regex(/^\d{2}:\d{2}$/, 'Invalid return time')
      .optional()
      .nullable(),
    passengers: z.coerce.number().int().min(1, 'At least 1 passenger').max(55, 'Max capacity is 55'),
    busType: z.coerce
      .number()
      .refine((v): v is HireBusSeater => (HIRE_BUS_CAPACITIES as number[]).includes(v), {
        message: 'Select 33, 44 or 55 seater bus',
      }),
    ac: z.boolean(),
    amenities: z.array(z.string().trim().max(40)).max(8).optional().default([]),
    notes: z.string().trim().max(400).optional().default(''),
  })
  .superRefine((data, ctx) => {
    const today = todayIST()
    if (data.startDate < today) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startDate'],
        message: 'Start date cannot be in the past',
      })
    }
    if (data.tripType === 'roundTrip') {
      if (!data.returnDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['returnDate'],
          message: 'Return date is required for round trip',
        })
      } else if (data.returnDate < data.startDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['returnDate'],
          message: 'Return date must be on or after start date',
        })
      }
    }
    if (data.passengers > data.busType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['passengers'],
        message: `Passengers (${data.passengers}) exceed ${data.busType}-seater capacity`,
      })
    }
  })

export const HireRateUpdateSchema = z.object({
  perKmRate: z.object({
    33: z.coerce.number().positive(),
    44: z.coerce.number().positive(),
    55: z.coerce.number().positive(),
  }),
  acExtraPerKm: z.coerce.number().min(0),
  minKmPerDay: z.coerce.number().positive(),
  driverAllowancePerDay: z.coerce.number().min(0),
  nightHaltCharge: z.coerce.number().min(0),
  advancePercent: z.coerce.number().min(0).max(100),
  refundPercentByDaysBefore: z
    .array(
      z.object({
        days: z.coerce.number().int().min(0),
        percent: z.coerce.number().min(0).max(100),
      })
    )
    .min(1),
})

export const HireDistanceUpsertSchema = z.object({
  pickupCity: z.string().trim().min(2).max(80),
  dropCity: z.string().trim().min(2).max(80),
  km: z.coerce.number().positive().max(10000),
})
