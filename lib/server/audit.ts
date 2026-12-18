import { getAdminDb } from '@/lib/firebase/admin'
import { isVitestRuntime } from './env'
import { recordSecurityAlert } from './security-alerts'

export interface SecurityAuditEvent {
  requestId: string
  route: string
  method: string
  action: string
  outcome: 'ALLOWED' | 'DENIED' | 'ERROR'
  status: number
  actorId?: string
  actorRole?: string
  ip?: string
  reason?: string
}

const USER_FAIL_COUNTER = new Map<string, { count: number; resetAt: number }>()

function shouldPersistToFirestore(): boolean {
  if (isVitestRuntime()) return false
  if (process.env.FIREBASE_OFFLINE === 'true' || process.env.USE_DEV_DB === 'true') return false
  return Boolean(process.env.FIREBASE_PROJECT_ID || process.env.FIREBASE_SERVICE_ACCOUNT_B64)
}

function escalateAuditToSecurityAlert(event: SecurityAuditEvent): void {
  if (event.outcome !== 'DENIED') return
  const ip = event.ip || '127.0.0.1'

  if (event.action === 'ADMIN_AUTH_FAILED' || event.action === 'ADMIN_LOGIN_ATTEMPT') {
    void recordSecurityAlert({
      severity: 'CRITICAL',
      category: 'ADMIN_BRUTE_FORCE',
      title: 'Unauthorized Admin Access Attempt Blocked',
      message: `Denied ${event.method} on admin endpoint (${event.route})`,
      route: event.route,
      method: event.method,
      ip,
      actorId: event.actorId,
      statusCode: event.status,
      blocked: true,
    })
    return
  }

  if (event.action === 'ADMIN_OR_DRIVER_AUTH_FAILED' || event.action === 'DRIVER_AUTH_FAILED') {
    void recordSecurityAlert({
      severity: 'HIGH',
      category: 'DRIVER_PROBE',
      title: 'Invalid Driver / Dispatch Token Blocked',
      message: `Unauthorized access attempt on ${event.route}`,
      route: event.route,
      method: event.method,
      ip,
      statusCode: event.status,
      blocked: true,
    })
    return
  }

  if (event.action === 'WEBHOOK_SIGNATURE_FAILED') {
    void recordSecurityAlert({
      severity: 'CRITICAL',
      category: 'WEBHOOK_FORGERY',
      title: 'Forged Payment Webhook Signature Blocked',
      message: `Invalid Razorpay webhook signature rejected on ${event.route}`,
      route: event.route,
      method: event.method,
      ip,
      statusCode: event.status,
      blocked: true,
      quarantineImmediately: true,
    })
    return
  }

  if (event.action === 'CSRF_ORIGIN_DENIED' || event.action === 'CSRF_SEC_FETCH_DENIED') {
    void recordSecurityAlert({
      severity: 'HIGH',
      category: 'CSRF_VIOLATION',
      title: 'Cross-Origin / CSRF Mutation Blocked',
      message: `Cross-site request rejected on ${event.route}${event.reason ? ` (${event.reason})` : ''}`,
      route: event.route,
      method: event.method,
      ip,
      statusCode: event.status,
      blocked: true,
    })
    return
  }

  if (event.action === 'RATE_LIMITED' || event.action === 'RATE_LIMITED_ACTOR') {
    void recordSecurityAlert({
      severity: 'HIGH',
      category: 'RATE_LIMIT_FLOOD',
      title: 'Automated Request Flood Throttled',
      message: `Rate limit exceeded on ${event.route}`,
      route: event.route,
      method: event.method,
      ip,
      actorId: event.actorId,
      statusCode: event.status,
      blocked: true,
    })
    return
  }

  if (event.action === 'DEV_ONLY_BLOCKED') {
    void recordSecurityAlert({
      severity: 'MEDIUM',
      category: 'DEV_ROUTE_PROBE',
      title: 'Production Dev/Test Endpoint Probe Blocked',
      message: `External request probed dev-only endpoint ${event.route}`,
      route: event.route,
      method: event.method,
      ip,
      statusCode: event.status,
      blocked: true,
    })
    return
  }

  if (event.action === 'USER_AUTH_FAILED') {
    const now = Date.now()
    const prev = USER_FAIL_COUNTER.get(ip)
    const count = !prev || prev.resetAt <= now ? 1 : prev.count + 1
    USER_FAIL_COUNTER.set(ip, { count, resetAt: now + 10 * 60_000 })
    if (count >= 5) {
      void recordSecurityAlert({
        severity: 'HIGH',
        category: 'AUTH_BRUTE_FORCE',
        title: 'Repeated Customer Auth Failures Detected',
        message: `IP failed authentication ${count} times against ${event.route}`,
        route: event.route,
        method: event.method,
        ip,
        statusCode: event.status,
        blocked: true,
      })
    }
  }
}

/**
 * Emits structured gateway audit logs and persists privileged/denied security events asynchronously.
 */
export async function recordSecurityAudit(event: SecurityAuditEvent): Promise<void> {
  escalateAuditToSecurityAlert(event)

  if (!shouldPersistToFirestore()) return

  const payload = {
    ...event,
    timestamp: new Date().toISOString(),
  }

  try {
    const db = getAdminDb()
    await db.collection('audit_logs').doc(`${Date.now()}_${event.requestId.slice(0, 8)}`).set(payload)
  } catch {
    // Non-blocking: audit sink errors must not mask gateway responses
  }
}
