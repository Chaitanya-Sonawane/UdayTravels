export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { reconcilePaidOrder, reconcileUserPendingOrders } from '@/lib/payments/confirm'
import { AppError } from '@/lib/errors/app-error'
import { canAccessTicket } from '@/lib/server/ticket-access'

export const GET = withApiGateway(
  {
    name: 'bookings.get',
    auth: 'USER',
    rateLimit: { bucket: 'bookings_get', max: 60, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
  },
  async ({ req, ctx }) => {
    const uid = ctx.uid!
    const { searchParams } = new URL(req.url)
    const ticketNo = searchParams.get('ticketNo')
    const grp = searchParams.get('grp')

    // Specific ticket lookup strictly scoped to the authenticated owner (or admin)
    if (ticketNo) {
      const cleanTicket = ticketNo.trim().toUpperCase()
      const ticket = await TicketsRepository.getTicket(cleanTicket)
      if (ticket) {
        const access = await canAccessTicket(req, ticket)
        if (access.allowed || access.isAdmin) {
          return NextResponse.json({ tickets: [ticket] }, { status: 200 })
        }
      }
      // Scoped search only within this user's own tickets
      await reconcileUserPendingOrders(uid)
      const myTickets = await TicketsRepository.listUserTickets(uid)
      const matched = myTickets.filter((t) => {
        const noMatch = String(t.ticketNo || '').toUpperCase().includes(cleanTicket)
        const paxMatch = Array.isArray(t.passengers)
          ? t.passengers.some((p: any) => String(p.name || '').toUpperCase().includes(cleanTicket))
          : false
        return noMatch || paxMatch
      })
      return NextResponse.json({ tickets: matched }, { status: 200 })
    }

    // Group ID lookup strictly scoped to owning user (auto-reconciles paid pending orders)
    if (grp) {
      const order = await OrdersRepository.getOrder(grp)
      if (order && order.uid === uid && order.status === 'CREATED') {
        const reconciledTicket = await reconcilePaidOrder(order).catch(() => null)
        if (reconciledTicket) {
          return NextResponse.json({ tickets: [reconciledTicket] }, { status: 200 })
        }
      }
      if (order?.ticketNo) {
        const ticket = await TicketsRepository.getTicket(order.ticketNo)
        if (ticket) {
          const access = await canAccessTicket(req, ticket)
          if (access.allowed) {
            return NextResponse.json({ tickets: [ticket] }, { status: 200 })
          }
          return NextResponse.json({ tickets: [] }, { status: 200 })
        }
      }
      const ticketByGrp = await TicketsRepository.getTicketByGrp(grp)
      if (ticketByGrp) {
        const access = await canAccessTicket(req, ticketByGrp)
        if (access.allowed) {
          return NextResponse.json({ tickets: [ticketByGrp] }, { status: 200 })
        }
        return NextResponse.json({ tickets: [] }, { status: 200 })
      }
      return NextResponse.json({ tickets: [] }, { status: 200 })
    }

    // Default: reconcile any captured Razorpay orders first so tickets always appear in booking history
    try {
      await reconcileUserPendingOrders(uid)
      const tickets = await TicketsRepository.listUserTickets(uid)
      return NextResponse.json({ tickets }, { status: 200 })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
