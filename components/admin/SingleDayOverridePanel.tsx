'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { BUS_TEMPLATES, type BusTemplateId } from '@/lib/domain/seats/bus-templates'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { todayIST } from '@/lib/time/ist'

function shiftYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + delta)
  return dt.toISOString().slice(0, 10)
}

interface ScheduledTripRow {
  tripId: string
  busId?: string
  busNumber: string
  busName?: string
  templateId?: BusTemplateId
  departureTime: string
  arrivalTime?: string
  totalSeats?: number
  totalCapacity?: number
  fare?: number
  isCustom?: boolean
}

export function SingleDayOverridePanel({
  date: controlledDate,
  onDateChange,
  onChanged,
}: {
  date?: string
  onDateChange?: (nextDate: string) => void
  onChanged?: () => void
}) {
  const [internalDate, setInternalDate] = useState<string>(() => controlledDate || todayIST())
  const date = controlledDate ?? internalDate
  const setDate = (next: string) => {
    setInternalDate(next)
    onDateChange?.(next)
  }
  const todayStr = todayIST()
  const tomorrowStr = shiftYmd(todayStr, 1)
  const [routeId, setRouteId] = useState<RouteId>('AHM_PUN')
  const [trips, setTrips] = useState<ScheduledTripRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [depTime, setDepTime] = useState('12:00')
  const [arrTime, setArrTime] = useState('15:15')
  const [templateId, setTemplateId] = useState<BusTemplateId>('BUS_44')
  const [busNumber, setBusNumber] = useState(BUS_TEMPLATES.BUS_44.busNumber)
  const [fare, setFare] = useState('220')

  const loadDaySchedule = useCallback(async () => {
    setLoading(true)
    setMsg(null)
    try {
      const res = await fetch(
        `/api/admin/schedule?route=${encodeURIComponent(routeId)}&date=${encodeURIComponent(date)}`,
        { cache: 'no-store' }
      )
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error?.message || 'Failed to load day schedule')
      const list: ScheduledTripRow[] = Array.isArray(json.trips) ? json.trips : []
      list.sort((a, b) => a.departureTime.localeCompare(b.departureTime))
      setTrips(list)
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Could not load 1-day schedule' })
    } finally {
      setLoading(false)
    }
  }, [routeId, date])

  useEffect(() => {
    loadDaySchedule()
  }, [loadDaySchedule])

  const handleAddSingleDayTrip = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch('/api/admin/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          routeId,
          date,
          busId: `bus_${busNumber.toLowerCase().replace(/\s+/g, '')}`,
          busNumber: busNumber.trim(),
          busName: 'Uday Bus',
          templateId,
          departureTime: depTime,
          arrivalTime: arrTime,
          fare: Number(fare) || 200,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || json?.error || 'Could not add 1-day bus')
      }
      setMsg({
        type: 'ok',
        text: `Added special bus ${depTime} for ${ROUTES[routeId].name} on ${date} only.`,
      })
      await loadDaySchedule()
      onChanged?.()
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Failed to add extra bus' })
    } finally {
      setBusy(false)
    }
  }

  const handleDisableForDay = async (tripId: string) => {
    setBusy(true)
    setMsg(null)
    try {
      const res = await fetch(
        `/api/admin/schedule?route=${encodeURIComponent(routeId)}&date=${encodeURIComponent(
          date
        )}&tripId=${encodeURIComponent(tripId)}`,
        { method: 'DELETE' }
      )
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || json?.error || 'Could not remove bus for date')
      }
      setMsg({
        type: 'ok',
        text: json.message || `Removed ${tripId} on ${date} without changing daily defaults.`,
      })
      await loadDaySchedule()
      onChanged?.()
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Failed to remove bus for date' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-gray-950 m-0">
              1-Day Special Bus Override ({ROUTES[routeId].name} · {date})
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-0">
              Add an extra festival/weekend departure or cancel a bus for this date only — recurring daily defaults stay untouched.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Single day override route"
              value={routeId}
              onChange={(e) => setRouteId(e.target.value as RouteId)}
              className="h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-900"
            >
              <option value="AHM_PUN">Ahilyanagar → Pune</option>
              <option value="PUN_AHM">Pune → Ahilyanagar</option>
            </select>

            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setDate(shiftYmd(date, -1))}
              className="h-10 px-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>

            <label className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-900">
              <Calendar size={13} className="text-amber-600" />
              <input
                type="date"
                aria-label="Single day override date"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="bg-transparent font-mono font-bold focus:outline-none cursor-pointer"
              />
            </label>

            <button
              type="button"
              aria-label="Next day"
              onClick={() => setDate(shiftYmd(date, 1))}
              className="h-10 px-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>

            <button
              type="button"
              onClick={() => setDate(todayStr)}
              className={`h-10 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
                date === todayStr
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => setDate(tomorrowStr)}
              className={`h-10 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
                date === tomorrowStr
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Tomorrow
            </button>

            <button
              type="button"
              onClick={loadDaySchedule}
              disabled={loading}
              className="h-10 px-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Add 1-Day Extra Bus Form */}
        <form
          onSubmit={handleAddSingleDayTrip}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end pt-3 border-t border-gray-100"
        >
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Departure</label>
            <input
              type="time"
              value={depTime}
              onChange={(e) => setDepTime(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Arrival</label>
            <input
              type="time"
              value={arrTime}
              onChange={(e) => setArrTime(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Bus &amp; Seats</label>
            <select
              value={templateId}
              onChange={(e) => {
                const t = e.target.value as BusTemplateId
                setTemplateId(t)
                setBusNumber(BUS_TEMPLATES[t].busNumber)
              }}
              className="w-full h-10 px-2.5 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold"
            >
              <option value="BUS_55">{`${BUS_TEMPLATES.BUS_55.busNumber} · 55 Seats (2+3)`}</option>
              <option value="BUS_44">{`${BUS_TEMPLATES.BUS_44.busNumber} · 44 Seats (2+2)`}</option>
              <option value="BUS_33">{`${BUS_TEMPLATES.BUS_33.busNumber} · 33 Seats (2+2)`}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Bus Number</label>
            <input
              type="text"
              value={busNumber}
              onChange={(e) => setBusNumber(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">Fare (₹)</label>
            <input
              type="number"
              value={fare}
              onChange={(e) => setFare(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-black"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="h-10 px-4 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            <span>Add for {date.slice(5)}</span>
          </button>
        </form>
      </section>

      {msg && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <CheckCircle2 size={14} />
          <span>{msg.text}</span>
        </div>
      )}

      {/* Active Buses for Selected Single Date */}
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-3">
        <h3 className="text-sm font-black text-gray-950 m-0">
          Active Departures on {date} ({trips.length})
        </h3>
        {loading ? (
          <div className="py-8 text-center text-xs font-bold text-gray-500">
            Loading departures for {date}...
          </div>
        ) : trips.length === 0 ? (
          <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
            No buses active on {date}. Add a 1-day extra bus above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {trips.map((t) => (
              <div
                key={t.tripId}
                className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Bus size={14} className="text-amber-700" />
                    <span className="font-black text-sm text-gray-950">{t.departureTime}</span>
                    {t.isCustom && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                        1-Day Extra
                      </span>
                    )}
                  </div>
                  <div className="font-mono font-bold text-gray-600">
                    {t.busNumber} · {t.totalSeats || t.totalCapacity || 44} Seats · ₹{t.fare || 200}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDisableForDay(t.tripId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
                >
                  <Trash2 size={12} /> Cancel Day
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
