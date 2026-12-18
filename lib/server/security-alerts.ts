import crypto from 'node:crypto'
import { getAdminDb } from '@/lib/firebase/admin'
import { isVitestRuntime, resolveServerSecret } from './env'
import { safeConstantTimeEqual } from '@/lib/auth/password'
import {
  quarantineIp,
  unblockIp,
  recordBarrierStrike,
  listEdgeQuarantinedIps,
  type SecurityThreatCategory,
  type SecurityThreatSeverity,
} from '@/lib/security/barrier'

export type SecurityAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'

export interface SecurityAlertDoc {
  id: string
  severity: SecurityThreatSeverity
  category: SecurityThreatCategory | string
  title: string
  message: string
  route: string
  method: string
  ip: string
  userAgent?: string
  actorId?: string
  statusCode: number
  alertStatus: SecurityAlertStatus
  hitCount: number
  blocked: boolean
  firstSeenAt: string
  lastSeenAt: string
  acknowledgedAt?: string
  resolvedAt?: string
  resolvedBy?: string
}

export interface BlockedIpDoc {
  ip: string
  reason: string
  category: string
  blockedAt: string
  expiresAt: string
  strikeCount: number
  blockedBy: string
  active: boolean
}

const ALERT_MEMORY_KEY = '__uday_security_alerts_mem__'
const BLOCKED_MEMORY_KEY = '__uday_blocked_ips_mem__'
const DEDUP_WINDOW_MS = 15 * 60_000

const globalSecurityMem = globalThis as unknown as {
  [ALERT_MEMORY_KEY]?: Map<string, SecurityAlertDoc>
  [BLOCKED_MEMORY_KEY]?: Map<string, BlockedIpDoc>
}

function getAlertMemory(): Map<string, SecurityAlertDoc> {
  if (!globalSecurityMem[ALERT_MEMORY_KEY]) {
    globalSecurityMem[ALERT_MEMORY_KEY] = new Map()
  }
  return globalSecurityMem[ALERT_MEMORY_KEY]!
}

function getBlockedMemory(): Map<string, BlockedIpDoc> {
  if (!globalSecurityMem[BLOCKED_MEMORY_KEY]) {
    globalSecurityMem[BLOCKED_MEMORY_KEY] = new Map()
  }
  return globalSecurityMem[BLOCKED_MEMORY_KEY]!
}

function shouldPersistSecurityToFirestore(): boolean {
  if (isVitestRuntime()) return false
  if (process.env.FIREBASE_OFFLINE === 'true' || process.env.USE_DEV_DB === 'true') return false
  return Boolean(process.env.FIREBASE_PROJECT_ID || process.env.FIREBASE_SERVICE_ACCOUNT_B64)
}

function getBarrierInternalSecret(): string {
  return resolveServerSecret({
    envVars: ['SESSION_SECRET', 'ADMIN_SECRET_KEY', 'RAZORPAY_KEY_SECRET'],
    devFallback: 'uday-barrier-internal-hmac-2026',
    purpose: 'Internal security barrier alert verification',
  })
}

export function signBarrierReportToken(rawBody: string): string {
  return crypto.createHmac('sha256', getBarrierInternalSecret()).update(rawBody).digest('hex')
}

export function verifyBarrierReportToken(token: string, rawBody: string): boolean {
  if (!token) return false
  const expected = signBarrierReportToken(rawBody)
  return safeConstantTimeEqual(token.trim(), expected)
}

export async function recordSecurityAlert(input: {
  severity: SecurityThreatSeverity
  category: SecurityThreatCategory | string
  title: string
  message: string
  route: string
  method: string
  ip: string
  userAgent?: string
  actorId?: string
  statusCode: number
  blocked?: boolean
  quarantineImmediately?: boolean
  strikeWeight?: number
}): Promise<SecurityAlertDoc> {
  const now = new Date()
  const nowIso = now.toISOString()
  const nowMs = now.getTime()
  const mem = getAlertMemory()

  // Record barrier strike and escalate to IP quarantine when threshold crossed
  const strikeRes = recordBarrierStrike(input.ip, {
    category: (input.category as SecurityThreatCategory) || 'SCANNER_PROBE',
    reason: input.message,
    weight: input.strikeWeight ?? (input.severity === 'CRITICAL' ? 2 : 1),
    quarantineImmediately: input.quarantineImmediately,
  })

  if (strikeRes.quarantinedNow && strikeRes.entry) {
    const blockedDoc: BlockedIpDoc = {
      ip: input.ip,
      reason: strikeRes.entry.reason,
      category: strikeRes.entry.category,
      blockedAt: new Date(strikeRes.entry.blockedAt).toISOString(),
      expiresAt: new Date(strikeRes.entry.expiresAt).toISOString(),
      strikeCount: strikeRes.entry.strikeCount,
      blockedBy: 'BARRIER_AUTO',
      active: true,
    }
    getBlockedMemory().set(input.ip, blockedDoc)
    if (shouldPersistSecurityToFirestore()) {
      try {
        const db = getAdminDb()
        await db.collection('blocked_ips').doc(encodeURIComponent(input.ip)).set(blockedDoc, { merge: true })
      } catch {}
    }
  }

  // Deduplicate identical open alert from same IP + category + route within 15 minutes
  let existingMatch: SecurityAlertDoc | null = null
  for (const existing of mem.values()) {
    if (
      existing.alertStatus === 'OPEN' &&
      existing.ip === input.ip &&
      existing.category === input.category &&
      existing.route === input.route &&
      nowMs - new Date(existing.lastSeenAt).getTime() <= DEDUP_WINDOW_MS
    ) {
      existingMatch = existing
      break
    }
  }

  if (existingMatch) {
    existingMatch.hitCount += 1
    existingMatch.lastSeenAt = nowIso
    existingMatch.blocked = Boolean(existingMatch.blocked || input.blocked || strikeRes.quarantinedNow)
    if (strikeRes.quarantinedNow) {
      existingMatch.severity = 'CRITICAL'
    }
    mem.set(existingMatch.id, existingMatch)

    if (shouldPersistSecurityToFirestore()) {
      try {
        const db = getAdminDb()
        await db.collection('security_alerts').doc(existingMatch.id).set(existingMatch, { merge: true })
      } catch {}
    }
    return existingMatch
  }

  const id = `sec_${nowMs}_${crypto.randomBytes(3).toString('hex')}`
  const alertDoc: SecurityAlertDoc = {
    id,
    severity: strikeRes.quarantinedNow ? 'CRITICAL' : input.severity,
    category: input.category,
    title: input.title,
    message: input.message,
    route: input.route,
    method: input.method,
    ip: input.ip,
    ...(input.userAgent ? { userAgent: input.userAgent } : {}),
    ...(input.actorId ? { actorId: input.actorId } : {}),
    statusCode: input.statusCode,
    alertStatus: 'OPEN',
    hitCount: 1,
    blocked: Boolean(input.blocked ?? true),
    firstSeenAt: nowIso,
    lastSeenAt: nowIso,
  }

  // Keep memory cache bounded to 500 alerts
  if (mem.size >= 500) {
    const oldestKey = mem.keys().next().value
    if (oldestKey) mem.delete(oldestKey)
  }
  mem.set(id, alertDoc)

  if (shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      await db.collection('security_alerts').doc(id).set(alertDoc)
    } catch {}
  }

  return alertDoc
}

export async function listSecurityAlertsDashboard(): Promise<{
  summary: {
    openCount: number
    criticalCount: number
    blockedIpCount: number
    totalHits: number
  }
  alerts: SecurityAlertDoc[]
  blockedIps: BlockedIpDoc[]
}> {
  const mergedAlerts = new Map<string, SecurityAlertDoc>(getAlertMemory())
  const mergedBlocked = new Map<string, BlockedIpDoc>(getBlockedMemory())

  for (const edgeEntry of listEdgeQuarantinedIps()) {
    if (!mergedBlocked.has(edgeEntry.ip)) {
      mergedBlocked.set(edgeEntry.ip, {
        ip: edgeEntry.ip,
        reason: edgeEntry.reason,
        category: edgeEntry.category,
        blockedAt: new Date(edgeEntry.blockedAt).toISOString(),
        expiresAt: new Date(edgeEntry.expiresAt).toISOString(),
        strikeCount: edgeEntry.strikeCount,
        blockedBy: edgeEntry.manual ? 'ADMIN' : 'BARRIER_AUTO',
        active: true,
      })
    }
  }

  if (shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      const [alertsSnap, blockedSnap] = await Promise.all([
        db.collection('security_alerts').orderBy('lastSeenAt', 'desc').limit(150).get(),
        db.collection('blocked_ips').get(),
      ])
      alertsSnap.forEach((doc) => {
        const d = doc.data() as SecurityAlertDoc
        if (d?.id && !mergedAlerts.has(d.id)) {
          mergedAlerts.set(d.id, d)
        }
      })
      const nowMs = Date.now()
      blockedSnap.forEach((doc) => {
        const d = doc.data() as BlockedIpDoc
        if (d?.ip && d.active && new Date(d.expiresAt).getTime() > nowMs) {
          mergedBlocked.set(d.ip, d)
          quarantineIp(d.ip, {
            reason: d.reason,
            category: (d.category as SecurityThreatCategory) || 'BARRIER_QUARANTINED',
            durationMs: Math.max(10_000, new Date(d.expiresAt).getTime() - nowMs),
            strikeCount: d.strikeCount,
            manual: d.blockedBy !== 'BARRIER_AUTO',
          })
        }
      })
    } catch {}
  }

  const alerts = Array.from(mergedAlerts.values()).sort((a, b) =>
    String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || ''))
  )
  const blockedIps = Array.from(mergedBlocked.values())
    .filter((b) => b.active && new Date(b.expiresAt).getTime() > Date.now())
    .sort((a, b) => String(b.blockedAt || '').localeCompare(String(a.blockedAt || '')))

  const openAlerts = alerts.filter((a) => a.alertStatus === 'OPEN')
  const criticalCount = openAlerts.filter(
    (a) => a.severity === 'CRITICAL' || a.severity === 'HIGH'
  ).length
  const totalHits = alerts.reduce((acc, a) => acc + (Number(a.hitCount) || 1), 0)

  return {
    summary: {
      openCount: openAlerts.length,
      criticalCount,
      blockedIpCount: blockedIps.length,
      totalHits,
    },
    alerts,
    blockedIps,
  }
}

export async function updateSecurityAlertStatus(
  alertId: string,
  alertStatus: SecurityAlertStatus,
  adminId?: string
): Promise<SecurityAlertDoc | null> {
  const nowIso = new Date().toISOString()
  const mem = getAlertMemory()
  let existing = mem.get(alertId) || null

  if (!existing && shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      const snap = await db.collection('security_alerts').doc(alertId).get()
      if (snap.exists) existing = snap.data() as SecurityAlertDoc
    } catch {}
  }

  if (!existing) return null

  const updated: SecurityAlertDoc = {
    ...existing,
    alertStatus,
    ...(alertStatus === 'ACKNOWLEDGED' ? { acknowledgedAt: nowIso } : {}),
    ...(alertStatus === 'RESOLVED' ? { resolvedAt: nowIso, resolvedBy: adminId || 'admin' } : {}),
  }
  mem.set(alertId, updated)

  if (shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      await db.collection('security_alerts').doc(alertId).set(updated, { merge: true })
    } catch {}
  }

  return updated
}

export async function resolveAllSecurityAlerts(adminId?: string): Promise<number> {
  const nowIso = new Date().toISOString()
  const mem = getAlertMemory()
  let count = 0

  for (const [id, alert] of mem.entries()) {
    if (alert.alertStatus !== 'RESOLVED') {
      mem.set(id, {
        ...alert,
        alertStatus: 'RESOLVED',
        resolvedAt: nowIso,
        resolvedBy: adminId || 'admin',
      })
      count++
    }
  }

  if (shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      const snap = await db.collection('security_alerts').where('alertStatus', '!=', 'RESOLVED').get()
      const batch = db.batch()
      snap.forEach((doc) => {
        batch.set(
          doc.ref,
          { alertStatus: 'RESOLVED', resolvedAt: nowIso, resolvedBy: adminId || 'admin' },
          { merge: true }
        )
        count++
      })
      if (!snap.empty) await batch.commit()
    } catch {}
  }

  return count
}

export async function blockIpManually(
  ip: string,
  reason: string,
  adminId?: string,
  durationMs = 24 * 3600 * 1000
): Promise<BlockedIpDoc> {
  const cleanIp = ip.trim()
  const entry = quarantineIp(cleanIp, {
    reason: reason || 'Manually blocked by Admin Security Barrier',
    category: 'BARRIER_QUARANTINED',
    durationMs,
    manual: true,
  })
  const doc: BlockedIpDoc = {
    ip: cleanIp,
    reason: entry.reason,
    category: entry.category,
    blockedAt: new Date(entry.blockedAt).toISOString(),
    expiresAt: new Date(entry.expiresAt).toISOString(),
    strikeCount: entry.strikeCount,
    blockedBy: adminId || 'admin',
    active: true,
  }
  getBlockedMemory().set(cleanIp, doc)

  if (shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      await db.collection('blocked_ips').doc(encodeURIComponent(cleanIp)).set(doc, { merge: true })
    } catch {}
  }

  return doc
}

export async function unblockIpAddress(ip: string): Promise<void> {
  const cleanIp = ip.trim()
  unblockIp(cleanIp)
  getBlockedMemory().delete(cleanIp)

  if (shouldPersistSecurityToFirestore()) {
    try {
      const db = getAdminDb()
      await db.collection('blocked_ips').doc(encodeURIComponent(cleanIp)).set(
        { active: false, expiresAt: new Date(0).toISOString() },
        { merge: true }
      )
    } catch {}
  }
}

export function clearSecurityAlertsForTest(): void {
  getAlertMemory().clear()
  getBlockedMemory().clear()
}
