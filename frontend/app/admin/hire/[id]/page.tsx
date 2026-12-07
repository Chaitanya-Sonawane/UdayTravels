'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bus,
  Calendar,
  CheckCircle2,
  Clock,
  IndianRupee,
  Loader2,
  Phone,
  RefreshCw,
  UserCheck,
  XCircle,
} from 'lucide-react'
import AdminHireShell from '@/components/admin/AdminHireShell'
import HireStatusBadge from '@/components/hire/HireStatusBadge'
import { DEFAULT_HIRE_DRIVERS } from '@/lib/hire/constants'
import { PAYMENT_MODES, type HirePaymentMode, type HireRequestDoc } from '@/lib/hire/schema'
import type { FleetAvailabilityResult } from '@/lib/hire/availability'
import { todayIST } from '@/lib/time/ist'

interface DetailResponse {
  request: HireRequestDoc
  availability: FleetAvailabilityResult
  suggestedRefund: {
    daysBefore: number
    refundPercent: number
    refundAmount: number
  }
}

export default function AdminHireRequestDetailPage() {
  const params = useParams<{ id: string }>()
  const requestId = params?.id || ''

  const [data, setData] = useState<DetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Editable admin pricing & notes
  const [finalPrice, setFinalPrice] = useState<string>('')
  const [advanceAmount, setAdvanceAmount] = useState<string>('')
  const [internalNote, setInternalNote] = useState<string>('')

  // Confirm advance
  const [paymentMode, setPaymentMode] = useState<HirePaymentMode>('UPI')

  // Bus & Driver assignment
  const [selectedBusId, setSelectedBusId] = useState<string>('')
  const [driverPreset, setDriverPreset] = useState<string>(DEFAULT_HIRE_DRIVERS[0]!.id)
  const [driverName, setDriverName] = useState<string>(DEFAULT_HIRE_DRIVERS[0]!.name)
  const [driverMobile, setDriverMobile] = useState<string>(DEFAULT_HIRE_DRIVERS[0]!.mobile)

  // Complete trip
  const [actualKm, setActualKm] = useState<string>('')
  const [collectedAmount, setCollectedAmount] = useState<string>('')

  // Confirmation dialogs: reject | cancel | reschedule
  const [confirmDialog, setConfirmDialog] = useState<'reject' | 'cancel' | 'reschedule' | null>(
    null
  )
  const [reasonInput, setReasonInput] = useState<string>('')
  const [refundInput, setRefundInput] = useState<string>('0')
  const [rescheduleStartDate, setRescheduleStartDate] = useState<string>('')
  const [rescheduleStartTime, setRescheduleStartTime] = useState<string>('')
  const [rescheduleReturnDate, setRescheduleReturnDate] = useState<string>('')

  const loadDetail = useCallback(async () => {
    if (!requestId) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/hire/requests/${encodeURIComponent(requestId)}`, {
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error?.message || 'Failed to load request details.')
        return
      }
      setData(json)
      const reqDoc = json.request as HireRequestDoc
      setFinalPrice(
        String(reqDoc.finalPrice ?? reqDoc.estimate?.amount ?? '')
      )
      setAdvanceAmount(
        String(reqDoc.advanceAmount ?? reqDoc.estimate?.suggestedAdvance ?? '')
      )
      setInternalNote(reqDoc.internalNote || '')
      setRefundInput(String(json.suggestedRefund?.refundAmount ?? 0))
      setRescheduleStartDate(reqDoc.trip.startDate)
      setRescheduleStartTime(reqDoc.trip.startTime)
      setRescheduleReturnDate(reqDoc.trip.returnDate || '')
      setCollectedAmount(String(reqDoc.finalPrice ?? ''))

      // Preselect first available bus matching >= reqDoc.busType
      const availBuses = (json.availability?.buses || []).filter(
        (b: any) => b.available && b.bus.capacity >= reqDoc.busType
      )
      if (availBuses.length > 0 && !selectedBusId) {
        const exact = availBuses.find((b: any) => b.bus.capacity === reqDoc.busType)
        setSelectedBusId((exact || availBuses[0]).bus.busId)
      }
    } catch (err: any) {
      setError(err?.message || 'Network error fetching request.')
    } finally {
      setLoading(false)
    }
  }, [requestId, selectedBusId])

  useEffect(() => {
    loadDetail()
  }, [loadDetail])

  const dispatchAction = async (action: string, payload: Record<string, any>) => {
    if (!data?.request) return
    setSubmitting(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      const res = await fetch(`/api/admin/hire/requests/${encodeURIComponent(requestId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action,
          expectedUpdatedAt: data.request.updatedAt,
          internalNote,
          ...payload,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setActionError(json?.error?.message || `Action "${action}" failed.`)
        return false
      }
      setConfirmDialog(null)
      setReasonInput('')
      setActionSuccess(`Action "${action}" saved successfully.`)
      await loadDetail()
      return true
    } catch (err: any) {
      setActionError(err?.message || 'Network error saving update.')
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const handleDriverPresetChange = (val: string) => {
    setDriverPreset(val)
    if (val === 'manual') {
      setDriverName('')
      setDriverMobile('')
      return
    }
    const found = DEFAULT_HIRE_DRIVERS.find((d) => d.id === val)
    if (found) {
      setDriverName(found.name)
      setDriverMobile(found.mobile)
    }
  }

  const req = data?.request
  const availability = data?.availability
  const isBeforeTerminal =
    req && req.status !== 'completed' && req.status !== 'rejected' && req.status !== 'cancelled'

  return (
    <AdminHireShell
      title={req ? `Hire Request ${req.id}` : 'Hire Request Detail'}
      subtitle={req ? `${req.customer.name} • ${req.trip.pickup} → ${req.trip.drop}` : undefined}
      headerActions={
        <button
          type="button"
          onClick={loadDetail}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8B018] hover:bg-[#ffbe2e] text-black text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-5">
        <div>
          <Link
            href="/admin/hire"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-gray-950"
          >
            <ArrowLeft size={14} />
            <span>Back to All Requests</span>
          </Link>
        </div>

        {loading && !req ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Loader2 size={28} className="animate-spin text-[#D97706]" />
            <span className="text-sm font-bold">Loading request details...</span>
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        ) : req ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left 7 Cols: Read-only Customer + Trip Info & Status History */}
            <div className="xl:col-span-7 space-y-5">
              {actionError && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-sm font-bold flex items-center gap-2">
                  <AlertCircle size={18} className="shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}
              {actionSuccess && (
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-center gap-2">
                  <CheckCircle2 size={18} className="shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
              )}

              {/* Read-Only Customer & Trip Overview */}
              <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-gray-100">
                  <div>
                    <div className="text-xs font-mono text-gray-500">{req.id}</div>
                    <h2 className="text-xl font-black text-gray-950">{req.customer.name}</h2>
                    <a
                      href={`tel:${req.customer.mobile}`}
                      className="inline-flex items-center gap-1.5 text-sm font-mono font-bold text-[#B45309] hover:underline mt-0.5"
                    >
                      <Phone size={14} />
                      +91 {req.customer.mobile}
                    </a>
                    <div className="text-[11px] text-gray-400 mt-1">
                      Customer name, phone &amp; itinerary are read-only (audit locked).
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <HireStatusBadge status={req.status} />
                    <span className="text-[11px] font-mono text-gray-400">
                      Updated {req.updatedAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                    <div className="text-gray-500 font-bold">Pickup &rarr; Drop</div>
                    <div className="text-sm font-black text-gray-900 mt-0.5">
                      {req.trip.pickup} &rarr; {req.trip.drop}
                    </div>
                    <div className="text-[11px] uppercase font-bold text-amber-700 mt-0.5">
                      {req.trip.tripType}
                      {req.trip.purpose ? ` • ${req.trip.purpose}` : ''}
                    </div>
                    {req.trip.viaStops && (
                      <div className="text-[11px] text-gray-600 mt-1">
                        <strong>Via stops:</strong> {req.trip.viaStops}
                      </div>
                    )}
                    {req.trip.pickupAddress && (
                      <div className="text-[11px] text-gray-600 mt-0.5">
                        <strong>Pickup point:</strong> {req.trip.pickupAddress}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                    <div className="text-gray-500 font-bold">Start &amp; Return Dates</div>
                    <div className="text-sm font-black text-gray-900 mt-0.5 flex items-center gap-1">
                      <Calendar size={13} className="text-gray-400" />
                      {req.trip.startDate}
                    </div>
                    <div className="text-[11px] text-gray-600 mt-0.5 flex items-center gap-1">
                      <Clock size={11} />
                      {req.trip.startTime}
                      {req.trip.returnDate
                        ? ` | Return: ${req.trip.returnDate}${req.trip.returnTime ? ` (${req.trip.returnTime})` : ''}`
                        : ''}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                    <div className="text-gray-500 font-bold">Coach &amp; Passengers</div>
                    <div className="text-sm font-black text-gray-900 mt-0.5">
                      {req.busType}-Seater ({req.ac ? 'AC' : 'Non-AC'})
                    </div>
                    <div className="text-[11px] text-gray-600 mt-0.5">
                      {req.trip.passengers} passengers requested
                    </div>
                    {req.amenities && req.amenities.length > 0 && (
                      <div className="text-[11px] text-gray-600 mt-1">
                        <strong>Extras:</strong> {req.amenities.join(', ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-amber-900">
                      System Estimate Breakdown
                    </div>
                    <div className="text-lg font-black text-gray-950">
                      {req.estimate?.label || 'Quote on request'}
                    </div>
                    {req.estimate?.available && (
                      <div className="text-[11px] text-amber-800 mt-0.5">
                        {req.estimate.days} day(s) &bull; {req.estimate.chargeableKm} billed km @ INR{' '}
                        {req.estimate.ratePerKm}/km + allowance
                      </div>
                    )}
                  </div>
                  {req.assignedBusNumber && (
                    <div className="px-3.5 py-2 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 text-xs">
                      <div className="font-extrabold">Assigned Bus: {req.assignedBusNumber}</div>
                      {req.assignedDriver && (
                        <div>
                          Driver: {req.assignedDriver.name} ({req.assignedDriver.mobile})
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {req.notes && (
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs">
                    <div className="font-extrabold text-gray-600 mb-1">Customer Notes</div>
                    <div className="text-gray-800">{req.notes}</div>
                  </div>
                )}

                {(req.cancellationReason || req.rejectionReason) && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                    <div className="font-extrabold">
                      {req.status === 'rejected' ? 'Rejection Reason' : 'Cancellation Reason'}:
                    </div>
                    <div>{req.rejectionReason || req.cancellationReason}</div>
                    {typeof req.refundAmount === 'number' && (
                      <div className="font-bold">
                        Refund Amount: INR {req.refundAmount.toLocaleString('en-IN')}{' '}
                        {req.refundWalletCredited
                          ? '(Credited to customer Uday Wallet)'
                          : '(Recorded for manual settlement — no customer wallet found)'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Append-only Status Audit History */}
              <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-3">
                <h3 className="text-sm font-black text-gray-900 uppercase tracking-wider">
                  Append-Only Status History
                </h3>
                <div className="space-y-2.5">
                  {(req.statusHistory || []).map((entry, idx) => (
                    <div
                      key={`${entry.at}_${idx}`}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-extrabold text-gray-900 uppercase">
                          {entry.from ? `${entry.from} -> ${entry.to}` : entry.to}
                        </span>
                        {entry.note && <div className="text-gray-600 mt-0.5">{entry.note}</div>}
                      </div>
                      <div className="text-right text-[11px] font-mono text-gray-400 shrink-0">
                        <div>{entry.by}</div>
                        <div>{entry.at.slice(0, 19).replace('T', ' ')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 5 Cols: Valid State Transition Controls */}
            <div className="xl:col-span-5 space-y-5">
              {/* Internal Note + Editable Quote Box */}
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs space-y-4">
                <h3 className="text-sm font-black text-gray-900">Admin Controls &amp; Actions</h3>

                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    Internal Admin Note
                  </label>
                  <textarea
                    rows={2}
                    value={internalNote}
                    onChange={(e) => setInternalNote(e.target.value)}
                    disabled={!isBeforeTerminal}
                    placeholder="Internal remarks, toll discussion, pickup coordinator..."
                    className="w-full px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 text-xs font-medium focus:outline-none focus:border-[#F8B018]"
                  />
                </div>

                {/* Action 1: requested -> quoted */}
                {req.status === 'requested' && (
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                    <div className="text-xs font-black uppercase text-amber-950">
                      Step 1: Send Final Quote
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Final Price (INR)
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={finalPrice}
                          onChange={(e) => setFinalPrice(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-black"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Advance Amount (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={advanceAmount}
                          onChange={(e) => setAdvanceAmount(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-black"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() =>
                          dispatchAction('quote', {
                            finalPrice: Number(finalPrice),
                            advanceAmount: Number(advanceAmount),
                          })
                        }
                        className="flex-1 py-2.5 rounded-xl bg-[#0B0F19] hover:bg-black text-[#F8B018] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        Approve Quote
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setReasonInput('')
                          setConfirmDialog('reject')
                        }}
                        className="px-4 py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 text-xs font-extrabold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* Action 2: quoted -> confirmed */}
                {req.status === 'quoted' && (
                  <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                    <div className="text-xs font-black uppercase text-blue-950">
                      Step 2: Confirm Advance Received
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Advance Paid (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={advanceAmount}
                          onChange={(e) => setAdvanceAmount(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-black"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Payment Mode
                        </label>
                        <select
                          value={paymentMode}
                          onChange={(e) => setPaymentMode(e.target.value as HirePaymentMode)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-bold"
                        >
                          {PAYMENT_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        dispatchAction('confirmAdvance', {
                          advanceAmount: Number(advanceAmount),
                          paymentMode,
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Mark Advance Received
                    </button>
                  </div>
                )}

                {/* Action 3: confirmed -> assigned */}
                {req.status === 'confirmed' && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-4">
                    <div className="text-xs font-black uppercase text-emerald-950 flex items-center gap-1.5">
                      <Bus size={14} />
                      <span>Step 3: Assign Bus &amp; Driver (Atomic Batch)</span>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-[11px] font-extrabold text-gray-700">
                        Select Available Fleet Bus (&ge; {req.busType}-Seater)
                      </label>
                      {(availability?.buses || [])
                        .filter((item) => item.bus.capacity >= req.busType)
                        .map((item) => {
                          const selected = selectedBusId === item.bus.busId
                          return (
                            <label
                              key={item.bus.busId}
                              className={`block p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                                !item.available
                                  ? 'bg-gray-100 border-gray-200 opacity-60 cursor-not-allowed'
                                  : selected
                                  ? 'bg-white border-emerald-600 ring-2 ring-emerald-500/20'
                                  : 'bg-white border-gray-200 hover:border-emerald-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name="assignBus"
                                    disabled={!item.available}
                                    checked={selected}
                                    onChange={() => setSelectedBusId(item.bus.busId)}
                                  />
                                  <span className="font-mono font-black text-gray-900">
                                    {item.bus.busNumber}
                                  </span>
                                  <span className="font-bold text-gray-600">
                                    ({item.bus.capacity}-Seater)
                                  </span>
                                </div>
                                {item.isLargerThanRequested && item.available && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                                    <AlertTriangle size={10} />
                                    Upgrade
                                  </span>
                                )}
                              </div>
                              {!item.available && item.conflicts[0] && (
                                <div className="text-[11px] text-rose-700 font-semibold mt-1 pl-5">
                                  Blocked on {item.blockedDates.join(', ')}: {item.conflicts[0].label}
                                </div>
                              )}
                            </label>
                          )
                        })}
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-emerald-200">
                      <label className="block text-[11px] font-extrabold text-gray-700">
                        <UserCheck size={12} className="inline mr-1" />
                        Assign Driver
                      </label>
                      <select
                        value={driverPreset}
                        onChange={(e) => handleDriverPresetChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-bold"
                      >
                        {DEFAULT_HIRE_DRIVERS.map((drv) => (
                          <option key={drv.id} value={drv.id}>
                            {drv.name} ({drv.mobile})
                          </option>
                        ))}
                        <option value="manual">+ Enter driver manually</option>
                      </select>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={driverName}
                          onChange={(e) => setDriverName(e.target.value)}
                          placeholder="Driver name"
                          className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-bold"
                        />
                        <input
                          type="tel"
                          value={driverMobile}
                          onChange={(e) =>
                            setDriverMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                          }
                          placeholder="10-digit mobile"
                          className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={submitting || !selectedBusId}
                      onClick={() =>
                        dispatchAction('assignBus', {
                          busId: selectedBusId,
                          driverName,
                          driverMobile,
                        })
                      }
                      className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Confirm Assignment &amp; Block Dates
                    </button>
                  </div>
                )}

                {/* Action 4: assigned -> completed */}
                {req.status === 'assigned' && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
                      <IndianRupee size={14} />
                      <span>Step 4: Mark Trip Completed</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Actual Km (Optional)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={actualKm}
                          onChange={(e) => setActualKm(e.target.value)}
                          placeholder="e.g. 420"
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Final Collected (INR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={collectedAmount}
                          onChange={(e) => setCollectedAmount(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm font-black"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        dispatchAction('complete', {
                          actualKm,
                          collectedAmount,
                        })
                      }
                      className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-black text-[#F8B018] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      Mark Trip Completed
                    </button>
                  </div>
                )}

                {/* Shared Actions before completed: Reschedule & Cancel */}
                {isBeforeTerminal && (
                  <div className="pt-3 border-t border-gray-100 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setConfirmDialog('reschedule')}
                      className="py-2.5 px-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-extrabold cursor-pointer"
                    >
                      Reschedule Dates
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setReasonInput('')
                        setRefundInput(String(data?.suggestedRefund?.refundAmount ?? 0))
                        setConfirmDialog('cancel')
                      }}
                      className="py-2.5 px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-800 text-xs font-extrabold cursor-pointer"
                    >
                      Cancel Request
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Confirmation Dialogs (Reject / Cancel / Reschedule) */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setConfirmDialog(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-gray-200 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-gray-900">
                {confirmDialog === 'reject'
                  ? 'Confirm Reject Request'
                  : confirmDialog === 'cancel'
                  ? 'Confirm Cancel Hire Request'
                  : 'Reschedule Trip Dates'}
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="p-1 text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <XCircle size={18} />
              </button>
            </div>

            {confirmDialog === 'reschedule' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    New Start Date
                  </label>
                  <input
                    type="date"
                    min={todayIST()}
                    value={rescheduleStartDate}
                    onChange={(e) => setRescheduleStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Departure Time
                  </label>
                  <input
                    type="time"
                    value={rescheduleStartTime}
                    onChange={(e) => setRescheduleStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                  />
                </div>
                {req?.trip.tripType === 'roundTrip' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      New Return Date
                    </label>
                    <input
                      type="date"
                      min={rescheduleStartDate || todayIST()}
                      value={rescheduleReturnDate}
                      onChange={(e) => setRescheduleReturnDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                    />
                  </div>
                )}
                <p className="text-[11px] text-amber-800 bg-amber-50 p-2.5 rounded-lg">
                  This re-checks fleet availability and moves existing busBlocks in a single batch.
                </p>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDialog(null)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs font-bold cursor-pointer"
                  >
                    Keep Current
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() =>
                      dispatchAction('reschedule', {
                        startDate: rescheduleStartDate,
                        startTime: rescheduleStartTime,
                        returnDate:
                          req?.trip.tripType === 'roundTrip' ? rescheduleReturnDate : null,
                      })
                    }
                    className="flex-1 py-2.5 rounded-xl bg-[#0B0F19] text-[#F8B018] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    Confirm Reschedule
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Reason (Required)
                  </label>
                  <textarea
                    rows={3}
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder="Enter reason for audit log..."
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm"
                  />
                </div>

                {confirmDialog === 'cancel' && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Refund Amount (INR) — Policy suggested {data?.suggestedRefund?.refundPercent ?? 0}% (
                      {data?.suggestedRefund?.daysBefore ?? 0}d before trip)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={refundInput}
                      onChange={(e) => setRefundInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-black"
                    />
                    <p className="text-[11px] text-gray-500 mt-1">
                      Any assigned bus dates will be unblocked immediately in the same batch.
                    </p>
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setConfirmDialog(null)}
                    className="flex-1 py-2.5 rounded-xl bg-gray-100 text-xs font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !reasonInput.trim()}
                    onClick={() =>
                      confirmDialog === 'reject'
                        ? dispatchAction('reject', { reason: reasonInput })
                        : dispatchAction('cancel', {
                            reason: reasonInput,
                            refundAmount: Number(refundInput || 0),
                          })
                    }
                    className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {confirmDialog === 'reject' ? 'Confirm Reject' : 'Confirm Cancel'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminHireShell>
  )
}
