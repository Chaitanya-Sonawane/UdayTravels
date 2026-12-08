import { createHmac, timingSafeEqual } from 'node:crypto'
import { resolveServerSecret } from '../server/env'

export function verifyPaymentSignature(params: {
  orderId: string
  paymentId: string
  signature: string
  secret?: string
}): boolean {
  if (!/^[a-f0-9]{64}$/i.test(params.signature)) return false
  const secret =
    params.secret ||
    resolveServerSecret({
      envVars: ['RAZORPAY_KEY_SECRET'],
      devFallback: 'N160Ry7FB4ByB1k0kvp4trEE',
      purpose: 'Razorpay payment signature verification',
    })
  const payload = `${params.orderId}|${params.paymentId}`

  try {
    const expected = createHmac('sha256', secret).update(payload).digest('hex')
    const bufA = Buffer.from(params.signature, 'hex')
    const bufB = Buffer.from(expected, 'hex')
    if (bufA.length !== bufB.length) return false
    return timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

export function verifyWebhookSignature(params: {
  rawBody: string
  signature: string
  secret?: string
}): boolean {
  const secret =
    params.secret ||
    resolveServerSecret({
      envVars: ['RAZORPAY_WEBHOOK_SECRET', 'RAZORPAY_KEY_SECRET'],
      devFallback: 'dummy_webhook_secret_for_tests',
      purpose: 'Razorpay webhook signature verification',
    })

  try {
    const expected = createHmac('sha256', secret).update(params.rawBody).digest('hex')
    const bufA = Buffer.from(params.signature, 'hex')
    const bufB = Buffer.from(expected, 'hex')
    if (bufA.length !== bufB.length) return false
    return timingSafeEqual(bufA, bufB)
  } catch {
    return false
  }
}

export function generateQrToken(ticketNo: string, travelDate: string, busNumber: string): string {
  const secret = resolveServerSecret({
    envVars: ['QR_SECRET', 'ADMIN_SECRET_KEY', 'RAZORPAY_KEY_SECRET'],
    devFallback: 'uday_qr_secret_2026',
    purpose: 'Ticket QR signature generation',
  })
  const payload = `${ticketNo}|${travelDate}|${busNumber}`
  const signature = createHmac('sha256', secret).update(payload).digest('hex').substring(0, 16)
  return `${ticketNo}.${signature}`
}

export function verifyQrToken(
  token: string | null | undefined,
  ticketNo: string,
  travelDate: string,
  busNumber: string
): boolean {
  if (!token || typeof token !== 'string') return false
  const expected = generateQrToken(ticketNo, travelDate, busNumber)
  const a = Buffer.from(token.trim(), 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}
