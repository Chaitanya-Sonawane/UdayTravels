export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository } from '@/lib/hire/hire.repo'
import { checkFleetAvailability } from '@/lib/hire/availability'
import { calculateRefundSuggestion } from '@/lib/hire/estimate'
import { todayIST } from '@/lib/time/ist'
import { PAYMENT_MODES, type HirePaymentMode } from '@/lib/hire/schema'
import { handleHireApiError } from '@/lib/hire/api-error'

export const GET = withApiGateway<unknown, unknown, { id: string }>(
  {
    name: 'admin.hire.requests.detail',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_detail', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ ctx }) => {
    try {
      const { id } = ctx.params
    const requestDoc = await HireRepository.getRequestById(id)
    if (!requestDoc) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Hire request not found' } },
        { status: 404 }
      )
    }

    const endDate = requestDoc.trip.returnDate || requestDoc.trip.startDate
    const [availability, rates] = await Promise.all([
      checkFleetAvailability(requestDoc.trip.startDate, endDate, {
        ignoreHireRequestId: requestDoc.id,
        requiredBusType: requestDoc.busType,
      }),
      HireRepository.getRates(),
    ])

    const paidAdvance = requestDoc.advanceReceivedAt ? Number(requestDoc.advanceAmount || 0) : 0
    const suggestedRefund = calculateRefundSuggestion({
      startDate: requestDoc.trip.startDate,
      cancelDate: todayIST(),
      paidAmount: paidAdvance,
      rates,
    })

    return NextResponse.json({
      request: requestDoc,
      availability,
      suggestedRefund,
    })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireRequestDetailGET')
  }
})

export const PATCH = withApiGateway<unknown, unknown, { id: string }>(
  {
    name: 'admin.hire.requests.patch',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_detail_mut', max: 40, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_REQUEST_UPDATED',
  },
  async ({ req, ctx }) => {
    try {
      const { id } = ctx.params
      const body = await req.json()
      const action = String(body?.action || '')
      const adminBy = ctx.adminId || 'admin'
    const expectedUpdatedAt = body?.expectedUpdatedAt ? String(body.expectedUpdatedAt) : undefined
    const internalNote = body?.internalNote !== undefined ? String(body.internalNote) : undefined

    let updated
    switch (action) {
      case 'quote': {
        updated = await HireRepository.quoteRequest(id, {
          finalPrice: Number(body.finalPrice),
          advanceAmount: Number(body.advanceAmount),
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      case 'reject': {
        updated = await HireRepository.rejectRequest(id, {
          reason: String(body.reason || ''),
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      case 'confirmAdvance': {
        const mode = String(body.paymentMode || 'UPI') as HirePaymentMode
        if (!PAYMENT_MODES.includes(mode)) {
          return NextResponse.json(
            { error: { code: 'INVALID_PAYMENT_MODE', message: 'Use cash, UPI, or bank' } },
            { status: 400 }
          )
        }
        updated = await HireRepository.markAdvanceReceived(id, {
          advanceAmount: body.advanceAmount !== undefined ? Number(body.advanceAmount) : undefined,
          paymentMode: mode,
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      case 'assignBus': {
        updated = await HireRepository.assignBusAndDriver(id, {
          busId: String(body.busId || ''),
          driver: {
            name: String(body.driverName || ''),
            mobile: String(body.driverMobile || ''),
          },
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      case 'complete': {
        updated = await HireRepository.completeRequest(id, {
          actualKm: body.actualKm !== undefined && body.actualKm !== '' ? Number(body.actualKm) : null,
          collectedAmount:
            body.collectedAmount !== undefined && body.collectedAmount !== ''
              ? Number(body.collectedAmount)
              : null,
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      case 'cancel': {
        updated = await HireRepository.cancelRequest(id, {
          reason: String(body.reason || ''),
          refundAmount:
            body.refundAmount !== undefined && body.refundAmount !== ''
              ? Number(body.refundAmount)
              : undefined,
          creditWallet: body.creditWallet !== false,
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      case 'reschedule': {
        updated = await HireRepository.rescheduleRequest(id, {
          startDate: String(body.startDate || ''),
          startTime: String(body.startTime || ''),
          returnDate: body.returnDate ? String(body.returnDate) : null,
          internalNote,
          adminBy,
          expectedUpdatedAt,
        })
        break
      }
      default:
        return NextResponse.json(
          { error: { code: 'INVALID_ACTION', message: `Unsupported action: ${action}` } },
          { status: 400 }
        )
    }

    return NextResponse.json({ request: updated })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireRequestPATCH')
  }
})
