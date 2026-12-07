export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { TripsRepository } from '@/lib/data/trips.repo'
import { RouteId, ROUTES } from '@/lib/config/routes'
import { getBusTemplate, BusTemplateId } from '@/lib/domain/seats/bus-templates'
import {
  AHILYANAGAR_PICKUP_RAW,
  PUNE_DROP_RAW,
  PUNE_PICKUP_RAW,
} from '@/lib/routes/seed-data'
import { TicketDoc } from '@/lib/schemas/ticket.schema'

export interface RoutePassengerRecord {
  srNo: number
  ticketNo: string
  grp?: string
  isGroupBooking: boolean
  name: string
  age: number
  gender: 'male' | 'female'
  mobile: string
  pickupStop: string
  pickupSequence: number
  pickupTime: string
  dropStop: string
  dropSequence: number
  seatNo: string
  tripId: string
  busNumber: string
  busName: string
  departureTime: string
  fare: number
  bookedAt: string
  bookedAtFormatted: string
  bookingChannel: 'COUNTER' | 'WALLET' | 'ONLINE'
  ticketTotalSeats: number
  ticketTotalFare: number
  boarded: boolean
  boardedAt?: string
  paymentMethod: string
  status: 'COMING' | 'NOT_COMING'
  cancelledAt?: string
  cancellationReason?: string
}

export interface RouteTripBreakdown {
  tripId: string
  busNumber: string
  departureTime: string
  arrivalTime: string
  totalSeats: number
  bookedSeats: number
  availableSeats: number
  boardedCount: number
  pendingCount: number
  maleCount: number
  femaleCount: number
  revenueInr: number
}

function formatISTDateTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString))
  } catch {
    return isoString
  }
}

export interface StopCountBreakdown {
  stopName: string
  sequence: number
  time?: string
  count: number
}

// Canonical route sequence lookup helpers
function getStopSequence(stopName: string, isAhmPun: boolean): { sequence: number; time: string } {
  const clean = (stopName || '').toLowerCase().trim()
  const pickupList = isAhmPun ? AHILYANAGAR_PICKUP_RAW : PUNE_PICKUP_RAW

  // 1. Exact match
  const exactIdx = pickupList.findIndex((p) => p.name.toLowerCase() === clean)
  if (exactIdx >= 0) {
    return { sequence: exactIdx + 1, time: pickupList[exactIdx]!.time }
  }

  // 2. Substring match
  const subIdx = pickupList.findIndex(
    (p) => clean.includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(clean)
  )
  if (subIdx >= 0) {
    return { sequence: subIdx + 1, time: pickupList[subIdx]!.time }
  }

  return { sequence: 999, time: '06:30' }
}

function getDropSequence(dropName: string, isAhmPun: boolean): number {
  const clean = (dropName || '').toLowerCase().trim()
  const dropList = isAhmPun ? PUNE_DROP_RAW : AHILYANAGAR_PICKUP_RAW.map((p) => p.name)

  const exactIdx = dropList.findIndex((d) => d.toLowerCase() === clean)
  if (exactIdx >= 0) return exactIdx + 1

  const subIdx = dropList.findIndex(
    (d) => clean.includes(d.toLowerCase()) || d.toLowerCase().includes(clean)
  )
  if (subIdx >= 0) return subIdx + 1

  return 999
}

const CreateRoutePassengerSchema = z.object({
  routeId: z.enum(['AHM_PUN', 'PUN_AHM']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  tripId: z.string().optional(),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  mobile: z.string().min(10, 'Valid 10-digit mobile number required'),
  pickupStop: z.string().min(2, 'Pickup stop is required'),
  dropStop: z.string().min(2, 'Drop stop is required'),
  seatNo: z.string().optional(),
  age: z.coerce.number().min(1).max(120).default(30),
  gender: z.enum(['male', 'female']).default('male'),
  fare: z.coerce.number().min(50).max(5000).default(200),
})

/**
 * GET /api/admin/route-passengers?route=AHM_PUN&date=2026-11-20&tripId=...
 * Returns all confirmed booking passengers for the selected route in ROUTE-WISE SORTED ORDER.
 */
export const GET = withApiGateway(
  {
    name: 'admin.routePassengers.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_route_passengers_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
  const routeParam = searchParams.get('route') || searchParams.get('routeId') || 'AHM_PUN'
  const dateParam = searchParams.get('date') || new Date().toISOString().slice(0, 10)
  const tripFilter = searchParams.get('tripId') || null

  const isAhmPun = routeParam === 'AHM_PUN' || routeParam === 'ahilyanagar_to_pune'

  try {
    const db = getAdminDb()
    const [tickets, manifestSnap, scheduledTrips] = await Promise.all([
      TicketsRepository.listTicketsForRoute(routeParam, dateParam),
      db.collection('trip_manifest').get(),
      TripsRepository.getTripsByDate(dateParam, routeParam as RouteId).catch(() => []),
    ])
    const confirmedTickets = tickets.filter((t) => t.status === 'CONFIRMED')

    // Scope manifest reads to this date
    const manifestMap: Record<string, any> = {}
    manifestSnap.forEach((doc) => {
      const data = doc.data()
      const docDate = data?.travelDate || ''
      if (docDate && docDate !== dateParam && !doc.id.endsWith(`_${dateParam}`)) return
      if (!docDate && !doc.id.endsWith(`_${dateParam}`)) return
      if (data?.boardedSeats) {
        Object.entries(data.boardedSeats).forEach(([sId, val]: [string, any]) => {
          manifestMap[`${doc.id}_${sId}`] = val
        })
      }
    })

    const rawList: Omit<RoutePassengerRecord, 'srNo'>[] = []

    for (const ticket of tickets) {
      if (tripFilter && ticket.tripId !== tripFilter) {
        continue
      }

      const tStatus = String(ticket.status || '').toUpperCase()
      const isWholeCancelled =
        tStatus === 'CANCELLED' ||
        tStatus === 'CANCELED' ||
        tStatus === 'REFUND_INITIATED' ||
        Boolean(ticket.cancelledAt && tStatus !== 'CONFIRMED')

      const activePax = !isWholeCancelled && tStatus === 'CONFIRMED' ? ticket.passengers || [] : []
      const cancelledPax = Array.isArray((ticket as any).cancelledPassengers)
        ? ((ticket as any).cancelledPassengers as typeof ticket.passengers)
        : isWholeCancelled
        ? ticket.passengers || []
        : []

      if (activePax.length === 0 && cancelledPax.length === 0) {
        continue
      }

      const pStop = ticket.pickup?.name || (isAhmPun ? 'Office' : 'Wakadewadi')
      const dStop = ticket.drop?.name || (isAhmPun ? 'Wakadewadi' : 'Delhigate')
      const { sequence: pSeq, time: pTime } = getStopSequence(pStop, isAhmPun)
      const dSeq = getDropSequence(dStop, isAhmPun)
      const paymentMethodRaw = String(ticket.payment?.method || 'CASH').toUpperCase()
      const bookingChannel: 'COUNTER' | 'WALLET' | 'ONLINE' =
        ticket.uid === 'admin_manual_booking' ||
        paymentMethodRaw.includes('CASH') ||
        paymentMethodRaw.includes('COUNTER')
          ? 'COUNTER'
          : paymentMethodRaw === 'WALLET' ||
            ((ticket.payment?.walletDebitPaise || 0) > 0 && !(ticket.payment?.razorpayPaise > 0))
          ? 'WALLET'
          : 'ONLINE'

      const perSeatFare = ticket.fare?.perSeatPaise
        ? Math.round(ticket.fare.perSeatPaise / 100)
        : 200
      const ticketTotalSeats = Math.max(1, activePax.length + cancelledPax.length)
      const isGroupBooking = ticketTotalSeats > 1
      const ticketTotalFare = ticket.fare?.totalPaise
        ? Math.round(ticket.fare.totalPaise / 100)
        : perSeatFare * ticketTotalSeats
      const bookedAtIso = ticket.bookedAt || ticket.createdAt || new Date().toISOString()
      const depMatch = ticket.tripId?.match(/(?:^|_)(\d{4})(?:_|$)/)?.[1]
      const depTimeFormatted = depMatch
        ? `${depMatch.slice(0, 2)}:${depMatch.slice(2, 4)}`
        : '06:00'

      for (const p of activePax) {
        const boardedKey = `manifest_${ticket.tripId}_${ticket.travelDate}_${p.seat}`
        const boardedEntry = manifestMap[boardedKey]
        const isBoarded = !!boardedEntry?.boarded

        rawList.push({
          ticketNo: ticket.ticketNo,
          grp: ticket.grp,
          isGroupBooking,
          name: p.name,
          age: p.age,
          gender: p.gender,
          mobile: ticket.contactMobile || '+91 98220 00000',
          pickupStop: pStop,
          pickupSequence: pSeq,
          pickupTime: ticket.pickup?.pickupTime || ticket.pickup?.time || pTime,
          dropStop: dStop,
          dropSequence: dSeq,
          seatNo: p.seat,
          tripId: ticket.tripId || `${routeParam}_0600`,
          busNumber: ticket.busNumber || 'MH 16 DP 4951',
          busName: ticket.busName && !ticket.busName.includes('Uday Express') ? ticket.busName : 'Uday Bus',
          departureTime: depTimeFormatted,
          fare: perSeatFare,
          bookedAt: bookedAtIso,
          bookedAtFormatted: formatISTDateTime(bookedAtIso),
          bookingChannel,
          ticketTotalSeats,
          ticketTotalFare,
          boarded: isBoarded,
          boardedAt: boardedEntry?.boardedAt,
          paymentMethod: ticket.payment?.method || 'CASH',
          status: 'COMING',
        })
      }

      for (const cp of cancelledPax) {
        rawList.push({
          ticketNo: ticket.ticketNo,
          grp: ticket.grp,
          isGroupBooking,
          name: cp.name,
          age: cp.age,
          gender: cp.gender,
          mobile: ticket.contactMobile || '+91 98220 00000',
          pickupStop: pStop,
          pickupSequence: pSeq,
          pickupTime: ticket.pickup?.pickupTime || ticket.pickup?.time || pTime,
          dropStop: dStop,
          dropSequence: dSeq,
          seatNo: cp.seat,
          tripId: ticket.tripId || `${routeParam}_0600`,
          busNumber: ticket.busNumber || 'MH 16 DP 4951',
          busName: ticket.busName && !ticket.busName.includes('Uday Express') ? ticket.busName : 'Uday Bus',
          departureTime: depTimeFormatted,
          fare: perSeatFare,
          bookedAt: bookedAtIso,
          bookedAtFormatted: formatISTDateTime(bookedAtIso),
          bookingChannel,
          ticketTotalSeats,
          ticketTotalFare,
          boarded: false,
          paymentMethod: ticket.payment?.method || 'CASH',
          status: 'NOT_COMING',
          cancelledAt: ticket.cancelledAt || ticket.updatedAt,
          cancellationReason: ticket.cancellationReason || 'Cancelled',
        })
      }
    }

    // STRICT ROUTE-WISE + GROUPED SORTING:
    // 1. Coming (CONFIRMED) before Not Coming (CANCELLED)
    // 2. Pickup stop route sequence ascending
    // 3. Pickup stop scheduled reporting time
    // 4. Ticket number (keeps group co-passengers booked together adjacent)
    // 5. Seat number alphabetical/numerical
    rawList.sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'COMING' ? -1 : 1
      }
      if (a.pickupSequence !== b.pickupSequence) {
        return a.pickupSequence - b.pickupSequence
      }
      if (a.pickupTime !== b.pickupTime) {
        return a.pickupTime.localeCompare(b.pickupTime)
      }
      if (a.ticketNo !== b.ticketNo) {
        return a.ticketNo.localeCompare(b.ticketNo)
      }
      return a.seatNo.localeCompare(b.seatNo, undefined, { numeric: true })
    })

    // Assign sequential Sr No in route-wise order
    const passengers: RoutePassengerRecord[] = rawList.map((p, idx) => ({
      ...p,
      srNo: idx + 1,
    }))

    const comingPassengers = passengers.filter((p) => p.status === 'COMING')
    const notComingPassengers = passengers.filter((p) => p.status === 'NOT_COMING')

    // Calculate Stop-by-Stop Boarding Breakdown (active/coming riders)
    const canonicalStops = isAhmPun ? AHILYANAGAR_PICKUP_RAW : PUNE_PICKUP_RAW
    const stopCountMap: Record<string, number> = {}
    comingPassengers.forEach((p) => {
      stopCountMap[p.pickupStop] = (stopCountMap[p.pickupStop] || 0) + 1
    })

    const stopBreakdown: StopCountBreakdown[] = canonicalStops
      .map((item, idx) => ({
        stopName: item.name,
        sequence: idx + 1,
        time: item.time,
        count: stopCountMap[item.name] || 0,
      }))
      .filter((s) => s.count > 0 || s.sequence <= 5)

    // Compute per-trip breakdown for this route & date (across all non-filtered passengers)
    const allConfirmedForRoute = tripFilter ? confirmedTickets : confirmedTickets
    const defaultTrips = TripsRepository.generateDefaultTrips(dateParam, routeParam as RouteId)
    const tripInfoMap = new Map<string, RouteTripBreakdown>()
    for (const dt of [...defaultTrips, ...scheduledTrips]) {
      const tId = (dt as any).tripId || (dt as any).id
      if (!tId || (dt as any).status === 'cancelled') continue
      const prev = tripInfoMap.get(tId)
      const cap = Number((dt as any).totalSeats || prev?.totalSeats || 44)
      tripInfoMap.set(tId, {
        tripId: tId,
        busNumber: (dt as any).busNumber || prev?.busNumber || 'MH 16 DP 4951',
        departureTime: (dt as any).departureTime || prev?.departureTime || '06:00',
        arrivalTime: (dt as any).arrivalTime || prev?.arrivalTime || '09:15',
        totalSeats: cap,
        bookedSeats: 0,
        availableSeats: cap,
        boardedCount: 0,
        pendingCount: 0,
        maleCount: 0,
        femaleCount: 0,
        revenueInr: 0,
      })
    }

    for (const t of allConfirmedForRoute) {
      const tId = t.tripId || `${routeParam}_0600`
      if (!tripInfoMap.has(tId)) {
        const depMatch = tId.match(/(?:^|_)(\d{4})(?:_|$)/)?.[1]
        tripInfoMap.set(tId, {
          tripId: tId,
          busNumber: t.busNumber || 'MH 16 DP 4951',
          departureTime: depMatch ? `${depMatch.slice(0, 2)}:${depMatch.slice(2, 4)}` : '06:00',
          arrivalTime: '09:15',
          totalSeats: 44,
          bookedSeats: 0,
          availableSeats: 44,
          boardedCount: 0,
          pendingCount: 0,
          maleCount: 0,
          femaleCount: 0,
          revenueInr: 0,
        })
      }
      const entry = tripInfoMap.get(tId)!
      for (const p of t.passengers || []) {
        entry.bookedSeats += 1
        if (p.gender === 'female') entry.femaleCount += 1
        else entry.maleCount += 1
        const boardedKey = `manifest_${t.tripId}_${t.travelDate}_${p.seat}`
        if (manifestMap[boardedKey]?.boarded) entry.boardedCount += 1
      }
      const ticketRev = t.fare?.totalPaise
        ? Math.round(t.fare.totalPaise / 100)
        : (t.passengers?.length || 1) * 200
      entry.revenueInr += ticketRev
      entry.pendingCount = Math.max(0, entry.bookedSeats - entry.boardedCount)
      entry.availableSeats = Math.max(0, entry.totalSeats - entry.bookedSeats)
    }

    const tripBreakdown = Array.from(tripInfoMap.values()).sort((a, b) =>
      a.departureTime.localeCompare(b.departureTime)
    )

    const boardedCount = comingPassengers.filter((p) => p.boarded).length
    const maleCount = comingPassengers.filter((p) => p.gender === 'male').length
    const femaleCount = comingPassengers.filter((p) => p.gender === 'female').length
    const totalRevenueInr = comingPassengers.reduce((acc, p) => acc + p.fare, 0)
    const totalCapacity = tripBreakdown.reduce((acc, t) => acc + t.totalSeats, 0)

    return NextResponse.json({
      success: true,
      routeId: routeParam,
      date: dateParam,
      totalPassengers: comingPassengers.length,
      routeSummary: {
        routeId: routeParam,
        routeName: ROUTES[routeParam as RouteId]?.name || (isAhmPun ? 'Ahilyanagar → Pune' : 'Pune → Ahilyanagar'),
        totalConfirmed: comingPassengers.length,
        boardedCount,
        pendingCount: Math.max(0, comingPassengers.length - boardedCount),
        notComingCount: notComingPassengers.length,
        maleCount,
        femaleCount,
        totalRevenueInr,
        totalCapacity,
        activeBuses: tripBreakdown.length,
      },
      tripBreakdown,
      stopBreakdown,
      passengers,
    })
  } catch (err: any) {
    console.error('[Route Passengers GET Error]:', err)
    return NextResponse.json(
      { success: false, error: err.message || 'Failed to fetch route passengers' },
      { status: 500 }
    )
  }
})

/**
 * POST /api/admin/route-passengers
 * Creates & saves booking person information for the selected route.
 * Automatically saves Sr No, Name, Pickup, Drop, Phone Number & Seat into the database.
 */
export const POST = withApiGateway(
  {
    name: 'admin.routePassengers.create',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_route_passengers_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_ROUTE_PASSENGER_CREATED',
  },
  async ({ req }) => {
    try {
    const body = await req.json()
    const parsed = CreateRoutePassengerSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_FAILED',
            message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', '),
          },
        },
        { status: 400 }
      )
    }

    const {
      routeId,
      date,
      tripId: inputTripId,
      name,
      mobile,
      pickupStop,
      dropStop,
      seatNo: inputSeatNo,
      age,
      gender,
      fare,
    } = parsed.data

    const isAhmPun = routeId === 'AHM_PUN'
    const db = getAdminDb()
    const isoNow = new Date().toISOString()

    // 1. Resolve Trip ID
    let tripId = inputTripId
    let busNumber = isAhmPun ? 'MH 16 DP 4951' : 'MH 16 DV 1003'
    let busName = 'Uday Bus'
    let templateId: BusTemplateId = isAhmPun ? 'BUS_55' : 'BUS_44'
    let departureTime = isAhmPun ? '06:00' : '06:30'

    if (!tripId) {
      const repoTrips = await TripsRepository.getTripsByDate(date, routeId)
      const activeTrip = repoTrips.find((t) => t.status !== 'cancelled') || repoTrips[0]
      if (activeTrip) {
        tripId = activeTrip.tripId || activeTrip.id
        busNumber = activeTrip.busNumber || busNumber
        busName = activeTrip.busName || busName
        departureTime = activeTrip.departureTime || departureTime
        if (activeTrip.totalSeats === 44) templateId = 'BUS_44'
        else if (activeTrip.totalSeats === 33) templateId = 'BUS_33'
      } else {
        tripId = `${routeId}_0600_4951`
      }
    } else {
      const tripDoc = await TripsRepository.getTripById(tripId)
      if (tripDoc) {
        busNumber = tripDoc.busNumber || busNumber
        busName = tripDoc.busName || busName
        departureTime = tripDoc.departureTime || departureTime
        if (tripDoc.totalSeats === 44) templateId = 'BUS_44'
        else if (tripDoc.totalSeats === 33) templateId = 'BUS_33'
      }
    }

    const template = getBusTemplate(templateId)

    // 2. Resolve & Allocate Seat
    const seatsDocId = `${tripId}_${date}`
    const busSeatsDoc = await SeatsRepository.getBusSeats(tripId, date)
    const takenSeats = busSeatsDoc?.seats || {}

    let assignedSeat = inputSeatNo?.toUpperCase().trim()

    if (assignedSeat) {
      const currentState = takenSeats[assignedSeat]?.state
      if (currentState === 'CONFIRMED' || (currentState as string) === 'BOOKED') {
        return NextResponse.json(
          { error: { code: 'SEAT_TAKEN', message: `Seat ${assignedSeat} is already booked on this bus.` } },
          { status: 409 }
        )
      }
    } else {
      // Auto-assign next open seat in template order
      const openSeat = template.allSeatIds.find((sId) => {
        const s = takenSeats[sId]
        return !s || (s.state as string) === 'AVAILABLE' || (s.state as string) === 'available'
      })

      if (!openSeat) {
        return NextResponse.json(
          { error: { code: 'BUS_FULL', message: 'All seats on this bus are already booked.' } },
          { status: 409 }
        )
      }
      assignedSeat = openSeat
    }

    // 3. Format Mobile & Generate Canonical Ticket
    const digitsOnly = mobile.replace(/\D/g, '')
    const normalizedMobile = digitsOnly.length === 10 ? `+91 ${digitsOnly}` : digitsOnly.startsWith('91') && digitsOnly.length === 12 ? `+91 ${digitsOnly.slice(2)}` : mobile
    const ticketNo = TicketsRepository.generateTicketNo(routeId)
    const bookingId = `bk_route_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`
    const { time: pickupTime } = getStopSequence(pickupStop, isAhmPun)

    // 4. Save Ticket Document in Firestore
    const ticketDoc: TicketDoc = {
      ticketNo,
      grp: bookingId,
      uid: `usr_route_${digitsOnly.slice(-10)}`,
      status: 'CONFIRMED',
      route: {
        from: isAhmPun ? 'Ahilyanagar' : 'Pune',
        to: isAhmPun ? 'Pune' : 'Ahilyanagar',
        routeId,
      },
      travelDate: date,
      tripId,
      busName,
      busNumber,
      seatLayout: `${template.layoutType} Seater`,
      pickup: {
        pointId: `pp_${pickupStop.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        name: pickupStop,
        time: pickupTime,
        pickupTime,
      },
      drop: {
        pointId: `dp_${dropStop.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        name: dropStop,
      },
      passengers: [
        {
          seat: assignedSeat,
          title: '',
          name: name.trim(),
          age,
          gender,
        },
      ],
      contactMobile: normalizedMobile,
      fare: {
        perSeatPaise: fare * 100,
        seats: 1,
        totalPaise: fare * 100,
        taxesPaise: 0,
      },
      payment: {
        method: 'OFFICE_COUNTER_CASH',
        walletDebitPaise: 0,
        razorpayPaise: 0,
        paidAt: isoNow,
      },
      bookedAt: isoNow,
      qrToken: `qr_${ticketNo}_${Date.now()}`,
      createdAt: isoNow,
      updatedAt: isoNow,
      schemaVersion: 1,
    }

    firestoreMeter.recordWrite('tickets', ticketNo)
    await db.collection('tickets').doc(ticketNo).set(ticketDoc)

    // 5. Update Seat Map in bus_seats & seat_public
    firestoreMeter.recordWrite('bus_seats', seatsDocId)
    await db.collection('bus_seats').doc(seatsDocId).set(
      {
        tripId,
        date,
        busNumber,
        templateId,
        seats: {
          ...takenSeats,
          [assignedSeat]: {
            state: 'CONFIRMED',
            gender,
            ticketNo,
            passengerName: name.trim(),
            pickupStop,
            dropStop,
            updatedAt: isoNow,
          },
        },
        updatedAt: isoNow,
      },
      { merge: true }
    )

    firestoreMeter.recordWrite('seat_public', seatsDocId)
    await db.collection('seat_public').doc(seatsDocId).set(
      {
        seats: {
          [assignedSeat]: 'CONFIRMED',
        },
        updatedAt: isoNow,
      },
      { merge: true }
    )

    // 6. Record booking in trip document
    try {
      await TripsRepository.recordBookingInTrip(tripId, 1, [assignedSeat])
    } catch {}

    const { sequence: pickupSeq } = getStopSequence(pickupStop, isAhmPun)
    const dropSeq = getDropSequence(dropStop, isAhmPun)

    return NextResponse.json({
      success: true,
      message: `✓ Saved ${name} to Route ${ROUTES[routeId].name}! Assigned Seat ${assignedSeat} (${ticketNo}).`,
      ticketNo,
      passenger: {
        name: name.trim(),
        mobile: normalizedMobile,
        pickupStop,
        pickupSequence: pickupSeq,
        pickupTime,
        dropStop,
        dropSequence: dropSeq,
        seatNo: assignedSeat,
        ticketNo,
        tripId,
        busNumber,
        fare,
        bookedAt: isoNow,
      },
    })
  } catch (err: any) {
    console.error('[Route Passengers POST Error]:', err)
    return NextResponse.json(
      {
        error: {
          code: 'CREATION_FAILED',
          message: err.message || 'Failed to save passenger to route',
        },
      },
      { status: 500 }
    )
  }
})
