'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  Archive,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  History,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Ticket as TicketIcon,
  Trash2,
  XCircle,
} from 'lucide-react'
import { type RouteId } from '@/lib/config/routes'
import type {
  BookedHistoryItem,
  CancelledHistoryItem,
  PassengerHistoryPayload,
} from '@/lib/admin/passenger-history'
import { AdminCancelModal } from '@/components/admin/AdminCancelModal'
import {
  EditTicketDetailsModal,
  type EditableTicketPayload,
} from '@/components/admin/EditTicketDetailsModal'
import { shareTicketPdfToWhatsApp } from '@/lib/client/whatsapp-share'

type HistoryViewMode = 'SPLIT' | 'BOOKED' | 'CANCELLED'
type RouteFilter = 'ALL' | RouteId

export function PassengerHistorySection({
  onCancelled,
}: {
  onCancelled?: () => void
}) {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [routeFilter, setRouteFilter] = useState<RouteFilter>('ALL')
  const [dateFilter, setDateFilter] = useState<string>('')
  const [viewMode, setViewMode] = useState<HistoryViewMode>('SPLIT')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<PassengerHistoryPayload | null>(null)
  const [cancelTarget, setCancelTarget] = useState<BookedHistoryItem | null>(null)
  const [editTarget, setEditTarget] = useState<EditableTicketPayload | null>(null)
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [expandedSummaryKey, setExpandedSummaryKey] = useState<string | null>(null)
  const [retainDays, setRetainDays] = useState<number>(7)
  const [cleanupBusy, setCleanupBusy] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      if (debouncedQuery) qs.set('q', debouncedQuery)
      qs.set('route', routeFilter)
      qs.set('date', dateFilter || 'ALL')
      qs.set('limit', '100')

      const res = await fetch(`/api/admin/passenger-history?${qs.toString()}`, {
        cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || 'Failed to load passenger history')
      }
      setData(json as PassengerHistoryPayload)
      if (json?.retention?.retainDays) {
        setRetainDays(Number(json.retention.retainDays))
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load booking and cancellation history')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, routeFilter, dateFilter])

  useEffect(() => {
    loadHistory()
  }, [loadHistory])

  const handleOpenCancelModal = (item: BookedHistoryItem) => {
    setActionMsg(null)
    setCancelTarget(item)
  }

  const handleRunCleanup = async () => {
    setCleanupBusy(true)
    setActionMsg(null)
    try {
      const res = await fetch('/api/admin/tickets/cleanup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ retainDays, runCleanup: true }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Cleanup failed')
      }
      setActionMsg({ type: 'ok', text: json.message || 'Old bookings summarized & cleaned.' })
      await loadHistory()
    } catch (err: any) {
      setActionMsg({ type: 'err', text: err?.message || 'Could not run retention cleanup.' })
    } finally {
      setCleanupBusy(false)
    }
  }

  const dailySummaries = data?.dailySummaries || []
  const bookedList: BookedHistoryItem[] = data?.booked || []
  const cancelledList: CancelledHistoryItem[] = data?.cancelled || []

  const isSearchingOrExpanded =
    Boolean(debouncedQuery) || expandedSummaryKey !== null
  const scopedBookedList: BookedHistoryItem[] =
    !debouncedQuery && expandedSummaryKey
      ? bookedList.filter((b) => `${b.travelDate}_${b.routeId}` === expandedSummaryKey)
      : bookedList
  const summary = data?.summary || {
    bookedTicketCount: 0,
    bookedSeatCount: 0,
    bookedAmountInr: 0,
    cancelledTicketCount: 0,
    cancelledSeatCount: 0,
    refundedAmountInr: 0,
    cancellationFeeKeptInr: 0,
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* Search & Filter Header */}
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-gray-950 m-0">
              Booked &amp; Cancellation History (Two Separate Lists)
            </h1>
          </div>

          <button
            type="button"
            onClick={loadHistory}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 text-xs font-extrabold cursor-pointer transition-colors"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Search + Route + Date + Two-List Layout Toggle */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-gray-100 items-center">
          <div className="md:col-span-5 relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              aria-label="Search passenger name, mobile, or PNR"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search passenger mobile, name, or PNR..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-semibold text-gray-950 focus:outline-none focus:border-[#F8B018] focus:bg-white"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter history by route"
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value as RouteFilter)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
            >
              <option value="ALL">All Routes</option>
              <option value="AHM_PUN">Ahilyanagar → Pune</option>
              <option value="PUN_AHM">Pune → Ahilyanagar</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <label className="relative flex-1 flex items-center h-10 px-2.5 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-bold text-gray-900">
              <Calendar size={13} className="text-amber-600 shrink-0 mr-1.5" />
              <input
                type="date"
                aria-label="Filter history by travel date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-full bg-transparent text-xs font-mono font-bold text-gray-900 focus:outline-none"
              />
            </label>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-[11px] font-bold text-gray-500 hover:text-gray-900 underline cursor-pointer"
              >
                All
              </button>
            )}
          </div>

          <div className="md:col-span-2 flex items-center justify-end">
            <div
              role="group"
              aria-label="Separate list display mode"
              className="inline-flex items-center gap-1 bg-gray-100 p-1 rounded-xl w-full justify-between"
            >
              {(
                [
                  { id: 'SPLIT', label: 'Both' },
                  { id: 'BOOKED', label: 'Booked' },
                  { id: 'CANCELLED', label: 'Cancelled' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${
                    viewMode === m.id
                      ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-950'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Retention & Auto-Summarize Strip (Do Not Save Old Individual Tickets Forever) */}
        <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-950">
            <Archive size={14} className="text-amber-700 shrink-0" />
            <span>
              <strong>Smart Retention:</strong> Keep individual tickets for recent{' '}
              <select
                aria-label="Retention days"
                value={retainDays}
                onChange={(e) => setRetainDays(Number(e.target.value))}
                className="mx-1 px-2 py-0.5 rounded-lg border border-amber-300 bg-white font-black text-gray-950"
              >
                <option value={3}>3 days</option>
                <option value={7}>7 days</option>
                <option value={15}>15 days</option>
                <option value={30}>30 days</option>
              </select>
              — older trips are condensed into Daily Route Summaries &amp; individual records deleted.
            </span>
          </div>
          <button
            type="button"
            disabled={cleanupBusy}
            onClick={handleRunCleanup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white font-bold text-[11px] cursor-pointer disabled:opacity-60"
          >
            {cleanupBusy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
            <span>Summarize &amp; Clean Old Bookings</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {actionMsg && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between border ${
            actionMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{actionMsg.text}</span>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            className="underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 2 Summary Cards: Booked vs Cancelled Totals */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-emerald-200 p-5 shadow-xs flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              <CheckCircle2 size={14} />
              <span>Booked History Total</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-gray-950">
              {summary.bookedTicketCount} Ticket{summary.bookedTicketCount === 1 ? '' : 's'}{' '}
              <span className="text-sm font-bold text-gray-500">
                ({summary.bookedSeatCount} seat{summary.bookedSeatCount === 1 ? '' : 's'})
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-bold uppercase text-gray-400">Collected</div>
            <div className="text-xl font-black text-emerald-700">
              ₹{summary.bookedAmountInr.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-rose-200 p-5 shadow-xs flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-rose-700">
              <XCircle size={14} />
              <span>Cancellation History Total</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-gray-950">
              {summary.cancelledTicketCount} Ticket
              {summary.cancelledTicketCount === 1 ? '' : 's'}{' '}
              <span className="text-sm font-bold text-gray-500">
                ({summary.cancelledSeatCount} seat{summary.cancelledSeatCount === 1 ? '' : 's'})
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] font-bold uppercase text-gray-400">Net Refunded</div>
            <div className="text-xl font-black text-rose-700">
              ₹{summary.refundedAmountInr.toLocaleString('en-IN')}
            </div>
            <div className="text-[11px] font-semibold text-gray-500">
              Fee kept: ₹{summary.cancellationFeeKeptInr.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </section>

      {/* TWO COMPLETELY SEPARATE LIST PANELS */}
      <div
        className={`grid gap-6 items-start ${
          viewMode === 'SPLIT' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* LIST 1: BOOKED TICKETS HISTORY */}
        {viewMode !== 'CANCELLED' && (
          <section
            aria-label="Booked Tickets History"
            className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <TicketIcon size={16} />
                </span>
                <div>
                  <h2 className="text-base font-black text-gray-950 m-0">
                    Booked Tickets History
                  </h2>
                  <p className="text-xs text-gray-500 m-0">
                    {isSearchingOrExpanded
                      ? 'Matching bookings for your search or selected route day'
                      : 'No full booking list by default — shows daily route totals; search above to look up a passenger'}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
                {isSearchingOrExpanded ? scopedBookedList.length : dailySummaries.length}
              </span>
            </div>

            {loading && bookedList.length === 0 && dailySummaries.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
                <Loader2 size={15} className="animate-spin" /> Loading booked summary...
              </div>
            ) : !isSearchingOrExpanded ? (
              dailySummaries.length === 0 ? (
                <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
                  No route bookings or archived daily totals found. Search above or select another date.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {dailySummaries.map((row) => (
                    <div
                      key={row.key}
                      className="rounded-2xl border border-gray-200 bg-gray-50/50 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-amber-300 transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black text-gray-950">
                            {row.travelDate}
                          </span>
                          <span className="text-xs font-bold text-gray-800">
                            {row.routeName}
                          </span>
                          {row.isArchived && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                              Archived Summary
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-semibold text-gray-600">
                          Booked: <strong className="text-emerald-700">{row.bookedSeats} seats</strong> (₹{row.collectedInr.toLocaleString('en-IN')}) · Cancelled:{' '}
                          <strong className="text-rose-700">{row.cancelledSeats} seats</strong> (Refund ₹{row.refundedInr.toLocaleString('en-IN')} · Fee ₹{row.feeKeptInr.toLocaleString('en-IN')})
                        </div>
                      </div>

                      {!row.isArchived && row.bookedTickets > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedSummaryKey(row.key)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-amber-50 text-[11px] font-bold text-gray-800 cursor-pointer"
                        >
                          <span>View {row.bookedTickets} Ticket{row.bookedTickets === 1 ? '' : 's'}</span>
                          <ChevronRight size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : scopedBookedList.length === 0 ? (
              <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
                No booked tickets found matching your search or filter.
              </div>
            ) : (
              <div className="space-y-3">
                {expandedSummaryKey && !debouncedQuery && (
                  <button
                    type="button"
                    onClick={() => setExpandedSummaryKey(null)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 hover:underline cursor-pointer"
                  >
                    <ChevronDown size={13} className="rotate-90" />
                    <span>Back to Daily Route Summaries</span>
                  </button>
                )}
                {scopedBookedList.map((b) => (
                    <article
                      key={`booked_${b.ticketNo}`}
                      className="rounded-2xl border border-gray-200 bg-gray-50/40 p-4 space-y-2.5 hover:border-emerald-300 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <a
                            href={
                              b.contactMobile
                                ? `/ticket/${encodeURIComponent(b.ticketNo)}?mobile=${encodeURIComponent(b.contactMobile)}`
                                : `/ticket/${encodeURIComponent(b.ticketNo)}`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-xs font-black text-gray-950 hover:text-amber-700 underline"
                          >
                            {b.ticketNo}
                          </a>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                            {b.isPartiallyCancelled ? 'CONFIRMED (PARTIAL)' : b.status}
                          </span>
                        </div>
                        <span className="text-sm font-black text-gray-950">
                          ₹{b.farePaidInr.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-gray-800">
                          {b.routeName} · {b.travelDate} ({b.departureTime})
                        </span>
                        <span className="font-mono text-[11px] font-bold text-gray-500">
                          {b.busNumber}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {b.passengers.map((p, idx) => (
                          <span
                            key={`${b.ticketNo}_${p.seat}_${idx}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-xs font-bold text-gray-900"
                          >
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 font-mono text-[10px] font-black">
                              {p.seat}
                            </span>
                            <span>
                              {p.name} ({p.age}
                              {p.gender === 'female' ? 'F' : 'M'})
                            </span>
                          </span>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-gray-600 pt-1 border-t border-gray-200/70">
                        <div>
                          <span>
                            {b.pickupStop} → {b.dropStop}
                          </span>
                          <span className="block text-gray-400">
                            {b.bookingChannel} ({b.paymentMethod}) · Booked {b.bookedAtFormatted}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {b.contactMobile && (
                            <a
                              href={`tel:${b.contactMobile}`}
                              className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline"
                            >
                              <Phone size={11} /> {b.contactMobile}
                            </a>
                          )}
                          <a
                            href={
                              b.contactMobile
                                ? `/api/tickets/${encodeURIComponent(b.ticketNo)}/pdf?mobile=${encodeURIComponent(b.contactMobile)}`
                                : `/api/tickets/${encodeURIComponent(b.ticketNo)}/pdf`
                            }
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-gray-200 text-gray-800 font-bold hover:bg-gray-100"
                          >
                            <Download size={11} /> PDF
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              void shareTicketPdfToWhatsApp({
                                ticketNo: b.ticketNo,
                                contactMobile: b.contactMobile,
                                routeName: b.routeName,
                                travelDate: b.travelDate,
                                departureTime: b.departureTime,
                                pickupStop: b.pickupStop,
                                dropStop: b.dropStop,
                                seats: b.passengers.map((p) => p.seat),
                                passengerNames: b.passengers.map((p) => p.name),
                                totalInr: b.farePaidInr,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold hover:bg-emerald-100 cursor-pointer"
                          >
                            <MessageCircle size={11} /> WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditTarget({
                                ticketNo: b.ticketNo,
                                contactMobile: b.contactMobile || '',
                                pickupName: b.pickupStop || '',
                                dropName: b.dropStop || '',
                                passengers: b.passengers.map((p) => ({
                                  seat: p.seat,
                                  name: p.name,
                                  age: p.age,
                                  gender: p.gender === 'female' ? 'female' : 'male',
                                })),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold hover:bg-indigo-100 cursor-pointer"
                          >
                            <Pencil size={11} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenCancelModal(b)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
                          >
                            <XCircle size={11} />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </div>
                    </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* LIST 2: CANCELLATION LIST HISTORY */}
        {viewMode !== 'BOOKED' && (
          <section
            aria-label="Cancellation List History"
            className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <XCircle size={16} />
                </span>
                <div>
                  <h2 className="text-base font-black text-gray-950 m-0">
                    Cancellation List History
                  </h2>
                  <p className="text-xs text-gray-500 m-0">
                    Cancelled tickets, released seats &amp; refund status
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-extrabold">
                {cancelledList.length}
              </span>
            </div>

            {loading && cancelledList.length === 0 ? (
              <div className="py-10 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
                <Loader2 size={15} className="animate-spin" /> Loading cancellation history...
              </div>
            ) : cancelledList.length === 0 ? (
              <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
                No cancelled tickets found matching your filter.
              </div>
            ) : (
              <div className="space-y-3">
                {cancelledList.map((c) => (
                  <article
                    key={`cancelled_${c.ticketNo}`}
                    className="rounded-2xl border border-rose-200/70 bg-rose-50/25 p-4 space-y-2.5 hover:border-rose-300 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black text-gray-950">
                          {c.ticketNo}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            c.refundStatus === 'PROCESSED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.refundStatus === 'PENDING'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          Refund {c.refundStatus}
                        </span>
                        {c.isPartialCancellation && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-bold">
                            Partial Cancel
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-black text-rose-700">
                        Refund ₹{c.netRefundInr.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-gray-800">
                        {c.routeName} · {c.travelDate} ({c.departureTime})
                      </span>
                      <span className="text-[11px] font-bold text-gray-500">
                        {c.cancellationOrigin === 'MANUAL_ADMIN_OVERRIDE'
                          ? 'Counter / Admin Override'
                          : 'Web App Self-Service'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {c.passengers.map((p, idx) => (
                        <span
                          key={`${c.ticketNo}_c_${p.seat}_${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-bold text-gray-900"
                        >
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-mono text-[10px] font-black">
                            {p.seat}
                          </span>
                          <span>{p.name}</span>
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-gray-600 pt-1 border-t border-rose-200/60">
                      <div>
                        <span>
                          Paid ₹{c.farePaidInr} · Fee Kept ₹{c.cancellationFeeInr} ·{' '}
                          {c.refundDestination}
                        </span>
                        <span className="block text-gray-500">
                          Cancelled {c.cancelledAtFormatted} · {c.cancellationReason}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {c.contactMobile && (
                          <a
                            href={`tel:${c.contactMobile}`}
                            className="inline-flex items-center gap-1 text-blue-700 font-bold hover:underline"
                          >
                            <Phone size={11} /> {c.contactMobile}
                          </a>
                        )}
                        <a
                          href={
                            c.contactMobile
                              ? `/ticket/${encodeURIComponent(c.ticketNo)}?mobile=${encodeURIComponent(c.contactMobile)}`
                              : `/ticket/${encodeURIComponent(c.ticketNo)}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-gray-800 font-bold hover:bg-gray-100"
                        >
                          View
                        </a>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      <AdminCancelModal
        ticketNo={cancelTarget?.ticketNo || null}
        summaryLabel={
          cancelTarget
            ? `${cancelTarget.routeName} · ${cancelTarget.travelDate} · Seats: ${cancelTarget.seatNos.join(', ')}`
            : undefined
        }
        onClose={() => setCancelTarget(null)}
        onSuccess={async (msg) => {
          setActionMsg({ type: 'ok', text: msg })
          await loadHistory()
          onCancelled?.()
        }}
      />

      {editTarget && (
        <EditTicketDetailsModal
          key={editTarget.ticketNo}
          mode="admin"
          ticket={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={async () => {
            const tNo = editTarget.ticketNo
            setEditTarget(null)
            setActionMsg({ type: 'ok', text: `Updated ticket ${tNo} details.` })
            await loadHistory()
          }}
        />
      )}
    </div>
  )
}
