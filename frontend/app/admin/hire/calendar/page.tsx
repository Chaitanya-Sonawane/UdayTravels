'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Bus,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import AdminHireShell from '@/components/admin/AdminHireShell'
import { todayIST } from '@/lib/time/ist'
import type { HireFleetBus } from '@/lib/hire/constants'
import type { BusBlockDoc } from '@/lib/hire/schema'

interface CalendarPayload {
  month: string
  dates: string[]
  buses: HireFleetBus[]
  blocks: BusBlockDoc[]
  routeConflicts: Record<string, Record<string, string[]>>
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, m! - 1 + delta, 1))
  return dt.toISOString().slice(0, 7)
}

export default function AdminHireCalendarPage() {
  const router = useRouter()
  const [month, setMonth] = useState(() => todayIST().slice(0, 7))
  const [data, setData] = useState<CalendarPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Manual block modal state
  const [modalCell, setModalCell] = useState<{
    bus: HireFleetBus
    date: string
    block?: BusBlockDoc
  } | null>(null)
  const [manualReason, setManualReason] = useState('Scheduled Maintenance')
  const [savingBlock, setSavingBlock] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const loadMonth = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/hire/calendar?month=${month}`, {
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error?.message || 'Failed to load fleet calendar.')
        return
      }
      setData(json)
    } catch (err: any) {
      setError(err?.message || 'Network error loading calendar.')
    } finally {
      setLoading(false)
    }
  }, [month])

  useEffect(() => {
    loadMonth()
  }, [loadMonth])

  const blockMap = useMemo(() => {
    const map = new Map<string, BusBlockDoc>()
    for (const blk of data?.blocks || []) {
      map.set(`${blk.busId}_${blk.date}`, blk)
    }
    return map
  }, [data])

  const handleAddManualBlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalCell) return
    setSavingBlock(true)
    setModalError(null)
    try {
      const res = await fetch('/api/admin/hire/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          busId: modalCell.bus.busId,
          date: modalCell.date,
          reason: manualReason,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setModalError(json?.error?.message || 'Could not block date.')
        return
      }
      setModalCell(null)
      await loadMonth()
    } catch {
      setModalError('Network error saving manual block.')
    } finally {
      setSavingBlock(false)
    }
  }

  const handleRemoveManualBlock = async (blockId: string) => {
    setSavingBlock(true)
    setModalError(null)
    try {
      const res = await fetch(`/api/admin/hire/calendar?blockId=${encodeURIComponent(blockId)}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) {
        setModalError(json?.error?.message || 'Could not remove manual block.')
        return
      }
      setModalCell(null)
      await loadMonth()
    } catch {
      setModalError('Network error removing manual block.')
    } finally {
      setSavingBlock(false)
    }
  }

  return (
    <AdminHireShell
      title="Hire Fleet Calendar"
      subtitle="Single monthly range query on busBlocks + live daily route trips overlay"
      headerActions={
        <button
          type="button"
          onClick={loadMonth}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8B018] hover:bg-[#ffbe2e] text-black text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Month Switcher & Legend */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-black"
            />
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-[#F8B018] border border-amber-600" />
              Assigned Hire
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-sky-200 border border-sky-400" />
              Daily Route Trip
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-rose-200 border border-rose-400" />
              Manual Block
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-emerald-50 border border-emerald-200" />
              Free (Click to block)
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {loading || !data ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Loader2 size={28} className="animate-spin text-[#D97706]" />
            <span className="text-sm font-bold">Loading {month} schedule...</span>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="sticky left-0 z-10 bg-gray-50 text-left px-4 py-3 font-extrabold text-gray-700 min-w-[190px] border-r border-gray-200">
                      Fleet Bus
                    </th>
                    {data.dates.map((dt) => (
                      <th
                        key={dt}
                        className="px-1.5 py-2.5 text-center font-mono font-bold text-gray-600 min-w-[44px] border-r border-gray-100"
                      >
                        <div>{dt.slice(8, 10)}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {data.buses.map((bus) => (
                    <tr key={bus.busId}>
                      <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-gray-200">
                        <div className="flex items-center gap-2 font-black text-gray-900">
                          <Bus size={14} className="text-[#D97706] shrink-0" />
                          <span>{bus.capacity}-Seater</span>
                        </div>
                        <div className="text-[11px] font-mono text-gray-500 mt-0.5">
                          {bus.busNumber}
                        </div>
                      </td>
                      {data.dates.map((dt) => {
                        const blk = blockMap.get(`${bus.busId}_${dt}`)
                        const routeItems = data.routeConflicts[dt]?.[bus.busId] || []
                        const isHire = blk?.type === 'hire'
                        const isManual = blk?.type === 'manual'
                        const isRoute = !blk && routeItems.length > 0

                        return (
                          <td
                            key={dt}
                            className="p-1 border-r border-gray-100 text-center align-middle"
                          >
                            {isHire && blk?.hireRequestId ? (
                              <button
                                type="button"
                                onClick={() => router.push(`/admin/hire/${blk.hireRequestId}`)}
                                title={`Hire: ${blk.hireRequestId} (${blk.assignedDriverName || ''})`}
                                className="w-full h-9 rounded-lg bg-[#F8B018] hover:bg-amber-400 text-black font-black text-[10px] flex items-center justify-center cursor-pointer"
                              >
                                HIRE
                              </button>
                            ) : isManual && blk ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null)
                                  setModalCell({ bus, date: dt, block: blk })
                                }}
                                title={`Manual Block: ${blk.reason || ''}`}
                                className="w-full h-9 rounded-lg bg-rose-200 hover:bg-rose-300 text-rose-950 font-black text-[10px] flex items-center justify-center cursor-pointer"
                              >
                                <Lock size={11} />
                              </button>
                            ) : isRoute ? (
                              <div
                                title={routeItems.join(', ')}
                                className="w-full h-9 rounded-lg bg-sky-100 border border-sky-300 text-sky-900 font-extrabold text-[10px] flex items-center justify-center"
                              >
                                RTE
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setModalError(null)
                                  setManualReason('Scheduled Maintenance')
                                  setModalCell({ bus, date: dt })
                                }}
                                title={`Click to add manual block on ${dt}`}
                                className="w-full h-9 rounded-lg bg-emerald-50/70 hover:bg-emerald-100 border border-emerald-200/70 text-emerald-700 text-[10px] flex items-center justify-center cursor-pointer"
                              >
                                <Plus size={11} className="opacity-50" />
                              </button>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Manual Block Modal */}
      {modalCell && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setModalCell(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-gray-200 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-gray-900">
                {modalCell.block ? 'Manual Bus Block' : 'Block Bus Date'}
              </h3>
              <button
                type="button"
                onClick={() => setModalCell(null)}
                className="p-1 rounded-lg hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1">
              <div>
                <strong>Bus:</strong> {modalCell.bus.busNumber} ({modalCell.bus.capacity}-Seater)
              </div>
              <div>
                <strong>Date:</strong> {modalCell.date}
              </div>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold">
                {modalError}
              </div>
            )}

            {modalCell.block ? (
              <div className="space-y-4">
                <div className="text-sm text-gray-800">
                  <strong>Reason:</strong> {modalCell.block.reason || 'Manual block'}
                </div>
                <button
                  type="button"
                  disabled={savingBlock}
                  onClick={() => handleRemoveManualBlock(modalCell.block!.id)}
                  className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {savingBlock ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  <span>Unblock This Date</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleAddManualBlock} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">
                    Block Reason (Maintenance / Personal Use)
                  </label>
                  <input
                    type="text"
                    value={manualReason}
                    onChange={(e) => setManualReason(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-semibold focus:outline-none focus:border-[#F8B018]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingBlock}
                  className="w-full py-3 rounded-xl bg-[#0B0F19] hover:bg-black text-[#F8B018] font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {savingBlock ? <Loader2 size={14} className="animate-spin" /> : <Lock size={14} />}
                  <span>Save Manual Block</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </AdminHireShell>
  )
}
