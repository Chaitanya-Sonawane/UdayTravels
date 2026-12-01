export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/server/admin-guard'
import { ROUTES, RouteId } from '@/lib/config/routes'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import {
  createDriverToken,
  evaluateDriverAccessWindow,
} from '@/lib/driver/driver-token'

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

export async function POST(req: Request) {
  const adminCheck = await requireAdmin(req)
  if (!adminCheck.success) {
    return adminCheck.response
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Malformed JSON body' } },
      { status: 400 }
    )
  }

  const parsed = GenerateDriverLinkSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues.map((i) => i.message).join(', '),
        },
      },
      { status: 400 }
    )
  }

  const data = parsed.data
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

  return NextResponse.json({
    success: true,
    driverToken,
    driverUrl: `/driver/${driverToken}`,
    previewToken,
    previewUrl: `/driver/${previewToken}`,
    window: windowInfo,
  })
}
