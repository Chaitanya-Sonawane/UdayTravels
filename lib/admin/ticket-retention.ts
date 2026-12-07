import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { type TicketDoc } from '@/lib/schemas/ticket.schema'
import { getNextDate, todayIST } from '@/lib/time/ist'

export interface DailyRouteArchiveSummary {
  id: string
  travelDate: string
  routeId: RouteId
  routeName: string
  bookedTickets: number
  bookedSeats: number
  collectedInr: number
  cancelledTickets: number
  cancelledSeats: number
  refundedInr: number
  feeKeptInr: number
  archivedAt: string
}

export interface RetentionConfig {
  retainDays: number
  autoCleanup: boolean
  lastCleanupDate: string
  updatedAt: string
}

export const DEFAULT_RETENTION_DAYS = 7

function resolveTicketRouteId(t: TicketDoc): RouteId {
  const docRoute = String(t.route?.routeId || '')
  const isAhmPun =
    docRoute === 'AHM_PUN' ||
    docRoute === 'ahilyanagar_to_pune' ||
    Boolean(t.tripId && t.tripId.includes('AHM_PUN'))
  return isAhmPun ? 'AHM_PUN' : 'PUN_AHM'
}

export class TicketRetentionService {
  private static configCol = 'settings'
  private static configDoc = 'ticket_retention'
  private static summaryCol = 'daily_route_summaries'

  static async getConfig(): Promise<RetentionConfig> {
    firestoreMeter.recordRead(this.configCol, this.configDoc)
    try {
      const db = getAdminDb()
      const snap = await Promise.race([
        db.collection(this.configCol).doc(this.configDoc).get(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 400)),
      ])
      if (snap.exists) {
        const d = snap.data() as Partial<RetentionConfig>
        return {
          retainDays: Math.min(90, Math.max(1, Number(d.retainDays ?? DEFAULT_RETENTION_DAYS))),
          autoCleanup: d.autoCleanup !== false,
          lastCleanupDate: String(d.lastCleanupDate || ''),
          updatedAt: String(d.updatedAt || ''),
        }
      }
    } catch {}
    return {
      retainDays: DEFAULT_RETENTION_DAYS,
      autoCleanup: true,
      lastCleanupDate: '',
      updatedAt: '',
    }
  }

  static async saveConfig(patch: Partial<RetentionConfig>): Promise<RetentionConfig> {
    const current = await this.getConfig()
    const next: RetentionConfig = {
      retainDays: Math.min(
        90,
        Math.max(1, Number(patch.retainDays ?? current.retainDays ?? DEFAULT_RETENTION_DAYS))
      ),
      autoCleanup: patch.autoCleanup ?? current.autoCleanup,
      lastCleanupDate: patch.lastCleanupDate ?? current.lastCleanupDate,
      updatedAt: new Date().toISOString(),
    }
    firestoreMeter.recordWrite(this.configCol, this.configDoc)
    const db = getAdminDb()
    await db.collection(this.configCol).doc(this.configDoc).set(next, { merge: true })
    return next
  }

  static async listArchivedSummaries(filters?: {
    date?: string
    route?: string
  }): Promise<DailyRouteArchiveSummary[]> {
    firestoreMeter.recordRead(this.summaryCol, 'all')
    try {
      const db = getAdminDb()
      const snap = await Promise.race([
        db.collection(this.summaryCol).get(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 450)),
      ])
      const list: DailyRouteArchiveSummary[] = []
      for (const doc of snap.docs) {
        const d = doc.data() as DailyRouteArchiveSummary
        if (!d.travelDate || !d.routeId) continue
        if (filters?.date && filters.date !== 'ALL' && d.travelDate !== filters.date) continue
        if (filters?.route && filters.route !== 'ALL' && d.routeId !== filters.route) continue
        list.push(d)
      }
      return list.sort((a, b) => b.travelDate.localeCompare(a.travelDate))
    } catch {
      return []
    }
  }

  /**
   * Summarizes bookings & cancellations by (travelDate, routeId) before deleting
   * individual tickets, seat maps, and booking records strictly older than `cutoffDate` (YYYY-MM-DD).
   * Cancelled/refund records can optionally stay searchable in `refunds`, while individual old
   * `tickets` are purged so the database does not store every historical booking forever.
   */
  static async summarizeAndPurgeOldBookings(options?: {
    retainDays?: number
    referenceToday?: string
  }): Promise<{
    cutoffDate: string
    retainDays: number
    archivedSummariesCount: number
    purgedTicketsCount: number
    purgedSeatDocsCount: number
  }> {
    const cfg = await this.getConfig()
    const retainDays = Math.min(90, Math.max(1, Number(options?.retainDays ?? cfg.retainDays)))
    const today = options?.referenceToday || todayIST()
    const cutoffDate = getNextDate(today, -retainDays)

    const db = getAdminDb()
    const [ticketsSnap, refundsSnap, existingSummariesSnap] = await Promise.all([
      db.collection('tickets').get(),
      db.collection('refunds').get().catch(() => null),
      db.collection(this.summaryCol).get().catch(() => null),
    ])

    const refundsByTicket = new Map<string, any>()
    if (refundsSnap) {
      refundsSnap.forEach((doc) => {
        const d = doc.data()
        if (d?.ticketNo) refundsByTicket.set(d.ticketNo, d)
      })
    }

    const existingSummaries = new Map<string, DailyRouteArchiveSummary>()
    if (existingSummariesSnap) {
      existingSummariesSnap.forEach((doc) => {
        const d = doc.data() as DailyRouteArchiveSummary
        existingSummaries.set(doc.id, d)
      })
    }

    const buckets = new Map<string, DailyRouteArchiveSummary>()
    const oldTicketIds: string[] = []
    const nowIso = new Date().toISOString()

    for (const doc of ticketsSnap.docs) {
      const t = doc.data() as TicketDoc
      const travelDate = String(t.travelDate || '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(travelDate)) continue
      if (travelDate >= cutoffDate) continue

      const routeId = resolveTicketRouteId(t)
      const routeName = ROUTES[routeId]?.name || routeId
      const key = `${travelDate}_${routeId}`
      const prevExisting = existingSummaries.get(key)
      const bucket: DailyRouteArchiveSummary = buckets.get(key) || {
        id: key,
        travelDate,
        routeId,
        routeName,
        bookedTickets: prevExisting?.bookedTickets || 0,
        bookedSeats: prevExisting?.bookedSeats || 0,
        collectedInr: prevExisting?.collectedInr || 0,
        cancelledTickets: prevExisting?.cancelledTickets || 0,
        cancelledSeats: prevExisting?.cancelledSeats || 0,
        refundedInr: prevExisting?.refundedInr || 0,
        feeKeptInr: prevExisting?.feeKeptInr || 0,
        archivedAt: nowIso,
      }

      const isCancelledTicket =
        t.status === 'CANCELLED' || t.status === 'REFUND_INITIATED' || Boolean(t.cancelledAt)
      const cancelledPaxRaw = Array.isArray(t.cancelledPassengers) ? t.cancelledPassengers : []

      if (!isCancelledTicket && (t.passengers || []).length > 0) {
        const paxCount = t.passengers.length
        const fareInr = t.fare?.totalPaise ? Math.round(t.fare.totalPaise / 100) : paxCount * 200
        bucket.bookedTickets += 1
        bucket.bookedSeats += paxCount
        bucket.collectedInr += fareInr
      }

      if (isCancelledTicket || cancelledPaxRaw.length > 0) {
        const refundDoc = refundsByTicket.get(t.ticketNo)
        const cancelledSeatsCount =
          cancelledPaxRaw.length > 0 ? cancelledPaxRaw.length : (t.passengers || []).length || 1
        const feePaise = refundDoc?.feePaise ?? t.cancellationFeePaise ?? 5000
        const netRefundPaise =
          refundDoc?.netRefundPaise ??
          t.refundPaise ??
          Math.max(0, (t.fare?.totalPaise || cancelledSeatsCount * 20000) - feePaise)

        bucket.cancelledTickets += 1
        bucket.cancelledSeats += cancelledSeatsCount
        bucket.feeKeptInr += Math.round(feePaise / 100)
        bucket.refundedInr += Math.round(netRefundPaise / 100)
      }

      buckets.set(key, bucket)
      oldTicketIds.push(doc.id)
    }

    // Write rolled-up daily summaries first so totals are never lost
    for (const [id, summary] of buckets.entries()) {
      firestoreMeter.recordWrite(this.summaryCol, id)
      await db.collection(this.summaryCol).doc(id).set(summary, { merge: true })
    }

    // Delete individual old tickets
    for (const id of oldTicketIds) {
      firestoreMeter.recordWrite('tickets', id)
      await db.collection('tickets').doc(id).delete()
    }

    // Prune stale bookings, bus_seats, and seat_public docs strictly older than cutoffDate
    let purgedSeatDocsCount = 0
    for (const col of ['bookings', 'bus_seats', 'seat_public', 'availability']) {
      try {
        const snap = await db.collection(col).get()
        for (const doc of snap.docs) {
          const data = doc.data() as Record<string, any>
          const docDate =
            (typeof data?.travelDate === 'string' && data.travelDate) ||
            (typeof data?.date === 'string' && data.date) ||
            doc.id.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ||
            ''
          if (/^\d{4}-\d{2}-\d{2}$/.test(docDate) && docDate < cutoffDate) {
            await db.collection(col).doc(doc.id).delete()
            purgedSeatDocsCount += 1
          }
        }
      } catch {}
    }

    await this.saveConfig({ retainDays, lastCleanupDate: today })

    return {
      cutoffDate,
      retainDays,
      archivedSummariesCount: buckets.size,
      purgedTicketsCount: oldTicketIds.length,
      purgedSeatDocsCount,
    }
  }
}
