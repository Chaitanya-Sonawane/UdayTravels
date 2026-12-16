export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { evaluateDriverAccessWindow } from '@/lib/driver/driver-token'
import { updateTripBoarding } from '@/lib/driver/manifest-service'
import { verifyQrToken } from '@/lib/payments/signature'
import { safeConstantTimeEqual } from '@/lib/auth/password'
import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'

const VerifyQrSchema = z.object({
  token: z.string().min(1).optional(),
  qrData: z.string().min(3, 'QR code data is required').max(2048),
  markBoarded: z.boolean().default(true),
})

type VerifyQrBody = z.infer<typeof VerifyQrSchema>

function parseQrPayload(raw: string): { ticketNo: string; qrToken?: string } {
  const trimmed = raw.trim()

  // 1. JSON payload ({ ticketNo, qrToken })
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      const tNo = String(parsed.ticketNo || parsed.pnr || '').trim().toUpperCase()
      const qTok = typeof parsed.qrToken === 'string' ? parsed.qrToken.trim() : undefined
      if (tNo) return { ticketNo: tNo, qrToken: qTok }
    } catch {
      // Fall through to URL/string parsing
    }
  }

  // 2. Full URL (e.g. https://uday-travels.vercel.app/ticket/UT-AP-XYZ?token=UT-AP-XYZ.abc...)
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('udaytravels://')) {
    try {
      const parsed = new URL(trimmed)
      const parts = parsed.pathname.split('/').filter(Boolean)
      const ticketIdx = parts.findIndex((p) => p.toLowerCase() === 'ticket')
      const tNo = ticketIdx >= 0 && parts[ticketIdx + 1] ? decodeURIComponent(parts[ticketIdx + 1]!).toUpperCase() : ''
      const qTok = parsed.searchParams.get('token')?.trim() || undefined
      if (tNo) return { ticketNo: tNo, qrToken: qTok }
    } catch {
      // Fall through
    }
  }

  // 3. Signed qrToken string: "UT-PA-SMP001.<16hex>"
  const dotIdx = trimmed.indexOf('.')
  if (dotIdx > 0) {
    const tNo = trimmed.slice(0, dotIdx).trim().toUpperCase()
    return { ticketNo: tNo, qrToken: trimmed }
  }

  return { ticketNo: trimmed.toUpperCase() }
}

function normalizeTripKey(tripId: string): string {
  const clean = tripId.trim().toUpperCase()
  const match = clean.match(/(AHM_PUN|PUN_AHM)_(\d{4})/)
  return match ? `${match[1]}_${match[2]}` : clean
}

export const POST = withApiGateway<VerifyQrBody>(
  {
    name: 'driver.verifyQr',
    auth: 'DRIVER',
    rateLimit: { bucket: 'driver_verify_qr', max: 120, windowMs: 60_000, keyBy: 'ip+actor' },
    bodySchema: VerifyQrSchema,
    auditAction: 'DRIVER_QR_VERIFIED',
    cacheControl: 'no-store',
  },
  async ({ ctx }) => {
    const payload = ctx.driver!
    const windowInfo = evaluateDriverAccessWindow(payload)

    if (!windowInfo.effectiveUnlocked) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: {
            code: windowInfo.status === 'TOO_EARLY' ? 'LOCKED_BEFORE_WINDOW' : 'TRIP_COMPLETED_EXPIRED',
            message:
              windowInfo.status === 'TOO_EARLY'
                ? `QR scanning unlocks 1 hour before departure at ${windowInfo.unlockTimeLabel} IST.`
                : 'This trip window has expired.',
          },
        },
        { status: 403 }
      )
    }

    const parsed = parseQrPayload(ctx.body.qrData)
    if (!parsed.ticketNo) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: { code: 'INVALID_QR', message: 'Unrecognized ticket QR format.' },
        },
        { status: 400 }
      )
    }

    const ticket = await TicketsRepository.getTicket(parsed.ticketNo)
    if (!ticket) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: { code: 'TICKET_NOT_FOUND', message: `No booking found for ${parsed.ticketNo}.` },
        },
        { status: 404 }
      )
    }

    if (ticket.status !== 'CONFIRMED') {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          ticketNo: ticket.ticketNo,
          status: ticket.status,
          error: {
            code: 'TICKET_CANCELLED',
            message: `Ticket ${ticket.ticketNo} is ${ticket.status} and cannot be boarded.`,
          },
        },
        { status: 409 }
      )
    }

    // Verify signed qrToken whenever provided (reject forged QR payloads)
    if (parsed.qrToken) {
      const busNo = ticket.busNumber || payload.busNumber || 'MH 16 DP 4951'
      const matchesStored = Boolean(ticket.qrToken && safeConstantTimeEqual(parsed.qrToken, ticket.qrToken))
      const matchesCrypto = verifyQrToken(parsed.qrToken, ticket.ticketNo, ticket.travelDate, busNo)
      if (!matchesStored && !matchesCrypto) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            error: {
              code: 'INVALID_QR_SIGNATURE',
              message: `Security check failed: QR signature invalid for ${ticket.ticketNo}.`,
            },
          },
          { status: 403 }
        )
      }
    }

    // Ensure ticket belongs to this driver's assigned trip & date
    const sameDate = ticket.travelDate === payload.travelDate
    const sameTrip =
      ticket.tripId === payload.tripId || normalizeTripKey(ticket.tripId) === normalizeTripKey(payload.tripId)

    if (!sameDate || !sameTrip) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          ticketNo: ticket.ticketNo,
          error: {
            code: 'WRONG_TRIP_OR_DATE',
            message: `Ticket ${ticket.ticketNo} is for ${ticket.travelDate} (${ticket.tripId}), not this bus (${payload.departureTime}).`,
          },
        },
        { status: 409 }
      )
    }

    const seats = (ticket.passengers || []).map((p) => p.seat).filter(Boolean)
    const manifestDocId = `manifest_${payload.tripId}_${payload.travelDate}`
    const db = getAdminDb()
    firestoreMeter.recordRead('trip_manifest', manifestDocId)
    const manifestSnap = await db.collection('trip_manifest').doc(manifestDocId).get()
    const boardedSeats = manifestSnap.exists ? manifestSnap.data()?.boardedSeats || {} : {}

    const alreadyBoarded =
      seats.length > 0 && seats.every((s) => Boolean(boardedSeats[s]?.boarded))

    const markedSeats: string[] = []
    if (ctx.body.markBoarded && !alreadyBoarded) {
      for (const s of seats) {
        if (!boardedSeats[s]?.boarded) {
          await updateTripBoarding({
            tripId: payload.tripId,
            date: payload.travelDate,
            seatNo: s,
            ticketNo: ticket.ticketNo,
            boarded: true,
          })
          markedSeats.push(s)
        }
      }
    }

    return NextResponse.json({
      success: true,
      verified: true,
      ticketNo: ticket.ticketNo,
      travelDate: ticket.travelDate,
      pickupStop: ticket.pickup?.name || 'Office',
      dropStop: ticket.drop?.name || 'Destination',
      contactMobile: ticket.contactMobile,
      seats,
      passengers: (ticket.passengers || []).map((p) => ({
        seat: p.seat,
        name: p.name,
        age: p.age,
        gender: p.gender,
      })),
      alreadyBoarded,
      markedBoarded: markedSeats.length > 0,
      markedSeats,
      message: alreadyBoarded
        ? `Ticket ${ticket.ticketNo} already verified & boarded (${seats.join(', ')}).`
        : ctx.body.markBoarded
        ? `Verified & Boarded: ${ticket.ticketNo} (${seats.join(', ')}).`
        : `Verified valid ticket: ${ticket.ticketNo} (${seats.join(', ')}).`,
    })
  }
)
