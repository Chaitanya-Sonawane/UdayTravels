export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { updateTrackingInRtdb, RtdbTrackingState } from '@/lib/firebase/rtdb'

export const POST = withApiGateway(
  {
    name: 'tracking.update',
    auth: 'ADMIN_OR_DRIVER',
    rateLimit: { bucket: 'tracking_update', max: 120, windowMs: 60_000, keyBy: 'ip+actor' },
    auditAction: 'TRACKING_UPDATED',
  },
  async ({ req, ctx }) => {
    try {
      const body = await req.json()
      const { tripId, latitude, longitude, speed, heading, status, currentStop, nextStop } = body

      if (!tripId || typeof latitude !== 'number' || typeof longitude !== 'number') {
        return NextResponse.json(
          { success: false, error: 'tripId, latitude, and longitude are required' },
          { status: 400 }
        )
      }

      if (ctx.driver && ctx.driver.tripId !== tripId) {
        return NextResponse.json(
          { success: false, error: 'Driver token is not authorized for this tripId' },
          { status: 403 }
        )
      }

      const trackingState: RtdbTrackingState = {
        tripId,
        latitude,
        longitude,
        speed: Number(speed) || 0,
        heading: Number(heading) || 0,
        status: status || 'in_transit',
        currentStop,
        nextStop,
        timestamp: Date.now(),
        updatedAt: new Date().toISOString(),
      }

      await updateTrackingInRtdb(tripId, trackingState)
      return NextResponse.json({ success: true, tracking: trackingState }, { status: 200 })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update tracking'
      return NextResponse.json({ success: false, error: message }, { status: 500 })
    }
  }
)
