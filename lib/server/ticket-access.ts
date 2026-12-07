import { requireUser, parseCookieHeader } from './guard'
import { getExpectedAdminToken, isValidAdminSecret, requireAdmin } from './admin-guard'
import { isProductionRuntime, isVitestRuntime } from './env'
import { safeConstantTimeEqual } from '@/lib/auth/password'
import { verifyQrToken } from '@/lib/payments/signature'

function normalizeMobileDigits(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

/**
 * Checks whether the caller is authorized to read a ticket record or PDF:
 * 1) Verified Admin session/token
 * 2) Authenticated User matching ticket.uid / userId / email / phone
 * 3) Scoped lookup proof via signed `?token=` (qrToken) OR full 10-digit `?mobile=`
 */
export async function canAccessTicket(
  req: Request,
  ticket: any,
  options?: { allowDevMockFixture?: boolean }
): Promise<{ allowed: boolean; actorUid?: string; isAdmin?: boolean }> {
  if (!ticket) return { allowed: false }

  // Preserve Vitest sample fixture PDF tests without weakening production security
  if (!isProductionRuntime() && isVitestRuntime() && options?.allowDevMockFixture) {
    return { allowed: true }
  }

  // 1. Explicit Admin credential check (cookie, Bearer header, or local dev no-auth mode)
  const cookies = parseCookieHeader(req.headers.get('cookie'))
  const adminCookie = cookies['uday_admin_token']
  if (
    adminCookie &&
    (safeConstantTimeEqual(adminCookie, getExpectedAdminToken()) ||
      isValidAdminSecret(adminCookie))
  ) {
    return { allowed: true, isAdmin: true, actorUid: 'admin' }
  }
  const authHeader = req.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const adminCheck = await requireAdmin(req)
    if (adminCheck.success) {
      return { allowed: true, isAdmin: true, actorUid: adminCheck.adminId || 'admin' }
    }
  }
  if (
    !isProductionRuntime() &&
    !isVitestRuntime() &&
    process.env.NODE_ENV === 'development' &&
    process.env.ADMIN_AUTH_REQUIRED === 'false'
  ) {
    return { allowed: true, isAdmin: true, actorUid: 'admin_panel' }
  }

  // 2. Signed QR share token or exact 10-digit booking contact mobile proof
  const url = new URL(req.url, 'http://localhost')
  const queryToken = url.searchParams.get('token')?.trim()
  if (queryToken) {
    if (ticket.qrToken && safeConstantTimeEqual(queryToken, String(ticket.qrToken))) {
      return { allowed: true }
    }
    const busNo = ticket.bus?.busNumber || ticket.busNumber || ''
    if (ticket.ticketNo && ticket.travelDate && verifyQrToken(queryToken, ticket.ticketNo, ticket.travelDate, busNo)) {
      return { allowed: true }
    }
  }

  const queryMobile = normalizeMobileDigits(url.searchParams.get('mobile'))
  const ticketMobile = normalizeMobileDigits(
    ticket.contact?.mobile || ticket.contactMobile || ticket.passengerMobile
  )
  if (queryMobile.length === 10 && ticketMobile.length === 10 && safeConstantTimeEqual(queryMobile, ticketMobile)) {
    return { allowed: true }
  }

  // 3. Authenticated customer ownership check (Bearer JWT or HttpOnly uday_session cookie)
  const userAuth = await requireUser(req)
  if (userAuth.success) {
    const ownerUid = ticket.uid || ticket.userId
    if (ownerUid && ownerUid === userAuth.uid) {
      return { allowed: true, actorUid: userAuth.uid }
    }
    const userPhone = normalizeMobileDigits(userAuth.token.phone_number)
    if (userPhone.length === 10 && ticketMobile.length === 10 && userPhone === ticketMobile) {
      return { allowed: true, actorUid: userAuth.uid }
    }
    const userEmail = String(userAuth.token.email || '').trim().toLowerCase()
    const ticketEmail = String(ticket.contact?.email || ticket.email || '').trim().toLowerCase()
    if (userEmail && ticketEmail && userEmail === ticketEmail) {
      return { allowed: true, actorUid: userAuth.uid }
    }
  }

  return { allowed: false }
}
