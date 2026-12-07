'use client'

import React, { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, X, XCircle } from 'lucide-react'

const REASON_PRESETS = [
  'Customer requested cancellation',
  'Counter clerical correction',
  'Medical / family emergency',
  'Bus timing adjustment',
]

interface TicketAuditDetail {
  ticketNo: string
  status: string
  travelDate?: string
  route?: { from?: string; to?: string }
  pickup?: { name?: string }
  drop?: { name?: string }
  passengers?: Array<{ seat: string; name: string; age: number; gender: string }>
  fare?: { totalPaise?: number }
  payment?: { method?: string }
}

export function AdminCancelModal({
  ticketNo,
  summaryLabel,
  onClose,
  onSuccess,
}: {
  ticketNo: string | null
  summaryLabel?: string
  onClose: () => void
  onSuccess: (message: string) => void
}) {
  const [reason, setReason] = useState('Customer requested cancellation')
  const [waiveFee, setWaiveFee] = useState(false)
  const [loadingAudit, setLoadingAudit] = useState(false)
  const [ticketDetail, setTicketDetail] = useState<TicketAuditDetail | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!ticketNo) return
    setReason('Customer requested cancellation')
    setWaiveFee(false)
    setError(null)
    setTicketDetail(null)

    let active = true
    setLoadingAudit(true)
    fetch(`/api/admin/tickets/${encodeURIComponent(ticketNo)}/cancellations`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) return null
        const json = await res.json()
        return (json?.ticket as TicketAuditDetail) || null
      })
      .then((doc) => {
        if (active && doc) setTicketDetail(doc)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingAudit(false)
      })

    return () => {
      active = false
    }
  }, [ticketNo])

  if (!ticketNo) return null

  const fareTotalInr = ticketDetail?.fare?.totalPaise
    ? Math.round(ticketDetail.fare.totalPaise / 100)
    : null

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanReason = reason.trim()
    if (!cleanReason) {
      setError('Please enter a cancellation reason.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/cancellations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketNo,
          reason: cleanReason,
          waiveFee,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || json?.error || 'Cancellation failed')
      }
      onSuccess(
        json.message ||
          `Ticket ${ticketNo} cancelled${waiveFee ? ' (100% Fee Waived)' : ''}.`
      )
      onClose()
    } catch (err: any) {
      setError(err?.message || 'Failed to cancel ticket')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/25 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Cancel Ticket ${ticketNo}`}
    >
      <div className="w-full max-w-lg rounded-3xl bg-white border border-gray-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-rose-50/70 border-b border-rose-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <XCircle size={18} />
            </span>
            <div>
              <h2 className="text-sm font-black text-gray-950 m-0">
                Admin Cancellation &amp; Fee-Waive Audit
              </h2>
              <p className="text-xs font-mono font-bold text-rose-800 m-0">{ticketNo}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close cancel modal"
            className="p-2 rounded-xl bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleConfirm} className="p-5 sm:p-6 space-y-4">
          {loadingAudit ? (
            <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3 text-xs font-bold text-gray-500 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Checking ticket details...
            </div>
          ) : ticketDetail ? (
            <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between font-extrabold text-gray-900">
                <span>
                  {ticketDetail.route?.from || 'Origin'} → {ticketDetail.route?.to || 'Dest'}
                </span>
                {fareTotalInr !== null && (
                  <span className="text-emerald-700">Paid ₹{fareTotalInr}</span>
                )}
              </div>
              <div className="text-gray-600 font-semibold">
                {ticketDetail.travelDate || ''} · {ticketDetail.pickup?.name || ''} →{' '}
                {ticketDetail.drop?.name || ''}
              </div>
              {ticketDetail.passengers && ticketDetail.passengers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ticketDetail.passengers.map((p) => (
                    <span
                      key={p.seat}
                      className="px-2 py-0.5 rounded-lg bg-white border border-gray-200 font-bold text-gray-800"
                    >
                      {p.seat}: {p.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : summaryLabel ? (
            <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3 text-xs font-bold text-gray-700">
              {summaryLabel}
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              htmlFor="admin-cancel-reason"
              className="block text-xs font-bold text-gray-700"
            >
              Cancellation Reason
            </label>
            <input
              id="admin-cancel-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason for cancellation..."
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-semibold text-gray-950 focus:outline-none focus:border-[#F8B018]"
            />
            <div className="flex flex-wrap gap-1.5">
              {REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    reason === preset
                      ? 'bg-amber-100 border-amber-300 text-amber-950'
                      : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={waiveFee}
              onChange={(e) => setWaiveFee(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[#F8B018] rounded"
            />
            <div className="text-xs">
              <div className="font-extrabold text-gray-950 flex items-center gap-1.5">
                <ShieldAlert size={13} className="text-amber-700" />
                <span>Waive Cancellation Fee (Full 100% Refund)</span>
              </div>
              <p className="text-gray-600 font-medium m-0 mt-0.5">
                Marks administrative refund override note with full fee waiver while immediately releasing all seats.
              </p>
            </div>
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800 flex items-center gap-1.5">
              <AlertTriangle size={14} /> <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              Keep Ticket
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <CheckCircle2 size={14} />
              )}
              <span>Confirm Cancel &amp; Release Seats</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
