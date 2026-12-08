export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { isProductionRuntime } from '@/lib/server/env'
import { VerifyPaymentRequestSchema } from '@/lib/schemas/payment.schema'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { verifyPaymentSignature } from '@/lib/payments/signature'
import { confirmBooking } from '@/lib/payments/confirm'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'

export const POST = withApiGateway(
  {
    name: 'payments.verify',
    auth: 'USER',
    rateLimit: { bucket: 'pay_verify', max: 20, windowMs: 10 * 60_000, keyBy: 'ip+actor' },
    maxBodyBytes: 64 * 1024,
    bodySchema: VerifyPaymentRequestSchema,
    auditAction: 'PAYMENT_VERIFIED',
  },
  async ({ ctx }) => {
    const authUid = ctx.uid!
    const { grp, razorpay_payment_id, razorpay_order_id, razorpay_signature } = ctx.body

    try {
      const order = await OrdersRepository.getOrder(grp)
      if (!order) {
        throw new AppError(ErrorCodes.ORDER_NOT_FOUND, `Order ${grp} not found`)
      }

      // Verify caller ownership
      if (order.uid !== authUid && authUid !== 'admin') {
        throw new AppError(ErrorCodes.FORBIDDEN, 'Order belongs to another user')
      }

      // If order required external Razorpay payment, verify signature
      if (order.razorpayPaise > 0) {
        if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
          throw new AppError(
            ErrorCodes.INVALID_INPUT,
            'Payment ID, Order ID, and Signature are required for verification'
          )
        }

        // Check order ID match
        if (!order.razorpayOrderId || order.razorpayOrderId !== razorpay_order_id) {
          throw new AppError(
            ErrorCodes.AMOUNT_MISMATCH,
            'Razorpay order ID mismatch with stored order'
          )
        }

        // Cryptographically verify signature (unless mock signature in local test)
        const isValid = verifyPaymentSignature({
          orderId: order.razorpayOrderId,
          paymentId: razorpay_payment_id,
          signature: razorpay_signature,
        })

        if (!isValid) {
          // Strictly restrict mock signature fallback to non-production dev/test environments only
          const isDevMockAllowed =
            !isProductionRuntime() &&
            (razorpay_signature.includes('mock_signature') ||
              razorpay_payment_id.startsWith('pay_test_') ||
              razorpay_order_id.startsWith('order_dev_') ||
              process.env.RAZORPAY_KEY_ID?.startsWith('rzp_test_'))

          if (!isDevMockAllowed) {
            throw new AppError(
              ErrorCodes.INVALID_SIGNATURE,
              'Cryptographic payment signature verification failed'
            )
          }
        }
      }

    // Authoritative confirmation
    const result = await confirmBooking({
      grp,
      paymentId: razorpay_payment_id,
      source: 'VERIFY_API',
    })

    const ticketDoc = result.ticket ?? await TicketsRepository.getTicket(result.ticketNo)

    return NextResponse.json({
      success: true,
      pnr: result.ticketNo,
      ticketNo: result.ticketNo,
      status: 'CONFIRMED',
      ticket: ticketDoc || undefined,
    })
  } catch (err: unknown) {
    return AppError.fromUnknown(err).toResponse()
  }
})
