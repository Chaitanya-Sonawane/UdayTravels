import { getAdminDb } from '@/lib/firebase/admin'
import { isVitestRuntime } from './env'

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

function shouldPersistToFirestore(): boolean {
  if (isVitestRuntime()) return false
  if (process.env.FIREBASE_OFFLINE === 'true' || process.env.USE_DEV_DB === 'true') return false
  return Boolean(process.env.FIREBASE_PROJECT_ID || process.env.FIREBASE_SERVICE_ACCOUNT_B64)
}

/**
 * Emits structured gateway audit logs and persists privileged/denied security events asynchronously.
 */
export async function recordSecurityAudit(event: SecurityAuditEvent): Promise<void> {
  const payload = {
    ...event,
    timestamp: new Date().toISOString(),
  }

  if (event.outcome !== 'ALLOWED') {
    console.warn('[API_GATEWAY_AUDIT]', JSON.stringify(payload))
  } else {
    console.info('[API_GATEWAY_AUDIT]', JSON.stringify(payload))
  }

  if (!shouldPersistToFirestore()) return

  try {
    const db = getAdminDb()
    await db.collection('audit_logs').doc(`${Date.now()}_${event.requestId.slice(0, 8)}`).set(payload)
  } catch {
    // Non-blocking: audit sink errors must not mask gateway responses
  }
}
