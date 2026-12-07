export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { SeatsRepository, BusSeatsDoc, BusSeatEntry, buildPublicDoc } from '@/lib/data/seats.repo'
import { AvailabilityRepository } from '@/lib/data/availability.repo'
import { generateQrToken } from '@/lib/payments/signature'
import { bookSeatsInRtdb } from '@/lib/firebase/rtdb'
import { TicketDoc } from '@/lib/schemas/ticket.schema'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import { neighbours } from '@/lib/domain/seats/rules'

const ManualPassengerSchema = z.object({
  seat: z.string().min(1, 'Seat ID is required'),
  name: z.string().min(1, 'Passenger name is required'),
  age: z.coerce.number().min(1).max(120),
  gender: z.enum(['male', 'female', 'M', 'F', 'optional', 'any', '']).optional().default('optional'),
})

const ManualBookingRequestSchema = z.object({
  routeId: z.enum(['AHM_PUN', 'PUN_AHM']),
  travelDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  tripId: z.string().min(1, 'Trip ID is required'),
  busName: z.string().default('Uday Bus'),
  busNumber: z.string().default('MH 16 DP 4951'),
  seatLayout: z.string().default('3+2 Seater'),
  isFamily: z.boolean().optional(),
  pickup: z.object({
    name: z.string().min(1, 'Pickup point is required'),
    pickupTime: z.string().optional(),
    pointId: z.string().optional(),
  }),
  drop: z.object({
    name: z.string().min(1, 'Drop point is required'),
    pointId: z.string().optional(),
  }),
  passengers: z.array(ManualPassengerSchema).min(1, 'At least 1 passenger is required').max(10),
  contactMobile: z.string().regex(/^\d{10}$/, 'Mobile must be 10 digits'),
  email: z.string().email().optional().or(z.literal('')),
  paymentMethod: z.enum(['CASH', 'COUNTER_UPI', 'COMPLIMENTARY', 'GATEWAY']).default('CASH'),
  farePerSeat: z.coerce.number().min(0).max(5000).default(200),
  notes: z.string().optional(),
})

export const POST = withApiGateway(
  {
    name: 'admin.manualBooking',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_manual_booking', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_MANUAL_BOOKING',
  },
  async ({ req }) => {
    let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'Malformed JSON payload' } },
      { status: 400 }
    )
  }

  const parseResult = ManualBookingRequestSchema.safeParse(body)
  if (!parseResult.success) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parseResult.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', '),
        },
      },
      { status: 400 }
    )
  }

  const {
    routeId,
    travelDate,
    tripId,
    busName,
    busNumber,
    seatLayout,
    isFamily,
    pickup,
    drop,
    passengers,
    contactMobile,
    email,
    paymentMethod,
    farePerSeat,
    notes,
  } = parseResult.data

  const hasOptionalGender = passengers.some(
    (p) => !p.gender || p.gender === 'optional' || p.gender === 'any'
  )
  const isFamilyGroup = Boolean(isFamily) || hasOptionalGender

  const db = getAdminDb()
  const ticketNo = TicketsRepository.generateTicketNo(routeId)
  const grp = `manual_${Date.now()}_${ticketNo}`
  const nowIso = new Date().toISOString()
  const perSeatPaise = Math.round(farePerSeat * 100)
  const totalPaise = perSeatPaise * passengers.length
  const seatIds = passengers.map((p) => p.seat)
  const docId = `${tripId}_${travelDate}`
  const qrToken = generateQrToken(ticketNo, travelDate, busNumber)

  const resolveExplicitGender = (raw?: string): 'M' | 'F' | null => {
    if (raw === 'female' || raw === 'F') return 'F'
    if (raw === 'male' || raw === 'M') return 'M'
    return null
  }

  let normalizedGenders: Array<'M' | 'F'> = passengers.map(
    (p) => resolveExplicitGender(p.gender) ?? 'M'
  )

  const buildTicketDoc = (resolvedGenders: Array<'M' | 'F'>): TicketDoc => ({
    ticketNo,
    grp,
    uid: 'admin_manual_booking',
    status: 'CONFIRMED',
    route: {
      from: routeId === 'AHM_PUN' ? 'Ahilyanagar' : 'Pune',
      to: routeId === 'AHM_PUN' ? 'Pune' : 'Ahilyanagar',
      routeId,
    },
    travelDate,
    tripId,
    busName,
    busNumber,
    seatLayout,
    pickup: {
      pointId: pickup.pointId || '',
      name: pickup.name,
      pickupTime: pickup.pickupTime || '06:00',
      time: pickup.pickupTime || '06:00',
    },
    drop: {
      pointId: drop.pointId || '',
      name: drop.name,
    },
    passengers: passengers.map((p, idx) => ({
      seat: p.seat,
      title: '',
      name: p.name.trim(),
      age: p.age,
      gender: resolvedGenders[idx] === 'F' ? 'female' : 'male',
    })),
    contactMobile,
    email: email || undefined,
    fare: {
      perSeatPaise,
      seats: passengers.length,
      totalPaise,
      taxesPaise: 0,
    },
    payment: {
      method: paymentMethod === 'CASH' ? 'Cash at Counter' : paymentMethod === 'COUNTER_UPI' ? 'Counter UPI QR' : 'Admin Pass',
      paidAt: nowIso,
      razorpayPaise: totalPaise, // Source paid at counter
      walletDebitPaise: 0,
    },
    bookedAt: nowIso,
    qrToken,
    createdAt: nowIso,
    updatedAt: nowIso,
    schemaVersion: 1,
  })

  try {
    let committedTicketDoc = buildTicketDoc(normalizedGenders)

    await db.runTransaction(async (t) => {
      // 1. Execute ALL transaction reads before ANY writes (required by Cloud Firestore)
      const busDocRef = db.collection('bus_seats').doc(docId)
      const busSnap = await t.get(busDocRef)
      const availSnap = await AvailabilityRepository.readAvailabilitySnapInTx(t, routeId, travelDate)
      const busData = busSnap.exists ? (busSnap.data() as BusSeatsDoc) : null
      const existingSeats = busData?.seats || {}

      for (const sId of seatIds) {
        const existing = existingSeats[sId]
        if (existing && existing.state === 'CONFIRMED') {
          throw new AppError(
            ErrorCodes.SEAT_UNAVAILABLE,
            `Seat ${sId} is already booked on this bus.`
          )
        }
      }

      // Resolve any optional family genders harmoniously with existing confirmed neighbours on bus
      normalizedGenders = passengers.map((p) => {
        const explicit = resolveExplicitGender(p.gender)
        if (explicit) return explicit
        const adjSeats = neighbours(p.seat)
        for (const adj of adjSeats) {
          const existingAdj = existingSeats[adj]
          if (existingAdj && existingAdj.state === 'CONFIRMED' && existingAdj.gender) {
            return existingAdj.gender === 'F' ? 'F' : 'M'
          }
        }
        return 'M'
      })

      // 1b. Verify stranger gender adjacency rules (Male and Female strangers cannot be neighbours;
      // co-passengers inside a marked Family booking may sit next to each other cleanly).
      for (let idx = 0; idx < passengers.length; idx++) {
        const p = passengers[idx]!
        const pGender = normalizedGenders[idx]!
        const adjSeats = neighbours(p.seat)
        for (const adj of adjSeats) {
          // Check existing confirmed strangers on the bus
          const existingAdj = existingSeats[adj]
          if (existingAdj && existingAdj.state === 'CONFIRMED' && existingAdj.gender) {
            const adjGender = existingAdj.gender === 'F' ? 'F' : 'M'
            if (adjGender !== pGender) {
              throw new AppError(
                ErrorCodes.INVALID_INPUT,
                `Seat ${p.seat} (${pGender === 'F' ? 'Female' : 'Male'}) is adjacent to Seat ${adj} (${adjGender === 'F' ? 'Female' : 'Male'}). Male and female strangers cannot sit next to each other.`
              )
            }
          }
          // Check other co-passengers in non-family booking
          if (!isFamilyGroup) {
            const coIdx = passengers.findIndex((o, oIdx) => o.seat === adj && oIdx !== idx)
            if (coIdx !== -1) {
              const coGender = normalizedGenders[coIdx]!
              if (coGender !== pGender) {
                const coPax = passengers[coIdx]!
                throw new AppError(
                  ErrorCodes.INVALID_INPUT,
                  `Seats ${p.seat} and ${adj} are adjacent, but assigned to different genders (${p.name || 'P1'} and ${coPax.name || 'P2'}). Mark as Family Booking or choose across-aisle seats.`
                )
              }
            }
          }
        }
      }

      committedTicketDoc = buildTicketDoc(normalizedGenders)

      // 2. Write clean confirmed seats to bus_seats
      const updatedSeats: Record<string, BusSeatEntry> = {
        ...existingSeats,
      }
      passengers.forEach((p, idx) => {
        const genderMapped = normalizedGenders[idx]!
        updatedSeats[p.seat] = {
          state: 'CONFIRMED',
          grp,
          ticketNo,
          gender: genderMapped,
          ...(isFamilyGroup ? { fam: grp } : {}),
          heldBy: 'admin',
          updatedAt: nowIso,
        }
      })

      const updatedBusDoc: BusSeatsDoc = {
        tripId,
        date: travelDate,
        departureAt: busData?.departureAt || Date.now(),
        seats: updatedSeats,
        rulesVersion: 2,
        v: (busData?.v || 0) + 1,
        updatedAt: nowIso,
      }

      firestoreMeter.recordWrite('bus_seats', docId)
      t.set(busDocRef, updatedBusDoc)

      // 3. Write clean public mirror seat_public (no dotted keys or stale holds)
      const publicDocRef = db.collection('seat_public').doc(docId)
      const publicDoc = buildPublicDoc(updatedBusDoc, Date.now())
      firestoreMeter.recordWrite('seat_public', docId)
      t.set(publicDocRef, publicDoc)

      // 4. Update availability booked counter
      AvailabilityRepository.applyBookedAdjustmentInTx(t, availSnap, routeId, travelDate, tripId, passengers.length)

      // 5. Create Ticket Document
      TicketsRepository.createTicketInTx(t, committedTicketDoc)

      // 6. Create Booking Document
      const bookingRef = db.collection('bookings').doc(grp)
      firestoreMeter.recordWrite('bookings', grp)
      t.set(bookingRef, {
        id: grp,
        bookingId: grp,
        userId: 'admin_manual_booking',
        ticketId: ticketNo,
        ticketNo,
        tripId,
        routeId,
        busId: busNumber,
        travelDate,
        departureTime: pickup.pickupTime || '06:00',
        seatIds,
        pickup,
        drop,
        isFamily: isFamilyGroup,
        passengers: committedTicketDoc.passengers,
        totalAmount: totalPaise / 100,
        fare: {
          perSeat: farePerSeat,
          seats: passengers.length,
          total: totalPaise / 100,
        },
        paymentMode: paymentMethod,
        status: 'confirmed',
        source: 'ADMIN_OFFICE_COUNTER',
        notes: notes || (isFamilyGroup ? 'Booked at office counter (Family)' : 'Booked at office counter'),
        createdAt: nowIso,
        updatedAt: nowIso,
      })
    })

    // Async non-blocking RTDB mirror
    const seatGenders: Record<string, 'Male' | 'Female'> = {}
    passengers.forEach((p, idx) => {
      seatGenders[p.seat] = normalizedGenders[idx] === 'F' ? 'Female' : 'Male'
    })
    bookSeatsInRtdb({
      tripId,
      seatIds,
      userId: 'admin',
      ticketNo,
      bookingId: grp,
      seatGenders,
    }).catch(() => {})

    return NextResponse.json({
      success: true,
      ticketNo,
      pnr: ticketNo,
      ticket: committedTicketDoc,
      qrToken,
      message: `Ticket ${ticketNo} successfully booked and confirmed for ${passengers.length} passenger(s).`,
    })
  } catch (err: unknown) {
    console.error('[Manual Booking API] Error:', err)
    return AppError.fromUnknown(err).toResponse()
  }
})
