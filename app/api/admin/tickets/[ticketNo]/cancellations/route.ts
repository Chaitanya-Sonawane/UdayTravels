export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/guard'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { RefundsRepository } from '@/lib/data/refunds.repo'

export async function GET(
  req: Request,
  props: { params: Promise<{ ticketNo: string }> }
) {
  // 1. Enforce verified Firebase ID token with admin claim
  const auth = await requireAdmin(req)
  if (!auth.success) {
    return auth.response
  }

  const { ticketNo } = await props.params
  if (!ticketNo) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'ticketNo parameter is required' } },
      { status: 400 }
    )
  }

  try {
    const ticket = await TicketsRepository.getTicket(ticketNo)
    if (!ticket) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: `Ticket ${ticketNo} not found` } },
        { status: 404 }
      )
    }

    const refundDoc = await RefundsRepository.getRefund(ticketNo).catch(() => null)

    return NextResponse.json({
      success: true,
      ticketNo,
      ticket,
      status: ticket.status,
      cancellation: {
        isCancelled: ticket.status === 'CANCELLED',
        cancelledAt: ticket.cancelledAt || null,
        cancellationReason: ticket.cancellationReason || null,
        refundPaise: refundDoc?.netRefundPaise ?? (ticket.fare?.totalPaise || 0),
        refundDestination: 'User Wallet Balance',
        walletRefundPaise: refundDoc?.walletRefundPaise ?? (ticket.fare?.totalPaise || 0),
        sourceRefundPaise: refundDoc?.sourceRefundPaise ?? 0,
        refundDoc,
      },
    })
  } catch (err: any) {
    console.error(`[Admin Ticket Cancellation Audit] Error for ${ticketNo}:`, err)
    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: err.message || 'Failed to fetch ticket cancellation audit' } },
      { status: 500 }
    )
  }
}
