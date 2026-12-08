export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { isProductionRuntime } from '@/lib/server/env'
import { cancelBooking } from '@/lib/payments/cancel'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import { buildCancellationNotification } from '@/lib/notifications/cancellation'
import { compute2575Refund } from '@/lib/time/cancellation-format'

export const POST = withApiGateway<unknown, unknown, { ticketNo: string }>(
  {
    name: 'tickets.cancel',
    auth: 'USER',
    rateLimit: { bucket: 'ticket_cancel', max: 15, windowMs: 10 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'TICKET_CANCELLED_BY_USER',
  },
  async ({ req, ctx }) => {
    const uid = ctx.uid!
    const { ticketNo } = ctx.params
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
      if (existingTicket.uid !== uid && uid !== 'admin' && uid !== 'driver') {
        return new AppError(ErrorCodes.FORBIDDEN, 'You do not have permission to cancel this ticket').toResponse()
      }
      const fallbackSplit = compute2575Refund(existingTicket.fare?.totalPaise || 0)
      const notif = buildCancellationNotification(existingTicket, {
        cancellationFeePaise: existingTicket.cancellationFeePaise ?? fallbackSplit.cancellationFeePaise,
        sourceRefundPaise: 0,
        walletRefundPaise: existingTicket.refundPaise ?? fallbackSplit.walletCreditPaise,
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
        cancellationFee: notif.cancellationFee,
        cancellationFeePaise: notif.cancellationFeePaise,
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

    // Never allow client-supplied ticket seeding in production (prevents forged refund claims)
    if (!isProductionRuntime() && body.ticket && body.ticket.ticketNo === ticketNo && !existingTicket) {
      try {
        await TicketsRepository.saveTicket({ ...body.ticket, uid })
      } catch {}
    }

    const isAnonymous = ctx.userToken?.firebase?.sign_in_provider === 'anonymous'

    try {
      const result = await cancelBooking({
        ticketNo,
        callerUid: uid,
        isAnonymous,
        reason: body.reason,
        selectedSeats: body.selectedSeats,
      })

      const notif = buildCancellationNotification(result.ticket, {
        cancellationFeePaise: result.refund?.feePaise,
        sourceRefundPaise: result.refund?.sourceRefundPaise,
        walletRefundPaise: result.refund?.walletRefundPaise,
      })

      return NextResponse.json({
        success: true,
        ticketNo: notif.ticketNo,
        dateWithDay: notif.dateWithDay,
        departureTime: notif.departureTime,
        busNumber: notif.busNumber,
        cancellationFee: notif.cancellationFee,
        cancellationFeePaise: notif.cancellationFeePaise,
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
)
