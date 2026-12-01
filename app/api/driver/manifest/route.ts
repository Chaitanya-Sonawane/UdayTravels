export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { ROUTES } from '@/lib/config/routes'
import {
  verifyDriverToken,
  evaluateDriverAccessWindow,
} from '@/lib/driver/driver-token'
import {
  buildTripManifest,
  updateDriverTripStage,
  updateTripBoarding,
} from '@/lib/driver/manifest-service'

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const token = searchParams.get('token')

  const payload = verifyDriverToken(token)
  if (!payload) {
    return NextResponse.json(
      {
        error: {
          code: 'UNAUTHORIZED_DRIVER',
          message: 'Valid Admin-issued driver link required.',
        },
      },
      { status: 401 }
    )
  }

  const windowInfo = evaluateDriverAccessWindow(payload)
  const routeCfg = ROUTES[payload.routeId]

  if (!windowInfo.effectiveUnlocked) {
    return NextResponse.json(
      {
        success: false,
        locked: true,
        lockReason: windowInfo.status,
        tripInfo: {
          tripId: payload.tripId,
          routeId: payload.routeId,
          routeName: routeCfg?.name || payload.routeId,
          origin: routeCfg?.origin || 'Ahilyanagar',
          destination: routeCfg?.destination || 'Pune',
          travelDate: payload.travelDate,
          departureTime: payload.departureTime,
          busNumber: payload.busNumber,
          driverName: payload.driverName || '',
        },
        window: windowInfo,
        error: {
          code: windowInfo.status === 'TOO_EARLY' ? 'LOCKED_BEFORE_WINDOW' : 'TRIP_COMPLETED_EXPIRED',
          message:
            windowInfo.status === 'TOO_EARLY'
              ? `Driver webapp unlocks 1 hour before departure at ${windowInfo.unlockTimeLabel} IST.`
              : 'This trip dispatch link has expired.',
        },
      },
      { status: 403 }
    )
  }

  try {
    const manifest = await buildTripManifest(payload.tripId, payload.travelDate, payload.routeId)
    return NextResponse.json({
      success: true,
      locked: false,
      tripInfo: {
        tripId: payload.tripId,
        routeId: payload.routeId,
        routeName: routeCfg?.name || payload.routeId,
        origin: routeCfg?.origin || 'Ahilyanagar',
        destination: routeCfg?.destination || 'Pune',
        travelDate: payload.travelDate,
        departureTime: payload.departureTime,
        busNumber: manifest.busNumber || payload.busNumber,
        driverName: payload.driverName || '',
        adminPreview: Boolean(payload.adminPreview),
      },
      window: windowInfo,
      manifest,
    })
  } catch (err: any) {
    console.error('[Driver Manifest GET] Error:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to load driver manifest' } },
      { status: 500 }
    )
  }
}

const DriverActionSchema = z.object({
  token: z.string().min(1),
  seatNo: z.string().min(1).optional(),
  ticketNo: z.string().optional(),
  boarded: z.boolean().optional(),
  tripStage: z.enum(['BOARDING', 'DEPARTED', 'COMPLETED']).optional(),
})

export async function PATCH(req: Request) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Malformed JSON body' } },
      { status: 400 }
    )
  }

  const parsed = DriverActionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: parsed.error.issues.map((i) => i.message).join(', ') } },
      { status: 400 }
    )
  }

  const { token, seatNo, ticketNo, boarded, tripStage } = parsed.data
  const payload = verifyDriverToken(token)
  if (!payload) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED_DRIVER', message: 'Invalid driver access link.' } },
      { status: 401 }
    )
  }

  const windowInfo = evaluateDriverAccessWindow(payload)
  if (!windowInfo.effectiveUnlocked) {
    return NextResponse.json(
      {
        error: {
          code: windowInfo.status === 'TOO_EARLY' ? 'LOCKED_BEFORE_WINDOW' : 'TRIP_COMPLETED_EXPIRED',
          message: `Driver link unlocks 1 hour before departure (${windowInfo.unlockTimeLabel} IST).`,
        },
      },
      { status: 403 }
    )
  }

  try {
    if (tripStage) {
      const stageRes = await updateDriverTripStage({
        tripId: payload.tripId,
        date: payload.travelDate,
        tripStage,
      })
      return NextResponse.json({ success: true, ...stageRes })
    }

    if (seatNo && typeof boarded === 'boolean') {
      const boardingRes = await updateTripBoarding({
        tripId: payload.tripId,
        date: payload.travelDate,
        seatNo,
        ticketNo,
        boarded,
      })
      return NextResponse.json({ success: true, ...boardingRes })
    }

    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Provide seatNo + boarded OR tripStage.' } },
      { status: 400 }
    )
  } catch (err: any) {
    console.error('[Driver Manifest PATCH] Error:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to update driver action' } },
      { status: 500 }
    )
  }
}
