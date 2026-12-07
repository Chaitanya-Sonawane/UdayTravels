'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import AdminHireShell from '@/components/admin/AdminHireShell'
import {
  DEFAULT_HIRE_RATES,
  type HireDistanceDoc,
  type HireRateDoc,
} from '@/lib/hire/constants'

export default function AdminHireRatesPage() {
  const [rates, setRates] = useState<HireRateDoc>(DEFAULT_HIRE_RATES)
  const [distances, setDistances] = useState<HireDistanceDoc[]>([])
  const [loading, setLoading] = useState(true)
  const [savingRates, setSavingRates] = useState(false)
  const [savingDist, setSavingDist] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [newPickup, setNewPickup] = useState('')
  const [newDrop, setNewDrop] = useState('')
  const [newKm, setNewKm] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/hire/rates', { credentials: 'include' })
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error?.message || 'Failed to load rates and city distances.')
        return
      }
      if (json.rates) setRates(json.rates)
      if (Array.isArray(json.distances)) setDistances(json.distances)
    } catch (err: any) {
      setError(err?.message || 'Network error loading rates.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingRates(true)
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await fetch('/api/admin/hire/rates', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(rates),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error?.message || 'Failed to save rates.')
        return
      }
      setRates(json.rates)
      setSuccessMsg('Rate card saved. New estimates will use updated rates.')
    } catch {
      setError('Network error saving rate card.')
    } finally {
      setSavingRates(false)
    }
  }

  const handleAddOrUpdateDistance = async (e: React.FormEvent) => {
    e.preventDefault()
    const kmNum = Number(newKm)
    if (!Number.isFinite(kmNum) || kmNum <= 0) {
      setError('Distance must be a number greater than 0.')
      return
    }
    setSavingDist(true)
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await fetch('/api/admin/hire/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          pickupCity: newPickup,
          dropCity: newDrop,
          km: kmNum,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error?.message || 'Could not save city pair.')
        return
      }
      setNewPickup('')
      setNewDrop('')
      setNewKm('')
      setSuccessMsg(`Saved ${json.distance.pickupCity} - ${json.distance.dropCity} (${json.distance.km} km).`)
      await loadData()
    } catch {
      setError('Network error saving city distance.')
    } finally {
      setSavingDist(false)
    }
  }

  const handleDeleteDistance = async (pairKey: string) => {
    setError(null)
    setSuccessMsg(null)
    try {
      const res = await fetch(`/api/admin/hire/rates?pairKey=${encodeURIComponent(pairKey)}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (res.ok) {
        setDistances((prev) => prev.filter((d) => d.pairKey !== pairKey))
        setSuccessMsg('City pair removed.')
      }
    } catch {
      setError('Could not remove distance pair.')
    }
  }

  return (
    <AdminHireShell
      title="Rate Card & City Distances"
      subtitle="Single hireRates/default doc + hireDistances lookup table"
      headerActions={
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8B018] hover:bg-[#ffbe2e] text-black text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Warning Banner */}
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle size={16} className="text-amber-700 shrink-0" />
            <span>
              Changes apply to NEW estimates only and never alter existing submitted hire requests.
            </span>
          </div>
          {rates.updatedAt && (
            <div className="font-mono text-[11px] text-amber-800">
              Last updated by {rates.updatedBy || 'system'} at{' '}
              {rates.updatedAt.slice(0, 16).replace('T', ' ')}
            </div>
          )}
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold flex items-center gap-2">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-center gap-2">
            <CheckCircle2 size={18} />
            <span>{successMsg}</span>
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Loader2 size={28} className="animate-spin text-[#D97706]" />
            <span className="text-sm font-bold">Loading pricing tables...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Rate Card Form */}
            <form
              onSubmit={handleSaveRates}
              className="xl:col-span-5 bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-5"
            >
              <h2 className="text-base font-black text-gray-900">Tariff &amp; Refund Rules</h2>

              <div className="grid grid-cols-3 gap-3">
                {([33, 44, 55] as const).map((cap) => (
                  <div key={cap}>
                    <label className="block text-[11px] font-extrabold text-gray-600 mb-1">
                      {cap}-Seater /km (INR)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={rates.perKmRate[cap]}
                      onChange={(e) =>
                        setRates((prev) => ({
                          ...prev,
                          perKmRate: { ...prev.perKmRate, [cap]: Number(e.target.value) },
                        }))
                      }
                      required
                      className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-black"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    AC Extra /km (INR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={rates.acExtraPerKm}
                    onChange={(e) =>
                      setRates((prev) => ({ ...prev, acExtraPerKm: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    Min Km / Day
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={rates.minKmPerDay}
                    onChange={(e) =>
                      setRates((prev) => ({ ...prev, minKmPerDay: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    Driver Allowance / Day
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={rates.driverAllowancePerDay}
                    onChange={(e) =>
                      setRates((prev) => ({
                        ...prev,
                        driverAllowancePerDay: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1">
                    Night Halt Charge
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={rates.nightHaltCharge}
                    onChange={(e) =>
                      setRates((prev) => ({ ...prev, nightHaltCharge: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1">
                  Advance Percent (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={rates.advancePercent}
                  onChange={(e) =>
                    setRates((prev) => ({ ...prev, advancePercent: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-bold"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-gray-700">
                  Cancellation Refund Tiers (Days before start &rarr; % refund)
                </label>
                {rates.refundPercentByDaysBefore.map((tier, idx) => (
                  <div key={idx} className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={tier.days}
                      onChange={(e) => {
                        const val = Number(e.target.value)
                        setRates((prev) => ({
                          ...prev,
                          refundPercentByDaysBefore: prev.refundPercentByDaysBefore.map((t, i) =>
                            i === idx ? { ...t, days: val } : t
                          ),
                        }))
                      }}
                      className="px-3 py-2 rounded-lg border border-gray-200 bg-gray-50 text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={tier.percent}
                      onChange={(e) => {
                        const val = Number(e.target.value)
                        setRates((prev) => ({
                          ...prev,
                          refundPercentByDaysBefore: prev.refundPercentByDaysBefore.map((t, i) =>
                            i === idx ? { ...t, percent: val } : t
                          ),
                        }))
                      }}
                      className="px-3 py-2 rounded-lg border border-gray-200 bg-gray-50 text-xs font-bold"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={savingRates}
                className="w-full py-3 rounded-xl bg-[#0B0F19] hover:bg-black text-[#F8B018] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {savingRates ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Save Rate Card</span>
              </button>
            </form>

            {/* City Pair Distances Table Editor */}
            <div className="xl:col-span-7 bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-5">
              <h2 className="text-base font-black text-gray-900">
                Known City-Pair Distances (One-Way Km)
              </h2>

              <form onSubmit={handleAddOrUpdateDistance} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  placeholder="Pickup city"
                  value={newPickup}
                  onChange={(e) => setNewPickup(e.target.value)}
                  required
                  className="px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold"
                />
                <input
                  type="text"
                  placeholder="Drop city"
                  value={newDrop}
                  onChange={(e) => setNewDrop(e.target.value)}
                  required
                  className="px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Distance (km)"
                  value={newKm}
                  onChange={(e) => setNewKm(e.target.value)}
                  required
                  className="px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold"
                />
                <button
                  type="submit"
                  disabled={savingDist}
                  className="px-4 py-2.5 rounded-xl bg-[#F8B018] hover:bg-[#ffbe2e] text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingDist ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                  <span>Save Pair</span>
                </button>
              </form>

              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-extrabold uppercase">
                      <th className="py-3 px-4">Pair Key</th>
                      <th className="py-3 px-4">Route</th>
                      <th className="py-3 px-4">One-Way Km</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {distances.map((dist) => (
                      <tr key={dist.pairKey} className="hover:bg-gray-50">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-gray-500">
                          {dist.pairKey}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-gray-900">
                          {dist.pickupCity} &harr; {dist.dropCity}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-black text-gray-900">
                          {dist.km} km
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setNewPickup(dist.pickupCity)
                              setNewDrop(dist.dropCity)
                              setNewKm(String(dist.km))
                            }}
                            className="text-blue-700 font-bold hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDistance(dist.pairKey)}
                            className="text-rose-600 hover:text-rose-800 inline-flex items-center cursor-pointer"
                            aria-label={`Delete ${dist.pairKey}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminHireShell>
  )
}
