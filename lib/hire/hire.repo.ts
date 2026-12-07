import { getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import { todayIST } from '@/lib/time/ist'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import {
  DEFAULT_HIRE_DISTANCES,
  DEFAULT_HIRE_RATES,
  HIRE_BUS_BY_ID,
  HIRE_FLEET_BUSES,
  HIRE_OPEN_STATUSES,
  MAX_OPEN_HIRE_REQUESTS_PER_MOBILE,
  buildPairKey,
  getDatesInRange,
  type HireBusSeater,
  type HireDistanceDoc,
  type HireRateDoc,
} from './constants'
import {
  CreateHireRequestSchema,
  HireDistanceUpsertSchema,
  HireRateUpdateSchema,
  type AssignedDriverInfo,
  type BusBlockDoc,
  type HirePaymentMode,
  type HireRequestDoc,
  type HireStatus,
  type StatusHistoryEntry,
} from './schema'
import { calculateHireEstimate, calculateRefundSuggestion } from './estimate'
import { checkFleetAvailability, getScheduledRouteConflictsByDate } from './availability'

export type HireStatusFilter =
  | 'requested'
  | 'quoted'
  | 'confirmed'
  | 'assigned'
  | 'completed'
  | 'rejected_cancelled'

export interface HireDashboardStats {
  requestedCount: number
  quotedCount: number
  upcomingNext7DaysCount: number
  monthlyRevenueInr: number
  cachedAt: string
}

const RATES_CACHE_TTL_MS = 60_000
const DASHBOARD_CACHE_TTL_MS = 5 * 60_000

let cachedRates: { data: HireRateDoc; expiresAt: number } | null = null
let cachedDashboardStats: { data: HireDashboardStats; expiresAt: number } | null = null

export function invalidateHireCaches() {
  cachedRates = null
  cachedDashboardStats = null
}

function addDaysToIsoDate(dateStr: string, days: number): string {
  const dt = new Date(`${dateStr}T00:00:00.000Z`)
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

function createHireRequestId(startDate: string): string {
  const compact = startDate.replace(/-/g, '')
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `HR_${compact}_${rand}`
}

function assertConcurrencyMatch(doc: HireRequestDoc, expectedUpdatedAt?: string) {
  if (expectedUpdatedAt && doc.updatedAt !== expectedUpdatedAt) {
    throw new AppError(
      ErrorCodes.CONFLICT,
      'This request was updated by another admin. Please refresh and try again.'
    )
  }
}

export class HireRepository {
  static async getRates(): Promise<HireRateDoc> {
    if (cachedRates && cachedRates.expiresAt > Date.now()) {
      return cachedRates.data
    }
    const db = getAdminDb()
    firestoreMeter.recordRead('hireRates', 'default')
    const snap = await db.collection('hireRates').doc('default').get()
    if (!snap.exists) {
      await db.collection('hireRates').doc('default').set(DEFAULT_HIRE_RATES)
      cachedRates = { data: DEFAULT_HIRE_RATES, expiresAt: Date.now() + RATES_CACHE_TTL_MS }
      return DEFAULT_HIRE_RATES
    }
    const data = snap.data() as HireRateDoc
    const merged: HireRateDoc = {
      ...DEFAULT_HIRE_RATES,
      ...data,
      perKmRate: {
        ...DEFAULT_HIRE_RATES.perKmRate,
        ...(data?.perKmRate || {}),
      },
    }
    cachedRates = { data: merged, expiresAt: Date.now() + RATES_CACHE_TTL_MS }
    return merged
  }

  static async updateRates(rawInput: unknown, adminBy: string): Promise<HireRateDoc> {
    const parsed = HireRateUpdateSchema.parse(rawInput)
    const now = new Date().toISOString()
    const payload: HireRateDoc = {
      perKmRate: {
        33: parsed.perKmRate[33],
        44: parsed.perKmRate[44],
        55: parsed.perKmRate[55],
      },
      acExtraPerKm: parsed.acExtraPerKm,
      minKmPerDay: parsed.minKmPerDay,
      driverAllowancePerDay: parsed.driverAllowancePerDay,
      nightHaltCharge: parsed.nightHaltCharge,
      advancePercent: parsed.advancePercent,
      refundPercentByDaysBefore: [...parsed.refundPercentByDaysBefore].sort((a, b) => b.days - a.days),
      updatedBy: adminBy,
      updatedAt: now,
    }
    const db = getAdminDb()
    firestoreMeter.recordWrite('hireRates', 'default')
    await db.collection('hireRates').doc('default').set(payload)
    cachedRates = { data: payload, expiresAt: Date.now() + RATES_CACHE_TTL_MS }
    return payload
  }

  static async seedDefaultDistancesIfEmpty(): Promise<HireDistanceDoc[]> {
    const db = getAdminDb()
    const batch = db.batch()
    const now = new Date().toISOString()
    const seeded: HireDistanceDoc[] = DEFAULT_HIRE_DISTANCES.map((item) => ({
      ...item,
      updatedBy: 'system',
      updatedAt: now,
    }))
    for (const item of seeded) {
      batch.set(db.collection('hireDistances').doc(item.pairKey), item)
    }
    await batch.commit()
    return seeded
  }

  static async listDistances(): Promise<HireDistanceDoc[]> {
    const db = getAdminDb()
    firestoreMeter.recordRead('hireDistances', 'list')
    const snap = await db.collection('hireDistances').get()
    if (snap.empty) {
      return this.seedDefaultDistancesIfEmpty()
    }
    return snap.docs
      .map((d) => d.data() as HireDistanceDoc)
      .sort((a, b) => a.pickupCity.localeCompare(b.pickupCity) || a.dropCity.localeCompare(b.dropCity))
  }

  static async findDistance(pickupLocation: string, dropLocation: string): Promise<HireDistanceDoc | null> {
    const forwardKey = buildPairKey(pickupLocation, dropLocation)
    const reverseKey = buildPairKey(dropLocation, pickupLocation)
    if (!forwardKey) return null

    const db = getAdminDb()
    firestoreMeter.recordRead('hireDistances', forwardKey)
    const refs =
      reverseKey && reverseKey !== forwardKey
        ? [db.collection('hireDistances').doc(forwardKey), db.collection('hireDistances').doc(reverseKey)]
        : [db.collection('hireDistances').doc(forwardKey)]

    const snaps = await db.getAll(...refs)
    for (const snap of snaps) {
      if (snap.exists) {
        return snap.data() as HireDistanceDoc
      }
    }

    // Seed defaults lazily only if the lookup table has never been populated yet
    const probe = await db.collection('hireDistances').limit(1).get()
    if (probe.empty) {
      const seeded = await this.seedDefaultDistancesIfEmpty()
      return (
        seeded.find((d) => d.pairKey === forwardKey || d.pairKey === reverseKey) || null
      )
    }

    return null
  }

  static async upsertDistance(rawInput: unknown, adminBy: string): Promise<HireDistanceDoc> {
    const parsed = HireDistanceUpsertSchema.parse(rawInput)
    const pairKey = buildPairKey(parsed.pickupCity, parsed.dropCity)
    if (!pairKey) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Invalid city pair')
    }
    const doc: HireDistanceDoc = {
      pairKey,
      pickupCity: parsed.pickupCity,
      dropCity: parsed.dropCity,
      km: parsed.km,
      updatedBy: adminBy,
      updatedAt: new Date().toISOString(),
    }
    const db = getAdminDb()
    firestoreMeter.recordWrite('hireDistances', pairKey)
    await db.collection('hireDistances').doc(pairKey).set(doc)
    return doc
  }

  static async deleteDistance(pairKey: string): Promise<void> {
    const db = getAdminDb()
    firestoreMeter.recordWrite('hireDistances', `del_${pairKey}`)
    await db.collection('hireDistances').doc(pairKey).delete()
  }

  static async countOpenRequestsByMobile(mobile: string): Promise<number> {
    const db = getAdminDb()
    firestoreMeter.recordRead('hireRequests', `count_${mobile}`)
    const snap = await db
      .collection('hireRequests')
      .where('customer.mobile', '==', mobile)
      .get()
    const openSet = new Set<string>(HIRE_OPEN_STATUSES)
    return snap.docs.filter((d) => openSet.has((d.data() as HireRequestDoc).status)).length
  }

  static async createRequest(rawInput: unknown): Promise<HireRequestDoc> {
    const input = CreateHireRequestSchema.parse(rawInput)

    const openCount = await this.countOpenRequestsByMobile(input.mobile)
    if (openCount >= MAX_OPEN_HIRE_REQUESTS_PER_MOBILE) {
      throw new AppError(
        ErrorCodes.CONFLICT,
        `Maximum ${MAX_OPEN_HIRE_REQUESTS_PER_MOBILE} open bus hire requests allowed per mobile number.`,
        undefined,
        429
      )
    }

    const endDate = input.tripType === 'roundTrip' && input.returnDate ? input.returnDate : input.startDate
    const avail = await checkFleetAvailability(input.startDate, endDate, {
      requiredBusType: input.busType,
    })

    if (!avail.availableBusTypes.includes(input.busType)) {
      throw new AppError(
        ErrorCodes.CONFLICT,
        `No ${input.busType}-seater bus is available for the selected dates. Please pick another bus type or date.`
      )
    }

    const [rates, distanceDoc] = await Promise.all([
      this.getRates(),
      this.findDistance(input.pickupLocation, input.dropLocation),
    ])

    const estimate = calculateHireEstimate({
      pickupLocation: input.pickupLocation,
      dropLocation: input.dropLocation,
      tripType: input.tripType,
      startDate: input.startDate,
      returnDate: endDate,
      busType: input.busType,
      ac: input.ac,
      rates,
      distanceDoc,
    })

    const now = new Date().toISOString()
    const id = createHireRequestId(input.startDate)

    const doc: HireRequestDoc = {
      id,
      customer: {
        name: input.name,
        mobile: input.mobile,
      },
      trip: {
        pickup: input.pickupLocation,
        drop: input.dropLocation,
        pickupAddress: input.pickupAddress || '',
        viaStops: input.viaStops || '',
        purpose: input.purpose || '',
        tripType: input.tripType,
        startDate: input.startDate,
        startTime: input.startTime,
        returnDate: input.tripType === 'roundTrip' ? endDate : null,
        returnTime: input.tripType === 'roundTrip' ? (input.returnTime || null) : null,
        passengers: input.passengers,
      },
      busType: input.busType,
      ac: input.ac,
      amenities: input.amenities || [],
      notes: input.notes || '',
      estimate,
      finalPrice: null,
      advanceAmount: estimate.suggestedAdvance,
      advanceReceivedAt: null,
      paymentMode: null,
      status: 'requested',
      assignedBusId: null,
      assignedBusNumber: null,
      assignedDriver: null,
      internalNote: '',
      statusHistory: [
        {
          from: null,
          to: 'requested',
          by: `customer:${input.mobile}`,
          at: now,
          note: 'Submitted online',
        },
      ],
      createdAt: now,
      updatedAt: now,
    }

    const db = getAdminDb()
    firestoreMeter.recordWrite('hireRequests', id)
    await db.collection('hireRequests').doc(id).set(doc)
    cachedDashboardStats = null
    return doc
  }

  static async lookupCustomerRequest(requestId: string, mobile: string): Promise<Partial<HireRequestDoc> | null> {
    const cleanId = String(requestId || '').trim()
    const cleanMobile = String(mobile || '').trim()
    if (!cleanId || !/^[6-9]\d{9}$/.test(cleanMobile)) {
      return null
    }

    const db = getAdminDb()
    firestoreMeter.recordRead('hireRequests', cleanId)
    const snap = await db.collection('hireRequests').doc(cleanId).get()
    if (!snap.exists) return null

    const doc = snap.data() as HireRequestDoc
    if (doc.customer?.mobile !== cleanMobile) return null

    // Strip internal admin note from public response
    const { internalNote: _hidden, ...publicDoc } = doc
    return publicDoc
  }

  static async getRequestedBadgeCount(): Promise<number> {
    const db = getAdminDb()
    firestoreMeter.recordRead('hireRequests', 'badge_count')
    const agg = await db
      .collection('hireRequests')
      .where('status', '==', 'requested')
      .count()
      .get()
    return Number(agg.data().count || 0)
  }

  static async getDashboardStats(forceRefresh = false): Promise<HireDashboardStats> {
    if (!forceRefresh && cachedDashboardStats && cachedDashboardStats.expiresAt > Date.now()) {
      return cachedDashboardStats.data
    }

    const db = getAdminDb()
    const today = todayIST()
    const next7 = addDaysToIsoDate(today, 7)
    const monthPrefix = today.slice(0, 7)

    firestoreMeter.recordRead('hireRequests', 'dashboard_kpis')

    const [requestedAgg, quotedAgg, upcomingSnap, completedSnap] = await Promise.all([
      db.collection('hireRequests').where('status', '==', 'requested').count().get(),
      db.collection('hireRequests').where('status', '==', 'quoted').count().get(),
      db
        .collection('hireRequests')
        .where('trip.startDate', '>=', today)
        .where('trip.startDate', '<=', next7)
        .get(),
      db.collection('hireRequests').where('status', '==', 'completed').get(),
    ])

    const upcomingNext7DaysCount = upcomingSnap.docs.filter((d) => {
      const status = (d.data() as HireRequestDoc).status
      return status === 'confirmed' || status === 'assigned'
    }).length

    let monthlyRevenueInr = 0
    for (const d of completedSnap.docs) {
      const req = d.data() as HireRequestDoc
      const refDate = (req.updatedAt || req.trip?.startDate || '').slice(0, 7)
      if (refDate === monthPrefix) {
        monthlyRevenueInr += Number(req.collectedAmount ?? req.finalPrice ?? 0)
      }
    }

    const stats: HireDashboardStats = {
      requestedCount: Number(requestedAgg.data().count || 0),
      quotedCount: Number(quotedAgg.data().count || 0),
      upcomingNext7DaysCount,
      monthlyRevenueInr,
      cachedAt: new Date().toISOString(),
    }

    cachedDashboardStats = {
      data: stats,
      expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS,
    }
    return stats
  }

  static async listRequests(params: {
    statusTab?: HireStatusFilter
    cursorId?: string | null
    limit?: number
    search?: string | null
  }): Promise<{ items: HireRequestDoc[]; nextCursor: string | null; hasMore: boolean }> {
    const db = getAdminDb()
    const pageSize = Math.min(20, Math.max(1, Number(params.limit || 20)))
    const search = String(params.search || '').trim()

    if (search) {
      firestoreMeter.recordRead('hireRequests', `search_${search}`)
      if (/^[6-9]\d{9}$/.test(search)) {
        const snap = await db
          .collection('hireRequests')
          .where('customer.mobile', '==', search)
          .get()
        const items = snap.docs
          .map((d) => d.data() as HireRequestDoc)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, pageSize)
        return {
          items,
          nextCursor: null,
          hasMore: false,
        }
      }
      const docSnap = await db.collection('hireRequests').doc(search).get()
      return {
        items: docSnap.exists ? [docSnap.data() as HireRequestDoc] : [],
        nextCursor: null,
        hasMore: false,
      }
    }

    const tab = params.statusTab || 'requested'
    firestoreMeter.recordRead('hireRequests', `list_${tab}`)

    const snap =
      tab === 'rejected_cancelled'
        ? await db
            .collection('hireRequests')
            .where('status', 'in', ['rejected', 'cancelled'])
            .get()
        : await db.collection('hireRequests').where('status', '==', tab).get()

    const sorted = snap.docs
      .map((d) => d.data() as HireRequestDoc)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))

    let startIdx = 0
    if (params.cursorId) {
      const foundIdx = sorted.findIndex((item) => item.id === params.cursorId)
      if (foundIdx >= 0) startIdx = foundIdx + 1
    }

    const items = sorted.slice(startIdx, startIdx + pageSize)
    const hasMore = startIdx + pageSize < sorted.length
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1]!.id : null

    return { items, nextCursor, hasMore }
  }

  static async getRequestById(id: string): Promise<HireRequestDoc | null> {
    const db = getAdminDb()
    firestoreMeter.recordRead('hireRequests', id)
    const snap = await db.collection('hireRequests').doc(id).get()
    if (!snap.exists) return null
    return snap.data() as HireRequestDoc
  }

  static async quoteRequest(
    id: string,
    params: {
      finalPrice: number
      advanceAmount: number
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    if (!Number.isFinite(params.finalPrice) || params.finalPrice <= 0) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Final price must be greater than 0')
    }
    if (!Number.isFinite(params.advanceAmount) || params.advanceAmount < 0 || params.advanceAmount > params.finalPrice) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Advance amount must be between 0 and final price')
    }

    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const now = new Date().toISOString()

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef)
      if (!snap.exists) throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
      const doc = snap.data() as HireRequestDoc
      assertConcurrencyMatch(doc, params.expectedUpdatedAt)
      if (doc.status !== 'requested') {
        throw new AppError(ErrorCodes.CONFLICT, `Cannot quote from status ${doc.status}`)
      }

      const historyEntry: StatusHistoryEntry = {
        from: 'requested',
        to: 'quoted',
        by: params.adminBy,
        at: now,
        note: `Quoted INR ${params.finalPrice}, advance INR ${params.advanceAmount}`,
      }

      const nextDoc: HireRequestDoc = {
        ...doc,
        finalPrice: Math.round(params.finalPrice),
        advanceAmount: Math.round(params.advanceAmount),
        internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
        status: 'quoted',
        statusHistory: [...(doc.statusHistory || []), historyEntry],
        updatedAt: now,
      }
      tx.set(reqRef, nextDoc)
      return nextDoc
    })

    cachedDashboardStats = null
    return updated
  }

  static async rejectRequest(
    id: string,
    params: {
      reason: string
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    const reason = String(params.reason || '').trim()
    if (!reason) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Rejection reason is required')
    }

    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const now = new Date().toISOString()

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef)
      if (!snap.exists) throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
      const doc = snap.data() as HireRequestDoc
      assertConcurrencyMatch(doc, params.expectedUpdatedAt)
      if (doc.status !== 'requested') {
        throw new AppError(ErrorCodes.CONFLICT, `Cannot reject from status ${doc.status}`)
      }

      const historyEntry: StatusHistoryEntry = {
        from: 'requested',
        to: 'rejected',
        by: params.adminBy,
        at: now,
        note: reason,
      }

      const nextDoc: HireRequestDoc = {
        ...doc,
        status: 'rejected',
        rejectionReason: reason,
        internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
        statusHistory: [...(doc.statusHistory || []), historyEntry],
        updatedAt: now,
      }
      tx.set(reqRef, nextDoc)
      return nextDoc
    })

    cachedDashboardStats = null
    return updated
  }

  static async markAdvanceReceived(
    id: string,
    params: {
      advanceAmount?: number
      paymentMode: HirePaymentMode
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const now = new Date().toISOString()

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef)
      if (!snap.exists) throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
      const doc = snap.data() as HireRequestDoc
      assertConcurrencyMatch(doc, params.expectedUpdatedAt)
      if (doc.status !== 'quoted') {
        throw new AppError(ErrorCodes.CONFLICT, `Cannot confirm advance from status ${doc.status}`)
      }

      const adv = params.advanceAmount !== undefined ? Math.round(params.advanceAmount) : Number(doc.advanceAmount || 0)
      const historyEntry: StatusHistoryEntry = {
        from: 'quoted',
        to: 'confirmed',
        by: params.adminBy,
        at: now,
        note: `Advance INR ${adv} received via ${params.paymentMode}`,
      }

      const nextDoc: HireRequestDoc = {
        ...doc,
        advanceAmount: adv,
        advanceReceivedAt: now,
        paymentMode: params.paymentMode,
        internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
        status: 'confirmed',
        statusHistory: [...(doc.statusHistory || []), historyEntry],
        updatedAt: now,
      }
      tx.set(reqRef, nextDoc)
      return nextDoc
    })

    cachedDashboardStats = null
    return updated
  }

  static async checkDriverOverlap(
    driverMobile: string,
    dates: string[],
    ignoreHireRequestId?: string
  ): Promise<{ conflict: boolean; label?: string }> {
    const cleanMobile = String(driverMobile || '').trim()
    if (!cleanMobile || dates.length === 0) return { conflict: false }

    const db = getAdminDb()
    const firstDate = dates[0]!
    const lastDate = dates[dates.length - 1]!
    firestoreMeter.recordRead('busBlocks', `drv_${cleanMobile}`)
    const snap = await db
      .collection('busBlocks')
      .where('date', '>=', firstDate)
      .where('date', '<=', lastDate)
      .get()

    for (const d of snap.docs) {
      const blk = d.data() as BusBlockDoc
      if (ignoreHireRequestId && blk.hireRequestId === ignoreHireRequestId) continue
      if (blk.assignedDriverMobile === cleanMobile && dates.includes(blk.date)) {
        return {
          conflict: true,
          label: `Driver is already assigned on ${blk.date} (${blk.hireRequestId || blk.busNumber})`,
        }
      }
    }
    return { conflict: false }
  }

  static async assignBusAndDriver(
    id: string,
    params: {
      busId: string
      driver: AssignedDriverInfo
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    const bus = HIRE_BUS_BY_ID[params.busId]
    if (!bus) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Selected bus is not part of the fleet')
    }
    const driverName = String(params.driver?.name || '').trim()
    const driverMobile = String(params.driver?.mobile || '').trim()
    if (!driverName || !/^[6-9]\d{9}$/.test(driverMobile)) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Valid driver name and 10-digit mobile number required')
    }

    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const snap = await reqRef.get()
    if (!snap.exists) {
      throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
    }
    const doc = snap.data() as HireRequestDoc
    assertConcurrencyMatch(doc, params.expectedUpdatedAt)

    if (doc.status !== 'confirmed') {
      throw new AppError(ErrorCodes.CONFLICT, `Bus can only be assigned when confirmed (current: ${doc.status})`)
    }
    if (bus.capacity < doc.busType) {
      throw new AppError(
        ErrorCodes.INVALID_INPUT,
        `${bus.busNumber} (${bus.capacity}-seater) is smaller than requested ${doc.busType}-seater`
      )
    }

    const endDate = doc.trip.returnDate || doc.trip.startDate
    const dates = getDatesInRange(doc.trip.startDate, endDate)

    // 1. Re-run fleet availability (checks busBlocks + scheduled route trips)
    const avail = await checkFleetAvailability(doc.trip.startDate, endDate)
    const targetBusAvail = avail.buses.find((b) => b.bus.busId === bus.busId)
    if (!targetBusAvail || !targetBusAvail.available) {
      throw new AppError(ErrorCodes.CONFLICT, 'Bus no longer available')
    }

    // 2. Prevent same driver on overlapping hires
    const driverOverlap = await this.checkDriverOverlap(driverMobile, dates, id)
    if (driverOverlap.conflict) {
      throw new AppError(ErrorCodes.CONFLICT, driverOverlap.label || 'Driver has an overlapping assignment')
    }

    // 3. Atomic batched write: create all busBlocks/{busId}_{date} + update hireRequest
    const now = new Date().toISOString()
    const historyEntry: StatusHistoryEntry = {
      from: 'confirmed',
      to: 'assigned',
      by: params.adminBy,
      at: now,
      note: `Assigned ${bus.busNumber} (${bus.capacity}-seater) & Driver ${driverName} (${driverMobile})`,
    }

    const nextDoc: HireRequestDoc = {
      ...doc,
      assignedBusId: bus.busId,
      assignedBusNumber: bus.busNumber,
      assignedDriver: { name: driverName, mobile: driverMobile },
      internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
      status: 'assigned',
      statusHistory: [...(doc.statusHistory || []), historyEntry],
      updatedAt: now,
    }

    const batch = db.batch()
    for (const date of dates) {
      const blockId = `${bus.busId}_${date}`
      const blockDoc: BusBlockDoc = {
        id: blockId,
        busId: bus.busId,
        busNumber: bus.busNumber,
        date,
        type: 'hire',
        hireRequestId: id,
        assignedDriverName: driverName,
        assignedDriverMobile: driverMobile,
        createdBy: params.adminBy,
        createdAt: now,
      }
      batch.create(db.collection('busBlocks').doc(blockId), blockDoc)
    }
    batch.set(reqRef, nextDoc)

    try {
      firestoreMeter.recordWrite('busBlocks', `assign_${id}`)
      await batch.commit()
    } catch (err: any) {
      if (
        err?.code === 6 ||
        err?.code === 'already-exists' ||
        String(err?.message || '').includes('ALREADY_EXISTS')
      ) {
        throw new AppError(ErrorCodes.CONFLICT, 'Bus no longer available')
      }
      throw err
    }

    cachedDashboardStats = null
    return nextDoc
  }

  static async completeRequest(
    id: string,
    params: {
      actualKm?: number | null
      collectedAmount?: number | null
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const now = new Date().toISOString()

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(reqRef)
      if (!snap.exists) throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
      const doc = snap.data() as HireRequestDoc
      assertConcurrencyMatch(doc, params.expectedUpdatedAt)
      if (doc.status !== 'assigned') {
        throw new AppError(ErrorCodes.CONFLICT, `Only assigned trips can be marked completed`)
      }

      const historyEntry: StatusHistoryEntry = {
        from: 'assigned',
        to: 'completed',
        by: params.adminBy,
        at: now,
        note: `Trip completed${params.actualKm ? `, ${params.actualKm} km` : ''}${params.collectedAmount ? `, collected INR ${params.collectedAmount}` : ''}`,
      }

      const nextDoc: HireRequestDoc = {
        ...doc,
        actualKm: params.actualKm ?? doc.actualKm ?? null,
        collectedAmount: params.collectedAmount ?? doc.finalPrice ?? doc.collectedAmount ?? null,
        internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
        status: 'completed',
        statusHistory: [...(doc.statusHistory || []), historyEntry],
        updatedAt: now,
      }
      tx.set(reqRef, nextDoc)
      return nextDoc
    })

    cachedDashboardStats = null
    return updated
  }

  static async cancelRequest(
    id: string,
    params: {
      reason: string
      refundAmount?: number
      creditWallet?: boolean
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    const reason = String(params.reason || '').trim()
    if (!reason) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Cancellation reason is required')
    }

    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const snap = await reqRef.get()
    if (!snap.exists) {
      throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
    }
    const doc = snap.data() as HireRequestDoc
    assertConcurrencyMatch(doc, params.expectedUpdatedAt)

    if (doc.status === 'completed' || doc.status === 'rejected' || doc.status === 'cancelled') {
      throw new AppError(ErrorCodes.CONFLICT, `Cannot cancel request in status ${doc.status}`)
    }

    const rates = await this.getRates()
    const paidAdvance = doc.advanceReceivedAt ? Number(doc.advanceAmount || 0) : 0
    const suggested = calculateRefundSuggestion({
      startDate: doc.trip.startDate,
      cancelDate: todayIST(),
      paidAmount: paidAdvance,
      rates,
    })

    const refundAmount =
      params.refundAmount !== undefined && Number.isFinite(params.refundAmount)
        ? Math.max(0, Math.round(params.refundAmount))
        : suggested.refundAmount

    let refundWalletCredited = false
    if (refundAmount > 0 && params.creditWallet !== false) {
      // Check if a registered user + wallet exists for this mobile number
      try {
        const userSnap = await db
          .collection('users')
          .where('mobile', '==', doc.customer.mobile)
          .limit(1)
          .get()
        const uid = !userSnap.empty ? userSnap.docs[0]!.id : null
        if (uid) {
          const walletSnap = await db.collection('wallets').doc(uid).get()
          if (walletSnap.exists) {
            await db.runTransaction(async (tx) => {
              const walletDoc = await WalletsRepository.getWalletDocInTx(tx, uid)
              WalletsRepository.creditInTx(
                tx,
                uid,
                refundAmount * 100,
                'REFUND',
                id,
                `Bus Hire refund for ${id}`,
                walletDoc
              )
            })
            refundWalletCredited = true
          }
        }
      } catch {
        // Optional wallet lookup skipped if user wallet unavailable
      }
    }

    const now = new Date().toISOString()
    const historyEntry: StatusHistoryEntry = {
      from: doc.status,
      to: 'cancelled',
      by: params.adminBy,
      at: now,
      note: `${reason}${refundAmount > 0 ? ` | Refund INR ${refundAmount}${refundWalletCredited ? ' (credited to wallet)' : ' (recorded)'}` : ''}`,
    }

    const nextDoc: HireRequestDoc = {
      ...doc,
      status: 'cancelled',
      cancellationReason: reason,
      refundAmount,
      refundWalletCredited,
      internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
      statusHistory: [...(doc.statusHistory || []), historyEntry],
      updatedAt: now,
    }

    const batch = db.batch()
    if (doc.assignedBusId) {
      const dates = getDatesInRange(doc.trip.startDate, doc.trip.returnDate || doc.trip.startDate)
      for (const date of dates) {
        batch.delete(db.collection('busBlocks').doc(`${doc.assignedBusId}_${date}`))
      }
    }
    batch.set(reqRef, nextDoc)
    firestoreMeter.recordWrite('hireRequests', `cancel_${id}`)
    await batch.commit()

    cachedDashboardStats = null
    return nextDoc
  }

  static async rescheduleRequest(
    id: string,
    params: {
      startDate: string
      startTime: string
      returnDate?: string | null
      internalNote?: string
      adminBy: string
      expectedUpdatedAt?: string
    }
  ): Promise<HireRequestDoc> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.startDate) || params.startDate < todayIST()) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Valid future/today start date required')
    }

    const db = getAdminDb()
    const reqRef = db.collection('hireRequests').doc(id)
    const snap = await reqRef.get()
    if (!snap.exists) {
      throw new AppError(ErrorCodes.NOT_FOUND, 'Hire request not found')
    }
    const doc = snap.data() as HireRequestDoc
    assertConcurrencyMatch(doc, params.expectedUpdatedAt)

    if (doc.status === 'completed' || doc.status === 'rejected' || doc.status === 'cancelled') {
      throw new AppError(ErrorCodes.CONFLICT, `Cannot reschedule request in status ${doc.status}`)
    }

    const nextReturnDate =
      doc.trip.tripType === 'roundTrip'
        ? params.returnDate || params.startDate
        : null
    if (nextReturnDate && nextReturnDate < params.startDate) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Return date must be on or after start date')
    }

    const oldDates = getDatesInRange(doc.trip.startDate, doc.trip.returnDate || doc.trip.startDate)
    const newDates = getDatesInRange(params.startDate, nextReturnDate || params.startDate)

    const avail = await checkFleetAvailability(params.startDate, nextReturnDate || params.startDate, {
      ignoreHireRequestId: id,
      requiredBusType: doc.busType,
    })

    if (doc.assignedBusId) {
      const assignedBusAvail = avail.buses.find((b) => b.bus.busId === doc.assignedBusId)
      if (!assignedBusAvail || !assignedBusAvail.available) {
        throw new AppError(
          ErrorCodes.CONFLICT,
          `Assigned bus ${doc.assignedBusNumber || doc.assignedBusId} is not available on the new dates`
        )
      }
      if (doc.assignedDriver?.mobile) {
        const drvOverlap = await this.checkDriverOverlap(doc.assignedDriver.mobile, newDates, id)
        if (drvOverlap.conflict) {
          throw new AppError(ErrorCodes.CONFLICT, drvOverlap.label || 'Assigned driver busy on new dates')
        }
      }
    } else if (!avail.availableBusTypes.includes(doc.busType)) {
      throw new AppError(
        ErrorCodes.CONFLICT,
        `No ${doc.busType}-seater bus is available on the rescheduled dates`
      )
    }

    const [rates, distanceDoc] = await Promise.all([
      this.getRates(),
      this.findDistance(doc.trip.pickup, doc.trip.drop),
    ])

    const estimate = calculateHireEstimate({
      pickupLocation: doc.trip.pickup,
      dropLocation: doc.trip.drop,
      tripType: doc.trip.tripType,
      startDate: params.startDate,
      returnDate: nextReturnDate,
      busType: doc.busType,
      ac: doc.ac,
      rates,
      distanceDoc,
    })

    const now = new Date().toISOString()
    const historyEntry: StatusHistoryEntry = {
      from: doc.status,
      to: doc.status,
      by: params.adminBy,
      at: now,
      note: `Rescheduled from ${doc.trip.startDate}${doc.trip.returnDate ? `..${doc.trip.returnDate}` : ''} to ${params.startDate}${nextReturnDate ? `..${nextReturnDate}` : ''}`,
    }

    const nextDoc: HireRequestDoc = {
      ...doc,
      trip: {
        ...doc.trip,
        startDate: params.startDate,
        startTime: params.startTime || doc.trip.startTime,
        returnDate: nextReturnDate,
      },
      estimate,
      internalNote: params.internalNote !== undefined ? params.internalNote : doc.internalNote,
      statusHistory: [...(doc.statusHistory || []), historyEntry],
      updatedAt: now,
    }

    const batch = db.batch()
    if (doc.assignedBusId) {
      const busId = doc.assignedBusId
      const busNum = doc.assignedBusNumber || HIRE_BUS_BY_ID[busId]?.busNumber || busId
      const newSet = new Set(newDates)
      for (const oldDate of oldDates) {
        if (!newSet.has(oldDate)) {
          batch.delete(db.collection('busBlocks').doc(`${busId}_${oldDate}`))
        }
      }
      for (const newDate of newDates) {
        const blockId = `${busId}_${newDate}`
        const blockDoc: BusBlockDoc = {
          id: blockId,
          busId,
          busNumber: busNum,
          date: newDate,
          type: 'hire',
          hireRequestId: id,
          assignedDriverName: doc.assignedDriver?.name || null,
          assignedDriverMobile: doc.assignedDriver?.mobile || null,
          createdBy: params.adminBy,
          createdAt: now,
        }
        batch.set(db.collection('busBlocks').doc(blockId), blockDoc)
      }
    }
    batch.set(reqRef, nextDoc)
    firestoreMeter.recordWrite('hireRequests', `reschedule_${id}`)
    await batch.commit()

    cachedDashboardStats = null
    return nextDoc
  }

  static async getCalendarMonth(month: string): Promise<{
    month: string
    dates: string[]
    buses: typeof HIRE_FLEET_BUSES
    blocks: BusBlockDoc[]
    routeConflicts: Record<string, Record<string, string[]>>
  }> {
    const cleanMonth = /^\d{4}-\d{2}$/.test(month) ? month : todayIST().slice(0, 7)
    const [yrStr, moStr] = cleanMonth.split('-')
    const year = Number(yrStr)
    const mon = Number(moStr)
    const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate()
    const dates = Array.from({ length: daysInMonth }, (_, i) => `${cleanMonth}-${String(i + 1).padStart(2, '0')}`)
    const startDate = dates[0]!
    const endDate = dates[dates.length - 1]!

    const db = getAdminDb()
    firestoreMeter.recordRead('busBlocks', `month_${cleanMonth}`)
    const [blocksSnap, routeMap] = await Promise.all([
      db
        .collection('busBlocks')
        .where('date', '>=', startDate)
        .where('date', '<=', endDate)
        .get(),
      getScheduledRouteConflictsByDate(dates),
    ])

    const blocks = blocksSnap.docs.map((d) => d.data() as BusBlockDoc)
    const routeConflicts: Record<string, Record<string, string[]>> = {}

    for (const date of dates) {
      const busMap = routeMap.get(date)
      if (!busMap) continue
      const byBus: Record<string, string[]> = {}
      for (const [busId, items] of busMap.entries()) {
        byBus[busId] = items.map((i) => i.label)
      }
      if (Object.keys(byBus).length > 0) {
        routeConflicts[date] = byBus
      }
    }

    return {
      month: cleanMonth,
      dates,
      buses: HIRE_FLEET_BUSES,
      blocks,
      routeConflicts,
    }
  }

  static async addManualBlock(params: {
    busId: string
    date: string
    reason: string
    adminBy: string
  }): Promise<BusBlockDoc> {
    const bus = HIRE_BUS_BY_ID[params.busId]
    if (!bus) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Unknown bus')
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Invalid date format')
    }
    const reason = String(params.reason || '').trim() || 'Maintenance / Manual block'
    const blockId = `${bus.busId}_${params.date}`
    const db = getAdminDb()
    const ref = db.collection('busBlocks').doc(blockId)
    const existing = await ref.get()
    if (existing.exists) {
      throw new AppError(ErrorCodes.CONFLICT, 'Date is already blocked for this bus')
    }

    const blockDoc: BusBlockDoc = {
      id: blockId,
      busId: bus.busId,
      busNumber: bus.busNumber,
      date: params.date,
      type: 'manual',
      hireRequestId: null,
      reason,
      createdBy: params.adminBy,
      createdAt: new Date().toISOString(),
    }
    firestoreMeter.recordWrite('busBlocks', blockId)
    await ref.create(blockDoc)
    return blockDoc
  }

  static async removeManualBlock(blockId: string): Promise<void> {
    const db = getAdminDb()
    const ref = db.collection('busBlocks').doc(blockId)
    const snap = await ref.get()
    if (!snap.exists) return
    const blk = snap.data() as BusBlockDoc
    if (blk.type !== 'manual') {
      throw new AppError(ErrorCodes.CONFLICT, 'Only manual blocks can be removed from calendar directly')
    }
    firestoreMeter.recordWrite('busBlocks', `del_${blockId}`)
    await ref.delete()
  }

  static async runRetentionCleanup(): Promise<{ deletedBlocks: number; deletedRequests: number }> {
    const db = getAdminDb()
    const today = todayIST()
    const cutoffDate = new Date()
    cutoffDate.setUTCMonth(cutoffDate.getUTCMonth() - 12)
    const cutoffIso = cutoffDate.toISOString()

    const [expiredBlocksSnap, oldClosedRequestsSnap] = await Promise.all([
      db.collection('busBlocks').where('date', '<', today).limit(200).get(),
      db
        .collection('hireRequests')
        .where('status', 'in', ['completed', 'rejected', 'cancelled'])
        .limit(200)
        .get(),
    ])

    const batch = db.batch()
    let deletedBlocks = 0
    for (const d of expiredBlocksSnap.docs) {
      batch.delete(d.ref)
      deletedBlocks += 1
    }

    let deletedRequests = 0
    for (const d of oldClosedRequestsSnap.docs) {
      const data = d.data() as HireRequestDoc
      const stamp = data.updatedAt || data.createdAt
      if (stamp && stamp < cutoffIso) {
        batch.delete(d.ref)
        deletedRequests += 1
      }
    }

    if (deletedBlocks + deletedRequests > 0) {
      await batch.commit()
      cachedDashboardStats = null
    }

    return { deletedBlocks, deletedRequests }
  }
}
