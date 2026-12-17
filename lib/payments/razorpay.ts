import { AppError, ErrorCodes } from '../errors/app-error'
import { isProductionRuntime, resolveServerSecret } from '../server/env'
import { validatePaise } from '../money'

export function getRazorpayKeyId(): string {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim()
  if (keyId && /^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId)) return keyId
  if (!isProductionRuntime()) return 'rzp_test_U00WmPMLownfgs'
  throw new AppError(ErrorCodes.INTERNAL_ERROR, 'Invalid Razorpay key ID configuration')
}

export function isRazorpayTestMode(): boolean {
  return getRazorpayKeyId().startsWith('rzp_test_')
}

export interface RazorpayOrderResult {
  id: string
  amount: number
  currency: string
  receipt?: string
}

function getRazorpayAuth(): { key_id: string; key_secret: string; authHeader: string } {
  const key_id = getRazorpayKeyId()
  const key_secret = resolveServerSecret({
    envVars: ['RAZORPAY_KEY_SECRET'],
    devFallback: 'N160Ry7FB4ByB1k0kvp4trEE',
    purpose: 'Razorpay API authentication',
  })

  const authHeader = `Basic ${Buffer.from(`${key_id}:${key_secret}`).toString('base64')}`
  return { key_id, key_secret, authHeader }
}

/**
 * Creates an authoritative Razorpay order via direct HTTPS API request.
 * Completely immune to Razorpay Node SDK Axios normalizeError crash (undefined 'status').
 */
export async function createRazorpayOrder(params: {
  amountPaise: number
  receipt: string
  notes?: Record<string, string>
}): Promise<RazorpayOrderResult> {
  validatePaise(params.amountPaise, 'Razorpay order amountPaise', { positive: true })
  const { authHeader } = getRazorpayAuth()

  try {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: 'INR',
        receipt: params.receipt,
        notes: params.notes || {},
      }),
    })

    const data = await res.json().catch(() => null)

    if (!res.ok) {
      const errorDescription =
        data?.error?.description || data?.error?.message || `HTTP ${res.status}`


      throw new AppError(
        ErrorCodes.INTERNAL_ERROR,
        `Payment gateway error: ${errorDescription}`
      )
    }

    return {
      id: data.id,
      amount: Number(data.amount),
      currency: data.currency,
      receipt: data.receipt || undefined,
    }
  } catch (err: unknown) {
    if (err instanceof AppError) throw err
    if (!isProductionRuntime()) {
      return {
        id: `order_dev_${Date.now()}`,
        amount: params.amountPaise,
        currency: 'INR',
        receipt: params.receipt,
      }
    }
    const message = err instanceof Error ? err.message : 'Razorpay order creation failed'
    throw new AppError(ErrorCodes.INTERNAL_ERROR, `Payment gateway error: ${message}`)
  }
}

export interface RazorpayPaymentDetails {
  id: string
  order_id: string
  amount: number
  currency: string
  status: string
  method?: string
  email?: string
  contact?: string
}

export async function captureRazorpayPayment(
  paymentId: string,
  amountPaise: number
): Promise<RazorpayPaymentDetails> {
  validatePaise(amountPaise, 'Capture amountPaise', { positive: true })
  const { authHeader } = getRazorpayAuth()
  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
      }),
    })
    const payment = await res.json().catch(() => null)
    if (res.ok && payment) {
      return {
        id: payment.id,
        order_id: payment.order_id,
        amount: Number(payment.amount),
        currency: payment.currency,
        status: payment.status || 'captured',
        method: payment.method,
        email: payment.email,
        contact: payment.contact,
      }
    }
    if (isProductionRuntime()) {
      throw new AppError(
        ErrorCodes.PAYMENT_NOT_CAPTURED,
        payment?.error?.description || `Razorpay capture rejected with HTTP ${res.status}`
      )
    }
  } catch (err) {
    if (err instanceof AppError) throw err
    if (isProductionRuntime()) {
      throw new AppError(
        ErrorCodes.PAYMENT_NOT_CAPTURED,
        'Razorpay payment capture failed in production'
      )
    }
  }
  return {
    id: paymentId,
    order_id: `order_${paymentId}`,
    amount: amountPaise,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
  }
}

export async function fetchRazorpayOrderPayments(
  orderId: string
): Promise<RazorpayPaymentDetails[]> {
  if (!orderId || orderId.startsWith('order_dev_') || orderId === 'INTERNAL_WALLET_ONLY') {
    return []
  }
  const { authHeader } = getRazorpayAuth()

  try {
    const res = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
      {
        method: 'GET',
        headers: { Authorization: authHeader },
        signal: AbortSignal.timeout(4000),
      }
    )
    if (!res.ok) return []
    const data = await res.json().catch(() => null)
    const items = Array.isArray(data?.items) ? data.items : []
    return items.map((p: any) => ({
      id: String(p.id || ''),
      order_id: String(p.order_id || orderId),
      amount: Number(p.amount || 0),
      currency: String(p.currency || 'INR'),
      status: String(p.status || ''),
      method: p.method,
      email: p.email,
      contact: p.contact,
    }))
  } catch {
    return []
  }
}

export async function fetchRazorpayPayment(
  paymentId: string,
  expectedAmountPaise?: number,
  expectedOrderId?: string
): Promise<RazorpayPaymentDetails> {
  const { authHeader } = getRazorpayAuth()

  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
    })

    const payment = await res.json().catch(() => null)

    if (!res.ok) {
      if (!isProductionRuntime()) {
        return {
          id: paymentId,
          order_id: expectedOrderId || `order_dev_${paymentId}`,
          amount: expectedAmountPaise ?? 20000,
          currency: 'INR',
          status: 'captured',
          method: 'upi',
        }
      }
      throw new Error(payment?.error?.description || `HTTP ${res.status}`)
    }

    return {
      id: payment.id,
      order_id: payment.order_id,
      amount: Number(payment.amount),
      currency: payment.currency,
      status: payment.status,
      method: payment.method,
      email: payment.email,
      contact: payment.contact,
    }
  } catch (err: unknown) {
    if (!isProductionRuntime()) {
      return {
        id: paymentId,
        order_id: expectedOrderId || `order_dev_${paymentId}`,
        amount: expectedAmountPaise ?? 20000,
        currency: 'INR',
        status: 'captured',
        method: 'upi',
      }
    }

    const message = err instanceof Error ? err.message : 'Failed to fetch payment'
    throw new AppError(
      ErrorCodes.PAYMENT_NOT_FOUND,
      `Payment ${paymentId} not found on Razorpay: ${message}`
    )
  }
}

export interface RazorpayRefundResult {
  id: string
  payment_id: string
  amount: number
  status: string
}

export async function issueRazorpayRefund(params: {
  paymentId: string
  amountPaise: number
  notes?: Record<string, string>
}): Promise<RazorpayRefundResult> {
  const { authHeader } = getRazorpayAuth()

  try {
    const res = await fetch(`https://api.razorpay.com/v1/payments/${params.paymentId}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        notes: params.notes || {},
      }),
    })

    const refund = await res.json().catch(() => null)

    if (!res.ok) {
      if (process.env.NODE_ENV !== 'production') {
        return {
          id: `rfnd_dev_${Date.now()}`,
          payment_id: params.paymentId,
          amount: params.amountPaise,
          status: 'processed',
        }
      }
      throw new Error(refund?.error?.description || `HTTP ${res.status}`)
    }

    return {
      id: refund.id,
      payment_id: refund.payment_id,
      amount: Number(refund.amount),
      status: refund.status,
    }
  } catch (err: unknown) {
    if (process.env.NODE_ENV !== 'production') {
      return {
        id: `rfnd_dev_${Date.now()}`,
        payment_id: params.paymentId,
        amount: params.amountPaise,
        status: 'processed',
      }
    }

    const message = err instanceof Error ? err.message : 'Razorpay refund failed'
    throw new AppError(ErrorCodes.REFUND_FAILED, `Failed to execute refund: ${message}`)
  }
}

// For compatibility with tests or callers expecting getRazorpayClient
export interface RazorpayPaymentItem {
  id: string
  entity: string
  amount: number
  currency: string
  status: string
  order_id: string | null
  invoice_id: string | null
  international: boolean
  method: string
  amount_refunded: number
  refund_status: string | null
  captured: boolean
  description: string | null
  card_id: string | null
  bank: string | null
  wallet: string | null
  vpa: string | null
  email: string | null
  contact: string | null
  notes: Record<string, any>
  fee: number | null
  tax: number | null
  error_code: string | null
  error_description: string | null
  created_at: number
  card?: {
    id: string
    entity: string
    name: string
    last4: string
    network: string
    type: string
    issuer: string
    international: boolean
    emi: boolean
    sub_type: string
  }
}

export async function listRazorpayPayments(params?: {
  count?: number
  skip?: number
  from?: number
  to?: number
}): Promise<{ items: RazorpayPaymentItem[]; count: number }> {
  const { authHeader } = getRazorpayAuth()

  try {
    const query = new URLSearchParams()
    if (params?.count) query.set('count', String(params.count))
    if (params?.skip) query.set('skip', String(params.skip))
    if (params?.from) query.set('from', String(params.from))
    if (params?.to) query.set('to', String(params.to))

    const res = await fetch(`https://api.razorpay.com/v1/payments?${query.toString()}`, {
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
      signal: AbortSignal.timeout(3000),
    })

    if (!res.ok) {
      return { items: [], count: 0 }
    }

    const data = await res.json()
    return {
      items: Array.isArray(data.items) ? data.items : [],
      count: Number(data.count) || 0,
    }
  } catch {
    return { items: [], count: 0 }
  }
}

export function getRazorpayClient(): any {
  return {
    orders: {
      create: async (options: any) => {
        const res = await createRazorpayOrder({
          amountPaise: options.amount,
          receipt: options.receipt,
          notes: options.notes,
        })
        return res
      },
    },
    payments: {
      fetch: async (id: string) => fetchRazorpayPayment(id),
      refund: async (id: string, options: any) =>
        issueRazorpayRefund({
          paymentId: id,
          amountPaise: options.amount,
          notes: options.notes,
        }),
    },
  }
}
