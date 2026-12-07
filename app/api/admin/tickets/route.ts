export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { TicketsRepository } from '@/lib/data/tickets.repo'

const AdminTicketPatchSchema = z.object({
  ticketNo: z.string().min(3),
  contactMobile: z.string().regex(/^\d{10}$/, 'Enter a valid 10-digit mobile number').optional(),
  email: z.string().email().optional().or(z.literal('')),
  busNumber: z.string().trim().min(2).max(40).optional(),
  pickupName: z.string().trim().min(2).max(120).optional(),
  pickupTime: z.string().trim().max(20).optional(),
  dropName: z.string().trim().min(2).max(120).optional(),
  passengers: z
    .array(
      z.object({
        seat: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        age: z.coerce.number().int().min(1).max(120),
        gender: z.enum(['male', 'female']),
      })
    )
    .optional(),
})

export const GET = withApiGateway(
  {
    name: 'admin.tickets.search',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_tickets_search', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const q = searchParams.get('q') || ''

    try {
      const tickets = await TicketsRepository.searchTickets(q)
      return NextResponse.json({
        success: true,
        count: tickets.length,
        tickets,
      })
    } catch (err: any) {
      console.error('[Admin Tickets Search API] Error:', err)
      return NextResponse.json(
        { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to search tickets' } },
        { status: 500 }
      )
    }
  }
)

export const PATCH = withApiGateway(
  {
    name: 'admin.tickets.update',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_tickets_update', max: 40, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: AdminTicketPatchSchema,
    auditAction: 'ADMIN_TICKET_UPDATED',
  },
  async ({ ctx }) => {
    const body = ctx.body
    const existing = await TicketsRepository.getTicket(body.ticketNo)
    if (!existing) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: `Ticket ${body.ticketNo} not found` } },
        { status: 404 }
      )
    }

    const updatedPassengers = body.passengers
      ? existing.passengers.map((p) => {
          const match = body.passengers!.find((np) => np.seat === p.seat)
          return match
            ? { ...p, name: match.name.trim(), age: match.age, gender: match.gender }
            : p
        })
      : existing.passengers

    const updatedTicket = {
      ...existing,
      ...(body.contactMobile ? { contactMobile: body.contactMobile } : {}),
      ...(body.email !== undefined ? { email: body.email || undefined } : {}),
      ...(body.busNumber ? { busNumber: body.busNumber } : {}),
      pickup: {
        ...existing.pickup,
        ...(body.pickupName ? { name: body.pickupName } : {}),
        ...(body.pickupTime ? { pickupTime: body.pickupTime, time: body.pickupTime } : {}),
      },
      drop: {
        ...existing.drop,
        ...(body.dropName ? { name: body.dropName } : {}),
      },
      passengers: updatedPassengers,
      updatedAt: new Date().toISOString(),
    }

    await TicketsRepository.saveTicket(updatedTicket)
    return NextResponse.json({
      success: true,
      message: `Updated ticket ${body.ticketNo} details.`,
      ticket: updatedTicket,
    })
  }
)
