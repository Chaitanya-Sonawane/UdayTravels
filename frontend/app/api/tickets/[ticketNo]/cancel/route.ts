export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/guard'
import { cancelBooking } from '@/lib/payments/cancel'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { AppError } from '@/lib/errors/app-error'
import { buildCancellationNotification } from '@/lib/notifications/cancellation'

export async function POST(
  req: Request,
  props: { params: Promise<{ ticketNo: string }> }
) {
  const auth = await requireUser(req)
  if (!auth.success) {
    return auth.response
  }

  const { ticketNo } = await props.params
  if (!ticketNo) {
    return NextResponse.json(
      { error: { code: 'INVALID_INPUT', message: 'ticketNo is required' } },
      { status: 400 }
    )
  }

  let body: { reason?: string; selectedSeats?: string[]; ticket?: any; idempotencyKey?: string } = {}
  try {
    body = await req.json()
  } catch {
    // Body is optional
  }

  const idempotencyKey =
    req.headers.get('idempotency-key') ||
    req.headers.get('x-idempotency-key') ||
    body.idempotencyKey

  // Check if ticket is already cancelled (idempotent recovery after disconnect/retry)
  const existingTicket = await TicketsRepository.getTicket(ticketNo).catch(() => null)
  if (existingTicket && existingTicket.status === 'CANCELLED') {
    const notif = buildCancellationNotification(existingTicket, {
      sourceRefundPaise: 0,
      walletRefundPaise: existingTicket.fare?.totalPaise || 0,
    })
    return NextResponse.json({
      success: true,
      idempotent: true,
      alreadyCancelled: true,
      idempotencyKey: idempotencyKey || null,
      ticketNo: notif.ticketNo,
      dateWithDay: notif.dateWithDay,
      departureTime: notif.departureTime,
      busNumber: notif.busNumber,
      refundAmount: notif.refundAmount,
      refundAmountPaise: notif.refundAmountPaise,
      walletCredit: notif.walletCredit,
      walletCreditPaise: notif.walletCreditPaise,
      notification: {
        smsText: notif.smsText,
        emailSubject: notif.emailSubject,
        emailBody: notif.emailBody,
      },
      ticket: existingTicket,
    })
  }

  // If client provided verified ticket data and server lacks the document (e.g. across lambdas), seed it
  if (body.ticket && body.ticket.ticketNo === ticketNo) {
    try {
      if (!existingTicket) {
        await TicketsRepository.saveTicket(body.ticket)
      }
    } catch {}
  }

  const isAnonymous = auth.token.firebase?.sign_in_provider === 'anonymous'

  try {
    const result = await cancelBooking({
      ticketNo,
      callerUid: auth.uid,
      isAnonymous,
      reason: body.reason,
      selectedSeats: body.selectedSeats,
    })

    const notif = buildCancellationNotification(result.ticket, {
      sourceRefundPaise: result.refund?.sourceRefundPaise,
      walletRefundPaise: result.refund?.walletRefundPaise,
    })

    return NextResponse.json({
      success: true,
      ticketNo: notif.ticketNo,
      dateWithDay: notif.dateWithDay,
      departureTime: notif.departureTime,
      busNumber: notif.busNumber,
      refundAmount: notif.refundAmount,
      refundAmountPaise: notif.refundAmountPaise,
      walletCredit: notif.walletCredit,
      walletCreditPaise: notif.walletCreditPaise,
      notification: {
        smsText: notif.smsText,
        emailSubject: notif.emailSubject,
        emailBody: notif.emailBody,
      },
      ticket: result.ticket,
      refund: result.refund,
      refundDoc: result.refundDoc,
    })
  } catch (err: unknown) {
    return AppError.fromUnknown(err).toResponse()
  }
}
