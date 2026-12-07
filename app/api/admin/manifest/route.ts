export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import {
  buildTripManifest,
  updateTripBoarding,
  type ManifestPassenger,
} from '@/lib/driver/manifest-service'

export type { ManifestPassenger }

export const GET = withApiGateway(
  {
    name: 'admin.manifest.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_manifest_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const tripId = searchParams.get('tripId')
    const date = searchParams.get('date') || new Date().toISOString().slice(0, 10)

    if (!tripId) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'tripId is required' } },
        { status: 400 }
      )
    }

    try {
      const manifest = await buildTripManifest(tripId, date)
      return NextResponse.json({
        success: true,
        ...manifest,
      })
    } catch (err: any) {
      console.error('[Manifest API] Error:', err)
      return NextResponse.json(
        { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to fetch manifest' } },
        { status: 500 }
      )
    }
  }
)

const UpdateBoardingSchema = z.object({
  tripId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  seatNo: z.string().min(1),
  ticketNo: z.string().optional(),
  boarded: z.boolean(),
})

export const PATCH = withApiGateway(
  {
    name: 'admin.manifest.patch',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_manifest_patch', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    bodySchema: UpdateBoardingSchema,
    auditAction: 'ADMIN_MANIFEST_BOARDING_UPDATE',
  },
  async ({ ctx }) => {
    const { tripId, date, travelDate, seatNo, ticketNo, boarded } = ctx.body
    const resolvedDate = date || travelDate || new Date().toISOString().slice(0, 10)

    try {
      const result = await updateTripBoarding({
        tripId,
        date: resolvedDate,
        seatNo,
        ticketNo,
        boarded,
      })

      return NextResponse.json({
        success: true,
        ...result,
        message: boarded
          ? `Passenger on Seat ${seatNo} marked as Boarded.`
          : `Passenger on Seat ${seatNo} reverted to Pending.`,
      })
    } catch (err: any) {
      console.error('[Update Boarding API] Error:', err)
      return NextResponse.json(
        { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to update boarding status' } },
        { status: 500 }
      )
    }
  }
)
