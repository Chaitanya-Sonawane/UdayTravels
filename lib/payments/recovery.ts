import { getApiAuthHeaders } from '@/lib/firebase/client'

const PENDING_ORDER_KEY = 'uday_pending_payment_order'
const PENDING_VERIFY_KEY = 'uday_pending_payment_verify'
const MAX_PENDING_AGE_MS = 4 * 60 * 60 * 1000 // 4 hours

export interface PendingPaymentOrder {
  grp: string
  orderId?: string
  uid?: string
  ts: number
}

export interface PendingPaymentVerify {
  grp: string
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
  ts: number
}

export function savePendingPaymentOrder(data: Omit<PendingPaymentOrder, 'ts'>): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(PENDING_ORDER_KEY, JSON.stringify({ ...data, ts: Date.now() }))
  } catch {}
}

export function savePendingPaymentVerify(data: Omit<PendingPaymentVerify, 'ts'>): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(PENDING_VERIFY_KEY, JSON.stringify({ ...data, ts: Date.now() }))
  } catch {}
}

export function clearPendingPaymentState(grp?: string): void {
  if (typeof window === 'undefined') return
  try {
    const rawVerify = localStorage.getItem(PENDING_VERIFY_KEY)
    if (!grp || !rawVerify || JSON.parse(rawVerify)?.grp === grp) {
      localStorage.removeItem(PENDING_VERIFY_KEY)
    }
  } catch {}
  try {
    const rawOrder = localStorage.getItem(PENDING_ORDER_KEY)
    if (!grp || !rawOrder || JSON.parse(rawOrder)?.grp === grp) {
      localStorage.removeItem(PENDING_ORDER_KEY)
    }
  } catch {}
}

export function persistTicketLocally(ticket: any): void {
  if (typeof window === 'undefined' || !ticket?.ticketNo) return
  try {
    localStorage.setItem(`uday_ticket_${ticket.ticketNo}`, JSON.stringify(ticket))
    const existingMyTickets = JSON.parse(localStorage.getItem('uday_my_tickets') || '[]')
    const filtered = Array.isArray(existingMyTickets)
      ? existingMyTickets.filter((t: any) => t?.ticketNo !== ticket.ticketNo)
      : []
    localStorage.setItem('uday_my_tickets', JSON.stringify([ticket, ...filtered]))
  } catch {}
}

let inFlightRecovery: Promise<{ ticketNo?: string; ticket?: any } | null> | null = null

/**
 * Replays any interrupted Razorpay signature verification or reconciles a recently paid
 * order so tickets generated when the user pressed Back / navigated away are saved into history.
 */
export async function recoverPendingPaymentsClient(): Promise<{
  ticketNo?: string
  ticket?: any
} | null> {
  if (typeof window === 'undefined') return null
  if (inFlightRecovery) return inFlightRecovery

  inFlightRecovery = (async () => {
    try {
      const now = Date.now()

      // 1. Replay pending client-side Razorpay verification if present
      const verifyRaw = localStorage.getItem(PENDING_VERIFY_KEY)
      if (verifyRaw) {
        let pendingVerify: PendingPaymentVerify | null = null
        try {
          pendingVerify = JSON.parse(verifyRaw)
        } catch {
          localStorage.removeItem(PENDING_VERIFY_KEY)
        }

        if (pendingVerify) {
          if (now - (pendingVerify.ts || 0) > MAX_PENDING_AGE_MS) {
            localStorage.removeItem(PENDING_VERIFY_KEY)
          } else {
            const headers = await getApiAuthHeaders()
            const res = await fetch('/api/payments/verify', {
              method: 'POST',
              headers,
              keepalive: true,
              body: JSON.stringify({
                grp: pendingVerify.grp,
                razorpay_payment_id: pendingVerify.razorpay_payment_id,
                razorpay_order_id: pendingVerify.razorpay_order_id,
                razorpay_signature: pendingVerify.razorpay_signature,
              }),
            })
            if (res.ok) {
              const data = await res.json().catch(() => null)
              if (data?.ticketNo) {
                if (data.ticket) persistTicketLocally(data.ticket)
                clearPendingPaymentState(pendingVerify.grp)
                return { ticketNo: data.ticketNo, ticket: data.ticket }
              }
            }
          }
        }
      }

      // 2. Reconcile any pending Razorpay order via /api/bookings?grp=...
      const orderRaw = localStorage.getItem(PENDING_ORDER_KEY)
      if (orderRaw) {
        let pendingOrder: PendingPaymentOrder | null = null
        try {
          pendingOrder = JSON.parse(orderRaw)
        } catch {
          localStorage.removeItem(PENDING_ORDER_KEY)
        }

        if (pendingOrder) {
          if (now - (pendingOrder.ts || 0) > MAX_PENDING_AGE_MS) {
            localStorage.removeItem(PENDING_ORDER_KEY)
          } else if (pendingOrder.grp) {
            const headers = await getApiAuthHeaders()
            const res = await fetch(`/api/bookings?grp=${encodeURIComponent(pendingOrder.grp)}`, {
              headers,
            })
            if (res.ok) {
              const data = await res.json().catch(() => null)
              const matched = Array.isArray(data?.tickets)
                ? data.tickets.find((t: any) => t?.grp === pendingOrder?.grp && t?.ticketNo)
                : null
              if (matched) {
                persistTicketLocally(matched)
                clearPendingPaymentState(pendingOrder.grp)
                return { ticketNo: matched.ticketNo, ticket: matched }
              }
            }
          }
        }
      }

      return null
    } catch {
      return null
    } finally {
      inFlightRecovery = null
    }
  })()

  return inFlightRecovery
}
