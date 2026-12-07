'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  BusFront,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react'
import type { HireRequestDoc } from '@/lib/hire/schema'

type HireWorkspaceTab = 'requests' | 'calendar' | 'rates'
type HireStatusFilter =
  | 'requested'
  | 'quoted'
  | 'confirmed'
  | 'assigned'
  | 'completed'
  | 'rejected_cancelled'

const STATUS_TABS: Array<{ id: HireStatusFilter; label: string }> = [
  { id: 'requested', label: 'New Requests' },
  { id: 'quoted', label: 'Quoted' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'completed', label: 'Completed' },
  { id: 'rejected_cancelled', label: 'Rejected / Cancelled' },
]

export function BusHiringSection({
  onBadgeRefresh,
}: {
  onBadgeRefresh?: () => void
}) {
  const [subTab, setSubTab] = useState<HireWorkspaceTab>('requests')
  const [statusFilter, setStatusFilter] = useState<HireStatusFilter>('requested')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [items, setItems] = useState<HireRequestDoc[]>([])
  const [loadingList, setLoadingList] = useState(true)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailReq, setDetailReq] = useState<HireRequestDoc | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [internalNote, setInternalNote] = useState('')
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250)
    return () => clearTimeout(t)
  }, [searchQuery])

  const loadRequests = useCallback(async () => {
    setLoadingList(true)
    try {
      const res = await fetch(
        `/api/admin/hire/requests?status=${encodeURIComponent(
          statusFilter
        )}&search=${encodeURIComponent(debouncedSearch)}&limit=30`,
        { cache: 'no-store' }
      )
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load hire requests')
      const list: HireRequestDoc[] = Array.isArray(json.items) ? json.items : []
      setItems(list)
      if (list.length > 0 && !list.some((r) => r.id === selectedId)) {
        setSelectedId(list[0]!.id)
      } else if (list.length === 0) {
        setSelectedId(null)
        setDetailReq(null)
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not load hire requests' })
    } finally {
      setLoadingList(false)
    }
  }, [statusFilter, debouncedSearch, selectedId])

  const loadDetail = useCallback(async (reqId: string) => {
    setLoadingDetail(true)
    try {
      const res = await fetch(`/api/admin/hire/requests/${encodeURIComponent(reqId)}`, {
        cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load hire detail')
      const doc = json.request as HireRequestDoc
      setDetailReq(doc)
      setInternalNote(doc.internalNote || '')
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to load request details' })
    } finally {
      setLoadingDetail(false)
    }
  }, [])

  useEffect(() => {
    loadRequests()
  }, [loadRequests])

  useEffect(() => {
    if (selectedId) loadDetail(selectedId)
  }, [selectedId, loadDetail])

  const runHireAction = async (action: string, payload: Record<string, unknown>) => {
    if (!detailReq) return
    setActionBusy(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/hire/requests/${encodeURIComponent(detailReq.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          internalNote: internalNote.trim() || undefined,
          ...payload,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || `Action ${action} failed`)
      setDetailReq(json.request)
      setFeedback({ type: 'ok', text: `Updated status → ${json.request.status}` })
      await loadRequests()
      onBadgeRefresh?.()
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Action failed' })
    } finally {
      setActionBusy(false)
    }
  }

  const handleRunCleanup = async () => {
    setActionBusy(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/admin/hire/cleanup', { method: 'POST' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || 'Cleanup failed')
      setFeedback({
        type: 'ok',
        text: `Cleanup finished (Archived/Deleted: ${json.deletedCount ?? json.cleanedCount ?? 0}).`,
      })
      await loadRequests()
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Cleanup failed' })
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-5">
      {/* Compact Header */}
      <section className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-700">
            <BusFront size={14} />
            <span>Section 5 · Interactive Bus Hiring Management Desk</span>
          </div>
          <h1 className="text-xl font-black text-gray-950 m-0 mt-0.5">
            Bus Hire Requests (Date, Timing, Name, From–To &amp; Description)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
            {(
              [
                { id: 'requests', label: 'Requests & Bookings' },
                { id: 'calendar', label: 'Fleet Calendar' },
                { id: 'rates', label: 'Rates & Distances' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                  subTab === t.id
                    ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={actionBusy}
            onClick={handleRunCleanup}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
          >
            <Trash2 size={12} />
            <span>Run Cleanup</span>
          </button>
        </div>
      </section>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {subTab === 'requests' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStatusFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-all ${
                    statusFilter === t.id
                      ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search mobile or name..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-gray-300 bg-white text-xs font-semibold"
                />
              </div>
              <button
                type="button"
                onClick={loadRequests}
                className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 cursor-pointer"
                aria-label="Refresh hire requests"
              >
                <RefreshCw size={14} className={loadingList ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Simple Request List */}
            <div className="lg:col-span-5 space-y-2.5">
              {loadingList && items.length === 0 ? (
                <div className="rounded-3xl bg-white border border-gray-200 p-8 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
                  <Loader2 size={15} className="animate-spin" /> Loading bus hire requests...
                </div>
              ) : items.length === 0 ? (
                <div className="rounded-3xl bg-white border border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
                  No bus hire requests in &ldquo;{statusFilter.replace('_', ' / ')}&rdquo;.
                </div>
              ) : (
                items.map((h) => {
                  const selected = selectedId === h.id
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setSelectedId(h.id)}
                      className={`w-full text-left rounded-2xl border p-4 space-y-1.5 transition-all cursor-pointer ${
                        selected
                          ? 'bg-amber-50/50 border-[#F8B018] ring-2 ring-[#F8B018]/30'
                          : 'bg-white border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-sm text-gray-950">{h.customer.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 text-[10px] font-extrabold uppercase">
                          {h.status}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-gray-800">
                        {h.trip.pickup} → {h.trip.drop}
                      </div>
                      <div className="text-[11px] font-semibold text-gray-500 flex items-center gap-3">
                        <span>{h.trip.startDate} · {h.trip.startTime}</span>
                        <span>{h.customer.mobile}</span>
                      </div>
                      {h.notes && (
                        <p className="text-xs text-gray-700 m-0 pt-1 border-t border-gray-100 line-clamp-2">
                          {h.notes}
                        </p>
                      )}
                    </button>
                  )
                })
              )}
            </div>

            {/* Clean Detail Card: Name, Mobile, From-To, Date/Timing & Description Box */}
            <div className="lg:col-span-7 rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
              {!selectedId ? (
                <div className="py-12 text-center text-xs font-bold text-gray-500">
                  Select any bus hire request on the left to view full details.
                </div>
              ) : loadingDetail || !detailReq ? (
                <div className="py-12 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
                  <Loader2 size={16} className="animate-spin" /> Loading details...
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-gray-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-black text-gray-950 m-0">
                          {detailReq.customer.name}
                        </h2>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-950 text-[11px] font-extrabold uppercase">
                          {detailReq.status}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-gray-500 mt-0.5">{detailReq.id}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${detailReq.customer.mobile}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold hover:bg-blue-100"
                      >
                        <Phone size={12} /> {detailReq.customer.mobile}
                      </a>
                      <a
                        href={`https://wa.me/91${detailReq.customer.mobile.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
                          `Hello ${detailReq.customer.name}, regarding your Uday Travels bus hire (${detailReq.trip.pickup} → ${detailReq.trip.drop} on ${detailReq.trip.startDate} at ${detailReq.trip.startTime}).`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100"
                      >
                        <MessageCircle size={12} /> WhatsApp
                      </a>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 space-y-1">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">From → To</div>
                      <div className="font-black text-gray-950 flex items-center gap-1.5 text-sm">
                        <MapPin size={14} className="text-amber-600 shrink-0" />
                        <span>{detailReq.trip.pickup} → {detailReq.trip.drop}</span>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 space-y-1">
                      <div className="text-[10px] font-extrabold uppercase text-gray-500">Date &amp; Timing</div>
                      <div className="font-black text-gray-950 flex items-center gap-1.5 text-sm">
                        <Calendar size={14} className="text-amber-600 shrink-0" />
                        <span>{detailReq.trip.startDate}</span>
                        <Clock size={14} className="text-amber-600 ml-1 shrink-0" />
                        <span>{detailReq.trip.startTime}</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-amber-50/50 border border-amber-200 p-4 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase text-amber-800">
                      Customer Description Box
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-gray-900 m-0 whitespace-pre-wrap">
                      {detailReq.notes || 'No description provided.'}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="hire-internal-note"
                      className="block text-xs font-bold text-gray-700 mb-1"
                    >
                      Admin Note (Optional)
                    </label>
                    <input
                      id="hire-internal-note"
                      type="text"
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                      placeholder="Add short note or quote details..."
                      className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-medium"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {(detailReq.status === 'requested' || detailReq.status === 'quoted') && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runHireAction(detailReq.status === 'requested' ? 'quote' : 'confirmAdvance', {
                            ...(detailReq.status === 'requested'
                              ? { finalPrice: detailReq.finalPrice || 5000, advanceAmount: 0 }
                              : { advanceAmount: 0, paymentMode: 'cash' }),
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 text-xs font-black cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        <span>{detailReq.status === 'requested' ? 'Mark Reviewed / Quoted' : 'Confirm Hire'}</span>
                      </button>
                    )}

                    {(detailReq.status === 'confirmed' || detailReq.status === 'assigned') && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => runHireAction('complete', { collectedAmount: detailReq.finalPrice || 5000 })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        <span>Mark Completed</span>
                      </button>
                    )}

                    {detailReq.status !== 'rejected' &&
                      detailReq.status !== 'cancelled' &&
                      detailReq.status !== 'completed' && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            runHireAction('reject', {
                              reason: internalNote.trim() || 'Bus unavailable for requested timing',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold cursor-pointer"
                        >
                          <XCircle size={13} />
                          <span>Reject Request</span>
                        </button>
                      )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white border border-gray-200 p-6 text-xs font-semibold text-gray-600 flex items-center justify-between gap-4">
          <span>
            Manage all bus hire inquiries directly in <strong>Requests &amp; Bookings</strong> using Name, From → To, Date &amp; Timing, and Description.
          </span>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className="px-4 py-2 rounded-xl bg-[#F8B018] text-gray-950 font-black cursor-pointer"
          >
            Back to Requests
          </button>
        </div>
      )}
    </div>
  )
}
