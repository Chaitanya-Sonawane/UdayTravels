export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { ROUTES } from '@/lib/config/routes'
import { evaluateDriverAccessWindow } from '@/lib/driver/driver-token'
import {
  buildTripManifest,
  updateDriverTripStage,
  updateTripBoarding,
} from '@/lib/driver/manifest-service'
import { cancelBooking } from '@/lib/payments/cancel'
import { AppError } from '@/lib/errors/app-error'

export const GET = withApiGateway(
  {
    name: 'driver.manifest.get',
    auth: 'DRIVER',
    rateLimit: { bucket: 'driver_manifest_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ ctx }) => {
    const payload = ctx.driver!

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
})

const DriverActionSchema = z.object({
  token: z.string().min(1),
  action: z.enum(['BOARDING', 'CANCEL_PASSENGER']).optional(),
  seatNo: z.string().min(1).optional(),
  ticketNo: z.string().optional(),
  boarded: z.boolean().optional(),
  reason: z.string().max(240).optional(),
  tripStage: z.enum(['BOARDING', 'DEPARTED', 'COMPLETED']).optional(),
})

export const PATCH = withApiGateway(
  {
    name: 'driver.manifest.patch',
    auth: 'DRIVER',
    rateLimit: { bucket: 'driver_manifest_patch', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    bodySchema: DriverActionSchema,
    auditAction: 'DRIVER_MANIFEST_ACTION',
  },
  async ({ ctx }) => {
    const { action, seatNo, ticketNo, boarded, reason, tripStage } = ctx.body
    const payload = ctx.driver!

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
    if (action === 'CANCEL_PASSENGER') {
      if (!ticketNo) {
        return NextResponse.json(
          { error: { code: 'INVALID_INPUT', message: 'ticketNo is required to cancel a passenger.' } },
          { status: 400 }
        )
      }
      const cancelResult = await cancelBooking({
        ticketNo,
        callerUid: 'driver',
        selectedSeats: seatNo ? [seatNo] : undefined,
        reason: reason || 'Cancelled via Driver Portal (Passenger not coming)',
      })
      return NextResponse.json({
        success: true,
        action: 'CANCEL_PASSENGER',
        ticketNo,
        seatNo: seatNo || null,
        message: seatNo
          ? `Seat ${seatNo} (${ticketNo}) marked Not Coming / Cancelled and released.`
          : `Ticket ${ticketNo} marked Not Coming / Cancelled.`,
        ticket: cancelResult.ticket,
        refund: cancelResult.refund,
      })
    }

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
      { error: { code: 'INVALID_INPUT', message: 'Provide seatNo + boarded, CANCEL_PASSENGER, or tripStage.' } },
      { status: 400 }
    )
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return err.toResponse()
    }
    const msg = err instanceof Error ? err.message : 'Failed to update driver action'
    console.error('[Driver Manifest PATCH] Error:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: msg } },
      { status: 500 }
    )
  }
})
