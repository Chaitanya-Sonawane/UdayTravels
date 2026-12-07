export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import { getTicket } from '@/lib/mock-tickets'
import { canAccessTicket } from '@/lib/server/ticket-access'
import { isProductionRuntime } from '@/lib/server/env'

const UserTicketPatchSchema = z.object({
  contactMobile: z.string().regex(/^\d{10}$/, 'Enter a valid 10-digit mobile number').optional(),
  email: z.string().email().optional().or(z.literal('')),
  pickupName: z.string().trim().min(2).max(120).optional(),
  passengers: z
    .array(
      z.object({
        seat: z.string().min(1),
        name: z.string().trim().min(1).max(80),
        age: z.coerce.number().int().min(1).max(120),
      })
    )
    .optional(),
})

export const GET = withApiGateway<unknown, unknown, { ticketNo: string }>(
  {
    name: 'tickets.detail',
    auth: 'PUBLIC_SCOPED',
    rateLimit: { bucket: 'tickets_detail', max: 30, windowMs: 5 * 60_000, keyBy: 'ip' },
  },
  async ({ req, ctx }) => {
    const { ticketNo } = ctx.params
    if (!ticketNo) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'ticketNo is required' } },
        { status: 400 }
      )
    }

    try {
      let ticket = await TicketsRepository.getTicket(ticketNo)
      let isMockFixture = false

      // Resolve via Order only on exact grp/hold ID (no substring search enumeration)
      if (!ticket && (ticketNo.startsWith('hold_') || ticketNo.startsWith('grp_'))) {
        const order = await OrdersRepository.getOrder(ticketNo)
        if (order?.ticketNo) {
          ticket = await TicketsRepository.getTicket(order.ticketNo)
        }
      }

      if (!ticket && !isProductionRuntime()) {
        const mock = getTicket(ticketNo) as any
        if (mock) {
          ticket = mock
          isMockFixture = true
        }
      }

      if (!ticket) {
        throw new AppError(ErrorCodes.NOT_FOUND, `Ticket ${ticketNo} not found`)
      }

      const access = await canAccessTicket(req, ticket, { allowDevMockFixture: isMockFixture })
      if (!access.allowed) {
        throw new AppError(
          ErrorCodes.FORBIDDEN,
          'Authentication or booking mobile/token verification required to view this ticket'
        )
      }

      return NextResponse.json(ticket, { status: 200 })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)

type UserTicketPatchBody = z.infer<typeof UserTicketPatchSchema>

export const PATCH = withApiGateway<UserTicketPatchBody, unknown, { ticketNo: string }>(
  {
    name: 'tickets.update',
    auth: 'PUBLIC_SCOPED',
    rateLimit: { bucket: 'tickets_update', max: 20, windowMs: 5 * 60_000, keyBy: 'ip' },
    bodySchema: UserTicketPatchSchema,
    auditAction: 'TICKET_DETAILS_UPDATED',
  },
  async ({ req, ctx }) => {
    const { ticketNo } = ctx.params
    if (!ticketNo) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'ticketNo is required' } },
        { status: 400 }
      )
    }

    try {
      const existing = await TicketsRepository.getTicket(ticketNo)
      if (!existing) {
        throw new AppError(ErrorCodes.NOT_FOUND, `Ticket ${ticketNo} not found`)
      }

      const access = await canAccessTicket(req, existing)
      if (!access.allowed) {
        throw new AppError(
          ErrorCodes.FORBIDDEN,
          'Authentication or ticket verification token required to edit this ticket'
        )
      }

      if (existing.status !== 'CONFIRMED') {
        throw new AppError(
          ErrorCodes.INVALID_TICKET_STATE,
          `Cannot edit a ticket in ${existing.status} status`
        )
      }

      const body = ctx.body
      const updatedPassengers = body.passengers
        ? existing.passengers.map((p) => {
            const match = body.passengers!.find((np) => np.seat === p.seat)
            return match ? { ...p, name: match.name.trim(), age: match.age } : p
          })
        : existing.passengers

      const updatedTicket = {
        ...existing,
        ...(body.contactMobile ? { contactMobile: body.contactMobile } : {}),
        ...(body.email !== undefined ? { email: body.email || undefined } : {}),
        pickup: {
          ...existing.pickup,
          ...(body.pickupName ? { name: body.pickupName } : {}),
        },
        passengers: updatedPassengers,
        updatedAt: new Date().toISOString(),
      }

      await TicketsRepository.saveTicket(updatedTicket)
      return NextResponse.json({
        success: true,
        message: 'Ticket details updated.',
        ticket: updatedTicket,
      })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
