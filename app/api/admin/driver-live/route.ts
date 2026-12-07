export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { createDriverToken } from '@/lib/driver/driver-token'
import { DriverRosterRepository, normalizeDriverPhone } from '@/lib/driver/driver-roster'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TZ } from '@/lib/config/rules'
import { todayIST } from '@/lib/time/ist'

const DriverLiveSeedSchema = z.object({
  phone: z.string().optional(),
  driverName: z.string().optional(),
  routeId: z
    .string()
    .refine((val): val is RouteId => val in ROUTES, { message: 'Invalid route' })
    .optional(),
})

type DriverLiveSeedBody = z.infer<typeof DriverLiveSeedSchema>

function formatISTHhMm(dt: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(dt)
  const h = parts.find((p) => p.type === 'hour')?.value ?? '22'
  const m = parts.find((p) => p.type === 'minute')?.value ?? '30'
  return `${h === '24' ? '00' : h}:${m}`
}

export const GET = withApiGateway(
  {
    name: 'admin.driverLive.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_driver_live_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    cacheControl: 'no-store',
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const phone = normalizeDriverPhone(searchParams.get('phone'))
    if (!phone) {
      return NextResponse.json(
        { error: { code: 'INVALID_PHONE', message: 'Valid 10-digit driver phone is required.' } },
        { status: 400 }
      )
    }

    const resolved = await DriverRosterRepository.resolveDriverTripForPhone(phone)
    if (!resolved.authorized) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'NOT_AUTHORIZED',
            message: `Driver mobile +91 ${phone} is not in the authorized list yet.`,
          },
        },
        { status: 404 }
      )
    }

    const previewToken =
      resolved.tripInfo
        ? createDriverToken({
            tripId: resolved.tripInfo.tripId,
            routeId: resolved.tripInfo.routeId,
            travelDate: resolved.tripInfo.travelDate,
            departureTime: resolved.tripInfo.departureTime,
            busNumber: resolved.tripInfo.busNumber,
            driverName: resolved.driverName,
            driverPhone: resolved.phone,
            adminPreview: true,
          })
        : null

    return NextResponse.json({
      success: true,
      phone: resolved.phone,
      driverName: resolved.driverName,
      status: resolved.status,
      driverToken: resolved.driverToken,
      previewToken,
      tripInfo: resolved.tripInfo,
      window: resolved.window,
    })
  }
)

export const POST = withApiGateway<DriverLiveSeedBody>(
  {
    name: 'admin.driverLive.seedSample',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_driver_live_post', max: 20, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: DriverLiveSeedSchema,
    auditAction: 'ADMIN_DRIVER_SAMPLE_SEEDED',
  },
  async ({ ctx }) => {
    const samplePhone = normalizeDriverPhone(ctx.body.phone) || '9890011223'
    const driverName = ctx.body.driverName?.trim() || 'Ramesh Patil'
    const routeId: RouteId = ctx.body.routeId || 'AHM_PUN'
    const routeCfg = ROUTES[routeId]

    // Set departure 40 minutes from now in IST so the 1-hour-before window is ACTIVE immediately
    const depDt = new Date(Date.now() + 40 * 60 * 1000)
    const travelDate = todayIST(depDt)
    const departureTime = formatISTHhMm(depDt)
    const arrDt = new Date(depDt.getTime() + 165 * 60 * 1000)
    const arrivalTime = formatISTHhMm(arrDt)

    const hhmmCompact = departureTime.replace(':', '')
    const ymdCompact = travelDate.replace(/-/g, '')
    const tripId = `trip_SAMPLE_${routeId}_${hhmmCompact}_${ymdCompact}`
    const busNumber = 'MH 16 DP 4951'
    const nowIso = new Date().toISOString()

    const db = getAdminDb()
    await db
      .collection('trips')
      .doc(tripId)
      .set(
        {
          id: tripId,
          tripId,
          routeId,
          busId: 'BUS_55',
          busName: 'Uday Travels Express 55-Seater',
          busNumber,
          templateId: 'BUS_55',
          coachLabel: '2+3 Coach (55 Seats)',
          travelDate,
          departureTime,
          arrivalTime,
          duration: '02h 45m',
          fare: 200,
          status: 'active',
          availableSeats: 51,
          bookedSeats: ['1', '2', '5', '6'],
          totalSeats: 55,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      )

    await DriverRosterRepository.upsertAuthorization({
      phone: samplePhone,
      driverName,
      routeId,
      departureTime: 'ANY',
      busNumber,
      travelDate: '',
    })

    const sampleTickets = [
      {
        ticketNo: `UT-SAMPLE-${ymdCompact}-01`,
        status: 'CONFIRMED' as const,
        tripId,
        route: {
          routeId,
          from: routeCfg.origin,
          to: routeCfg.destination,
          origin: routeCfg.origin,
          destination: routeCfg.destination,
        },
        travelDate,
        busNumber,
        seats: ['1', '2'],
        passengers: [
          { seat: '1', name: 'Amit Kulkarni', age: 32, gender: 'male' as const },
          { seat: '2', name: 'Priya Kulkarni', age: 29, gender: 'female' as const },
        ],
        pickup: {
          id: 'p_maliwada',
          name: routeId === 'AHM_PUN' ? 'Maliwada Stand' : 'Wakadewadi',
          pickupTime: departureTime,
          time: departureTime,
        },
        drop: {
          id: 'd_swargate',
          name: routeId === 'AHM_PUN' ? 'Swargate' : 'Maliwada Stand',
          time: arrivalTime,
        },
        contactMobile: '9822011111',
        fare: { perSeatPaise: 20000, subtotalPaise: 40000, totalPaise: 40000 },
        payment: { method: 'COUNTER_CASH' },
        qrToken: `qr_sample_01_${ymdCompact}`,
        bookedAt: nowIso,
      },
      {
        ticketNo: `UT-SAMPLE-${ymdCompact}-02`,
        status: 'CONFIRMED' as const,
        tripId,
        route: {
          routeId,
          from: routeCfg.origin,
          to: routeCfg.destination,
          origin: routeCfg.origin,
          destination: routeCfg.destination,
        },
        travelDate,
        busNumber,
        seats: ['5'],
        passengers: [{ seat: '5', name: 'Sagar Shinde', age: 26, gender: 'male' as const }],
        pickup: {
          id: 'p_kotla',
          name: routeId === 'AHM_PUN' ? 'Kotla Stand' : 'Shivajinagar',
          pickupTime: departureTime,
          time: departureTime,
        },
        drop: {
          id: 'd_wakadewadi',
          name: routeId === 'AHM_PUN' ? 'Wakadewadi' : 'Savedi',
          time: arrivalTime,
        },
        contactMobile: '9822022222',
        fare: { perSeatPaise: 20000, subtotalPaise: 20000, totalPaise: 20000 },
        payment: { method: 'UPI' },
        qrToken: `qr_sample_02_${ymdCompact}`,
        bookedAt: nowIso,
      },
      {
        ticketNo: `UT-SAMPLE-${ymdCompact}-03`,
        status: 'CONFIRMED' as const,
        tripId,
        route: {
          routeId,
          from: routeCfg.origin,
          to: routeCfg.destination,
          origin: routeCfg.origin,
          destination: routeCfg.destination,
        },
        travelDate,
        busNumber,
        seats: ['6'],
        passengers: [{ seat: '6', name: 'Neha Pawar', age: 24, gender: 'female' as const }],
        pickup: {
          id: 'p_supa',
          name: routeId === 'AHM_PUN' ? 'Supa Toll' : 'Viman Nagar',
          pickupTime: departureTime,
          time: departureTime,
        },
        drop: {
          id: 'd_swargate',
          name: routeId === 'AHM_PUN' ? 'Swargate' : 'Maliwada Stand',
          time: arrivalTime,
        },
        contactMobile: '9822033333',
        fare: { perSeatPaise: 20000, subtotalPaise: 20000, totalPaise: 20000 },
        payment: { method: 'WALLET' },
        qrToken: `qr_sample_03_${ymdCompact}`,
        bookedAt: nowIso,
      },
    ]

    for (const t of sampleTickets) {
      await TicketsRepository.saveTicket(t as any)
    }

    // Also update bus_seats cleanly so Boarding toggles / releases match seats 1,2,5,6
    try {
      const seatDoc = await SeatsRepository.getBusSeats(tripId, travelDate)
      seatDoc.seats['1'] = { state: 'CONFIRMED', gender: 'M', ticketNo: sampleTickets[0]!.ticketNo }
      seatDoc.seats['2'] = { state: 'CONFIRMED', gender: 'F', ticketNo: sampleTickets[0]!.ticketNo }
      seatDoc.seats['5'] = { state: 'CONFIRMED', gender: 'M', ticketNo: sampleTickets[1]!.ticketNo }
      seatDoc.seats['6'] = { state: 'CONFIRMED', gender: 'F', ticketNo: sampleTickets[2]!.ticketNo }
      await db.collection('bus_seats').doc(`${tripId}_${travelDate}`).set(seatDoc, { merge: true })
    } catch {}

    const resolved = await DriverRosterRepository.resolveDriverTripForPhone(samplePhone)

    return NextResponse.json({
      success: true,
      samplePhone,
      driverName,
      routeId,
      tripId,
      travelDate,
      departureTime,
      driverToken: resolved.authorized ? resolved.driverToken : null,
      message: `Live sample ready! Open /driver on mobile with phone ${samplePhone} (or view right below).`,
    })
  }
)
