'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  BusFront,
  Calendar,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react'
import { type CancellationAuditRecord } from '@/app/api/admin/cancellations/route'
import { type HireRequestDoc } from '@/lib/hire/schema'
import { AdminCancelModal } from '@/components/admin/AdminCancelModal'

type HireStatusFilter =
  | 'requested'
  | 'quoted'
  | 'confirmed'
  | 'assigned'
  | 'completed'
  | 'rejected_cancelled'

export type QuickDrawerMode = 'cancellations' | 'hire' | null

const HIRE_TABS: Array<{ id: HireStatusFilter; label: string }> = [
  { id: 'requested', label: 'New Requests' },
  { id: 'quoted', label: 'Quoted' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'completed', label: 'Completed' },
]

export function QuickOperationsDrawer({
  mode,
  onClose,
  onCountsChanged,
  onOpenFullHire,
}: {
  mode: QuickDrawerMode
  onClose: () => void
  onCountsChanged?: () => void
  onOpenFullHire?: () => void
}) {
  const [cancellations, setCancellations] = useState<CancellationAuditRecord[]>([])
  const [cancelTotals, setCancelTotals] = useState({
    count: 0,
    seats: 0,
    refunded: 0,
    pending: 0,
  })
  const [cancelOrigin, setCancelOrigin] = useState<'ALL' | 'WEBAPP' | 'MANUAL'>('ALL')
  const [cancelQuery, setCancelQuery] = useState('')
  const [overrideTicketInput, setOverrideTicketInput] = useState('')
  const [cancelModalTicket, setCancelModalTicket] = useState<string | null>(null)

  const [hireTab, setHireTab] = useState<HireStatusFilter>('requested')
  const [hireQuery, setHireQuery] = useState('')
  const [hireItems, setHireItems] = useState<HireRequestDoc[]>([])

  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  const loadCancellations = useCallback(async () => {
    setLoading(true)
    setFeedback(null)
    try {
      const res = await fetch(
        `/api/admin/cancellations?origin=${encodeURIComponent(cancelOrigin)}&q=${encodeURIComponent(
          cancelQuery
        )}`,
        { cache: 'no-store' }
      )
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load cancellations')
      setCancellations(Array.isArray(json.cancellations) ? json.cancellations : [])
      setCancelTotals({
        count: json.totalCancelledCount || 0,
        seats: json.totalSeatsCancelled || 0,
        refunded: json.totalRefunded || 0,
        pending: json.pendingRefundCount || 0,
      })
    } catch (err: any) {
      setFeedback(err?.message || 'Could not load cancellations')
    } finally {
      setLoading(false)
    }
  }, [cancelOrigin, cancelQuery])

  const loadHireRequests = useCallback(async () => {
    setLoading(true)
    setFeedback(null)
    try {
      const res = await fetch(
        `/api/admin/hire/requests?status=${encodeURIComponent(hireTab)}&search=${encodeURIComponent(
          hireQuery
        )}&limit=20`,
        { cache: 'no-store' }
      )
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load bus hire list')
      setHireItems(Array.isArray(json.items) ? json.items : [])
    } catch (err: any) {
      setFeedback(err?.message || 'Could not load bus hiring inquiries')
    } finally {
      setLoading(false)
    }
  }, [hireTab, hireQuery])

  useEffect(() => {
    if (mode === 'cancellations') loadCancellations()
    else if (mode === 'hire') loadHireRequests()
  }, [mode, loadCancellations, loadHireRequests])

  const handleQuickOverrideCancel = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTicket = overrideTicketInput.trim().toUpperCase()
    if (!cleanTicket) return
    setCancelModalTicket(cleanTicket)
  }

  if (!mode) return null

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-gray-900/20 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'cancellations' ? 'Cancellations List' : 'Bus Hiring Inquiries'}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-gray-200 flex flex-col">
        {/* Drawer Header (Light Mode) */}
        <div className="px-5 py-4 bg-amber-50/70 border-b border-amber-200 text-gray-950 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {mode === 'cancellations' ? (
              <span className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <XCircle size={17} />
              </span>
            ) : (
              <span className="w-8 h-8 rounded-xl bg-amber-200/70 text-amber-900 flex items-center justify-center shrink-0">
                <BusFront size={17} />
              </span>
            )}
            <div>
              <h2 className="text-sm font-black tracking-wide text-gray-950">
                {mode === 'cancellations' ? 'Ticket Cancellations & Refunds' : 'Bus Hiring List'}
              </h2>
              <p className="text-[11px] text-gray-600 font-medium">
                {mode === 'cancellations'
                  ? 'Live cancellation log, refund channel, and manual override cancel'
                  : 'Charter inquiries, quotations & scheduled hire trips'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={mode === 'cancellations' ? loadCancellations : loadHireRequests}
              className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 cursor-pointer"
              aria-label="Refresh list"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 cursor-pointer"
              aria-label="Close drawer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {feedback && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-900">
              {feedback}
            </div>
          )}

          {mode === 'cancellations' ? (
            <>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3">
                  <div className="text-[10px] font-extrabold text-gray-500 uppercase">Cancelled</div>
                  <div className="text-lg font-black text-gray-950">
                    {cancelTotals.count} ({cancelTotals.seats} seats)
                  </div>
                </div>
                <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
                  <div className="text-[10px] font-extrabold text-rose-700 uppercase">Refunded</div>
                  <div className="text-lg font-black text-rose-900">
                    ₹{cancelTotals.refunded.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
                  <div className="text-[10px] font-extrabold text-amber-800 uppercase">Pending</div>
                  <div className="text-lg font-black text-amber-950">{cancelTotals.pending}</div>
                </div>
              </div>

              <form
                onSubmit={handleQuickOverrideCancel}
                className="flex items-center gap-2 rounded-2xl bg-gray-50 border border-gray-200 p-2.5"
              >
                <input
                  type="text"
                  value={overrideTicketInput}
                  onChange={(e) => setOverrideTicketInput(e.target.value)}
                  placeholder="Enter Ticket PNR (e.g. UT-AP-XXXX) to cancel..."
                  className="flex-1 bg-white rounded-xl border border-gray-200 px-3 py-1.5 text-xs font-mono font-bold text-gray-900 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  disabled={!overrideTicketInput.trim()}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
                >
                  Cancel Ticket
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'WEBAPP', label: 'User Online' },
                    { id: 'MANUAL', label: 'Counter Override' },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setCancelOrigin(o.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                      cancelOrigin === o.id
                        ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                        : 'bg-gray-50 text-gray-700 border-gray-200'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
                <div className="relative flex-1 min-w-[160px]">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={cancelQuery}
                    onChange={(e) => setCancelQuery(e.target.value)}
                    placeholder="Search PNR, name, phone..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-gray-200 text-xs font-semibold"
                  />
                </div>
              </div>

              {loading && cancellations.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
                  <Loader2 size={15} className="animate-spin" /> Loading cancellations...
                </div>
              ) : cancellations.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-gray-500">
                  No cancellations found matching your filters.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {cancellations.map((c) => (
                    <div
                      key={c.ticketNo}
                      className="rounded-2xl border border-gray-200 p-3.5 text-xs space-y-1.5 hover:border-gray-300"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-black text-gray-950">{c.ticketNo}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            c.refundStatus === 'PROCESSED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.refundStatus === 'PENDING'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {c.refundStatus}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-bold text-gray-800">
                        <span>
                          {c.passengerName} ({c.seatNos.join(', ')})
                        </span>
                        {c.passengerMobile && (
                          <a
                            href={`tel:${c.passengerMobile}`}
                            className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                          >
                            <Phone size={11} /> {c.passengerMobile}
                          </a>
                        )}
                      </div>
                      <div className="text-gray-500 font-semibold">
                        {c.routeName} · {c.travelDate} ({c.departureTime})
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-gray-100 font-bold">
                        <span className="text-rose-700">
                          Refund ₹{c.netRefundAmount} · Fee ₹{c.cancellationFee}
                        </span>
                        <span className="text-[11px] text-gray-500">
                          {c.refundDestination} · {c.relativeTime}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              {onOpenFullHire && (
                <button
                  type="button"
                  onClick={onOpenFullHire}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 text-xs font-black cursor-pointer transition-colors"
                >
                  Open Interactive Bus Hiring Desk (Quote, Assign Bus, Calendar, Rates) →
                </button>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {HIRE_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHireTab(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                      hireTab === t.id
                        ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                        : 'bg-gray-50 text-gray-700 border-gray-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={hireQuery}
                  onChange={(e) => setHireQuery(e.target.value)}
                  placeholder="Search by 10-digit mobile or hire request ID..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold"
                />
              </div>

              {loading && hireItems.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
                  <Loader2 size={15} className="animate-spin" /> Loading bus hiring list...
                </div>
              ) : hireItems.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-gray-500">
                  No {hireTab} bus hiring requests right now.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {hireItems.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-2xl border border-gray-200 p-3.5 text-xs space-y-1.5 hover:border-gray-300"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-gray-950">{h.customer.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                          {h.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-gray-700 font-bold">
                        <span>
                          {h.trip.pickup} → {h.trip.drop}
                        </span>
                        <a
                          href={`tel:${h.customer.mobile}`}
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                        >
                          <Phone size={11} /> {h.customer.mobile}
                        </a>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={11} /> {h.trip.startDate}
                          {h.trip.returnDate ? ` → ${h.trip.returnDate}` : ''}
                        </span>
                        <span>{h.trip.passengers} Pax</span>
                        <span>
                          {h.busType}-Seater · {h.ac ? 'AC' : 'Non-AC'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-gray-100 font-bold">
                        <span className="text-emerald-700">
                          {h.finalPrice
                            ? `Final ₹${h.finalPrice.toLocaleString('en-IN')}`
                            : h.estimate?.amount
                            ? `Est. ₹${h.estimate.amount.toLocaleString('en-IN')}`
                            : 'Quote pending'}
                        </span>
                        {h.assignedBusNumber && (
                          <span className="text-[11px] text-gray-600">
                            Bus: {h.assignedBusNumber}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <AdminCancelModal
        ticketNo={cancelModalTicket}
        onClose={() => setCancelModalTicket(null)}
        onSuccess={async (msg) => {
          setOverrideTicketInput('')
          setFeedback(msg)
          await loadCancellations()
          onCountsChanged?.()
        }}
      />
    </div>
  )
}
