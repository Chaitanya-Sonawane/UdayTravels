export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { ROUTES, RouteId } from '@/lib/config/routes'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import {
  createDriverToken,
  evaluateDriverAccessWindow,
} from '@/lib/driver/driver-token'
import { DriverRosterRepository, normalizeDriverPhone } from '@/lib/driver/driver-roster'

const GenerateDriverLinkSchema = z.object({
  tripId: z.string().min(1, 'tripId is required'),
  routeId: z.string().refine((val): val is RouteId => val in ROUTES, {
    message: 'Route must be AHM_PUN or PUN_AHM',
  }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  departureTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Departure time must be HH:mm'),
  busNumber: z.string().min(1).default('MH 16 DP 4951'),
  driverName: z.string().max(60).optional(),
  driverPhone: z.string().max(20).optional(),
  adminPreview: z.boolean().optional(),
})

export const POST = withApiGateway(
  {
    name: 'admin.driverLink.create',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_driver_link', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: GenerateDriverLinkSchema,
    auditAction: 'ADMIN_DRIVER_LINK_CREATED',
  },
  async ({ ctx }) => {
    const data = ctx.body
    const issuedAt = Date.now()

    const driverToken = createDriverToken({
      tripId: data.tripId,
      routeId: data.routeId,
      travelDate: data.date,
      departureTime: data.departureTime,
      busNumber: data.busNumber,
      driverName: data.driverName,
      driverPhone: data.driverPhone,
      adminPreview: false,
      issuedAt,
    })

    const previewToken = createDriverToken({
      tripId: data.tripId,
      routeId: data.routeId,
      travelDate: data.date,
      departureTime: data.departureTime,
      busNumber: data.busNumber,
      driverName: data.driverName,
      driverPhone: data.driverPhone,
      adminPreview: true,
      issuedAt,
    })

    const windowInfo = evaluateDriverAccessWindow({
      travelDate: data.date,
      departureTime: data.departureTime,
      adminPreview: false,
    })

    // Best-effort Firestore dispatch log (non-blocking in offline mode)
    try {
      const db = getAdminDb()
      const docId = `${data.tripId}_${data.date}`
      firestoreMeter.recordWrite('driver_dispatch_links', docId)
      await Promise.race([
        db.collection('driver_dispatch_links').doc(docId).set(
          {
            tripId: data.tripId,
            routeId: data.routeId,
            travelDate: data.date,
            departureTime: data.departureTime,
            busNumber: data.busNumber,
            driverName: data.driverName || '',
            driverPhone: data.driverPhone || '',
            opensAtIso: windowInfo.opensAtIso,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ),
        new Promise<void>((resolve) => setTimeout(resolve, 400)),
      ])
    } catch {}

    // If a driver mobile number was entered, also authorize them for single-link /driver login
    const normalizedPhone = normalizeDriverPhone(data.driverPhone)
    if (normalizedPhone) {
      await DriverRosterRepository.upsertAuthorization({
        phone: normalizedPhone,
        driverName: data.driverName,
        routeId: data.routeId,
        departureTime: data.departureTime,
        busNumber: data.busNumber,
        travelDate: data.date,
      }).catch(() => {})
    }

    return NextResponse.json({
      success: true,
      driverToken,
      driverUrl: `/driver/${driverToken}`,
      previewToken,
      previewUrl: `/driver/${previewToken}`,
      window: windowInfo,
    })
  }
)
