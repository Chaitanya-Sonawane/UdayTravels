export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { HIRE_BUS_CAPACITIES, type HireBusSeater } from '@/lib/hire/constants'
import { HIRE_TRIP_TYPES } from '@/lib/hire/schema'
import { calculateHireEstimate } from '@/lib/hire/estimate'
import { checkFleetAvailability } from '@/lib/hire/availability'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

const EstimateBodySchema = z.object({
  pickupLocation: z.string().trim().default(''),
  dropLocation: z.string().trim().default(''),
  tripType: z.enum(HIRE_TRIP_TYPES).default('roundTrip'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  busType: z.coerce
    .number()
    .refine((v): v is HireBusSeater => (HIRE_BUS_CAPACITIES as number[]).includes(v))
    .default(33),
  ac: z.boolean().default(true),
})

export const POST = withApiGateway(
  {
    name: 'hire.estimate',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'hire_estimate', max: 40, windowMs: 5 * 60_000, keyBy: 'ip' },
    maxBodyBytes: 32 * 1024,
  },
  async ({ req }) => {
    try {
      const body = await req.json()
      const input = EstimateBodySchema.parse(body)
      const endDate =
        input.tripType === 'roundTrip' && input.returnDate ? input.returnDate : input.startDate

      const [availability, rates, distanceDoc] = await Promise.all([
        checkFleetAvailability(input.startDate, endDate),
        HireRepository.getRates(),
        input.pickupLocation && input.dropLocation
          ? HireRepository.findDistance(input.pickupLocation, input.dropLocation)
          : Promise.resolve(null),
      ])

      const estimate = calculateHireEstimate({
        pickupLocation: input.pickupLocation,
        dropLocation: input.dropLocation,
        tripType: input.tripType,
        startDate: input.startDate,
        returnDate: endDate,
        busType: input.busType,
        ac: input.ac,
        rates,
        distanceDoc,
      })

      return NextResponse.json({
        availableBusTypes: availability.availableBusTypes,
        dates: availability.dates,
        estimate,
      })
    } catch (err) {
      return handleHireApiError(err, 'HireEstimatePOST')
    }
  }
)
