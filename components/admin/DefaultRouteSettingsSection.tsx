'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import {
  BUILTIN_DEFAULT_ROUTES,
  type DefaultRouteConfig,
  type DefaultRouteKey,
} from '@/lib/data/route-defaults.constants'
import { BUS_TEMPLATES, type BusTemplateId } from '@/lib/domain/seats/bus-templates'
import { type RouteId } from '@/lib/config/routes'
import { SingleDayOverridePanel } from '@/components/admin/SingleDayOverridePanel'
import { todayIST } from '@/lib/time/ist'

function shiftDateYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + delta)
  return dt.toISOString().slice(0, 10)
}

interface FleetBusMeta {
  id: BusTemplateId
  busNumber: string
  capacity: number
  layoutType: '2+3' | '2+2'
  layoutLabel: string
}

const DEFAULT_PATTERNS: FleetBusMeta[] = [
  {
    id: 'BUS_55',
    busNumber: BUS_TEMPLATES.BUS_55.busNumber,
    capacity: BUS_TEMPLATES.BUS_55.capacity,
    layoutType: BUS_TEMPLATES.BUS_55.layoutType,
    layoutLabel: '2+3 Seater',
  },
  {
    id: 'BUS_44',
    busNumber: BUS_TEMPLATES.BUS_44.busNumber,
    capacity: BUS_TEMPLATES.BUS_44.capacity,
    layoutType: BUS_TEMPLATES.BUS_44.layoutType,
    layoutLabel: '2+2 Seater',
  },
  {
    id: 'BUS_33',
    busNumber: BUS_TEMPLATES.BUS_33.busNumber,
    capacity: BUS_TEMPLATES.BUS_33.capacity,
    layoutType: BUS_TEMPLATES.BUS_33.layoutType,
    layoutLabel: '2+2 Serpentine',
  },
]

const FARE_PRESETS = [180, 200, 220, 250, 300]

function PatternMiniDiagram({ templateId }: { templateId: BusTemplateId }) {
  const tpl = BUS_TEMPLATES[templateId]
  const previewRows = tpl.rows.slice(0, 2)
  return (
    <div
      aria-label={`${tpl.id} mini layout preview`}
      className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1 text-[9px] font-mono font-bold text-slate-700"
    >
      {tpl.frontRow && (
        <div className="flex items-center justify-between gap-2 pb-1 border-b border-dashed border-slate-200">
          <div className="flex gap-1">
            {tpl.frontRow.leftSeats.map((s) => (
              <span key={s} className="px-1.5 py-0.5 rounded bg-white border border-slate-300">
                {s}
              </span>
            ))}
          </div>
          <span className="text-[8px] text-slate-400">FRONT</span>
          <div className="flex gap-1">
            {tpl.frontRow.rightSeats.map((s) => (
              <span key={s} className="px-1.5 py-0.5 rounded bg-white border border-slate-300">
                {s}
              </span>
            ))}
          </div>
        </div>
      )}
      {previewRows.map((row) => (
        <div key={row.rowLabel} className="flex items-center justify-between gap-2">
          <div className="flex gap-1">
            {row.leftSeats.map((s) => (
              <span key={s} className="px-1.5 py-0.5 rounded bg-white border border-slate-300">
                {s}
              </span>
            ))}
          </div>
          <span className="text-[8px] text-slate-400">{row.rowLabel}</span>
          <div className="flex gap-1">
            {row.rightSeats.map((s) => (
              <span key={s} className="px-1.5 py-0.5 rounded bg-white border border-slate-300">
                {s}
              </span>
            ))}
          </div>
        </div>
      ))}
      <div className="flex items-center justify-center gap-1 pt-1 border-t border-dashed border-slate-200">
        {tpl.rearBench.map((s) => (
          <span key={s} className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
            {s}
          </span>
        ))}
      </div>
    </div>
  )
}

interface RouteDraft {
  departureTime: string
  arrivalTime: string
  fare: string
  templateId: BusTemplateId
  busNumber: string
  active: boolean
}

function draftsFromRoutes(list: DefaultRouteConfig[]): Record<DefaultRouteKey, RouteDraft> {
  const out: Record<DefaultRouteKey, RouteDraft> = {}
  for (const r of list) {
    out[r.key] = {
      departureTime: r.departureTime,
      arrivalTime: r.arrivalTime,
      fare: String(r.fare),
      templateId: r.templateId,
      busNumber: r.busNumber,
      active: r.active,
    }
  }
  return out
}

export function DefaultRouteSettingsSection({
  onSaved,
}: {
  onSaved?: () => void
}) {
  const [routes, setRoutes] = useState<DefaultRouteConfig[]>(BUILTIN_DEFAULT_ROUTES)
  const [drafts, setDrafts] = useState<Record<DefaultRouteKey, RouteDraft>>(() =>
    draftsFromRoutes(BUILTIN_DEFAULT_ROUTES)
  )
  const [scheduleMode, setScheduleMode] = useState<'recurring' | 'single_day'>('recurring')
  const [selectedDate, setSelectedDate] = useState<string>(() => todayIST())
  const [routeFilter, setRouteFilter] = useState<'ALL' | RouteId>('ALL')
  const [showDiagrams, setShowDiagrams] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)

  // New bus schedule addition form
  const [newRouteId, setNewRouteId] = useState<RouteId>('AHM_PUN')
  const [newDepTime, setNewDepTime] = useState<string>('10:30')
  const [newArrTime, setNewArrTime] = useState<string>('13:45')
  const [newTemplateId, setNewTemplateId] = useState<BusTemplateId>('BUS_33')
  const [newBusNumber, setNewBusNumber] = useState<string>(BUS_TEMPLATES.BUS_33.busNumber)
  const [newFare, setNewFare] = useState<string>('200')
  const [addingSchedule, setAddingSchedule] = useState(false)

  const [loading, setLoading] = useState(false)
  const [savingKey, setSavingKey] = useState<DefaultRouteKey | null>(null)
  const [deletingKey, setDeletingKey] = useState<DefaultRouteKey | null>(null)
  const [savedBanner, setSavedBanner] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const syncRoutesState = useCallback((nextList: DefaultRouteConfig[]) => {
    setRoutes(nextList)
    setDrafts(draftsFromRoutes(nextList))
  }, [])

  const loadDefaults = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/admin/route-defaults', {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (res.ok && Array.isArray(data?.routes)) {
        syncRoutesState(data.routes)
      }
    } catch {
      // fallback to built-in routes cleanly
    } finally {
      setLoading(false)
    }
  }, [syncRoutesState])

  useEffect(() => {
    loadDefaults()
  }, [loadDefaults])

  const updateDraft = (key: DefaultRouteKey, patch: Partial<RouteDraft>) => {
    setSavedBanner(null)
    setErrorMsg(null)
    setDrafts((prev) => {
      const curr = prev[key]!
      const next = { ...curr, ...patch }
      if (patch.templateId && patch.templateId !== curr.templateId && !patch.busNumber) {
        next.busNumber = BUS_TEMPLATES[patch.templateId].busNumber
      }
      return { ...prev, [key]: next }
    })
  }

  const handleSaveRoute = async (route: DefaultRouteConfig) => {
    const draft = drafts[route.key]
    if (!draft) return
    const fareNum = Number(draft.fare)
    if (!Number.isFinite(fareNum) || fareNum < 50 || fareNum > 5000) {
      setErrorMsg(`Enter a valid price between ₹50 and ₹5000 for ${draft.departureTime}.`)
      return
    }

    setSavingKey(route.key)
    setErrorMsg(null)
    setSavedBanner(null)
    try {
      const res = await fetch('/api/admin/route-defaults', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          key: route.key,
          departureTime: draft.departureTime,
          arrivalTime: draft.arrivalTime,
          fare: fareNum,
          templateId: draft.templateId,
          busNumber: draft.busNumber.trim() || BUS_TEMPLATES[draft.templateId].busNumber,
          active: draft.active,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error?.message || 'Unable to save route schedule configuration.')
        return
      }
      if (Array.isArray(data.routes)) {
        syncRoutesState(data.routes)
      }
      setSavedBanner(data.message || 'Saved route schedule & bus pattern.')
      onSaved?.()
    } catch {
      setErrorMsg('Network error saving route settings.')
    } finally {
      setSavingKey(null)
    }
  }

  const handleAddNewSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSavedBanner(null)

    const fareNum = Number(newFare)
    if (!Number.isFinite(fareNum) || fareNum < 50 || fareNum > 5000) {
      setErrorMsg('Enter a valid price between ₹50 and ₹5000 for the new bus schedule.')
      return
    }

    setAddingSchedule(true)
    try {
      const res = await fetch('/api/admin/route-defaults', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          routeId: newRouteId,
          departureTime: newDepTime,
          arrivalTime: newArrTime,
          fare: fareNum,
          templateId: newTemplateId,
          busNumber: newBusNumber.trim() || BUS_TEMPLATES[newTemplateId].busNumber,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error?.message || 'Failed to add new bus schedule.')
        return
      }
      if (Array.isArray(data.routes)) {
        syncRoutesState(data.routes)
      }
      setSavedBanner(data.message || 'New daily bus schedule added.')
      onSaved?.()
    } catch {
      setErrorMsg('Network error adding new schedule.')
    } finally {
      setAddingSchedule(false)
    }
  }

  const handleDeleteSchedule = async (key: DefaultRouteKey) => {
    setDeletingKey(key)
    setErrorMsg(null)
    setSavedBanner(null)
    try {
      const res = await fetch(`/api/admin/route-defaults?key=${encodeURIComponent(key)}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error?.message || 'Unable to remove schedule.')
        return
      }
      if (Array.isArray(data.routes)) {
        syncRoutesState(data.routes)
      }
      setSavedBanner(data.message || 'Schedule removed.')
      onSaved?.()
    } catch {
      setErrorMsg('Network error removing schedule.')
    } finally {
      setDeletingKey(null)
    }
  }

  const routeDirections: RouteId[] =
    routeFilter === 'ALL' ? ['AHM_PUN', 'PUN_AHM'] : [routeFilter]
  const todayStr = todayIST()
  const tomorrowStr = shiftDateYmd(todayStr, 1)

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* Structured Bus Schedule Header + Easy Date Switcher */}
      <section className="bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
              <Bus size={18} />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-gray-950 m-0">
                Bus Schedule{' '}
                <span className="text-sm font-bold text-amber-700">
                  · {scheduleMode === 'recurring' ? 'Daily Defaults' : selectedDate}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setScheduleMode('recurring')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                scheduleMode === 'recurring'
                  ? 'bg-[#F8B018] border-[#F8B018] text-gray-950 shadow-2xs'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Daily Defaults
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-[#0B0F19] text-xs font-black cursor-pointer transition-colors"
            >
              <Plus size={14} />
              <span>Add Bus Schedule</span>
            </button>

            {scheduleMode === 'recurring' && (
              <button
                type="button"
                onClick={loadDefaults}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 cursor-pointer"
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>

        {/* Easy Date Selector + Route Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500 mr-1">
              Date:
            </span>
            <button
              type="button"
              aria-label="Previous schedule date"
              onClick={() => {
                setSelectedDate((d) => shiftDateYmd(d, -1))
                setScheduleMode('single_day')
              }}
              className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900">
              <Calendar size={14} className="text-amber-600" />
              <input
                type="date"
                aria-label="Bus schedule date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedDate(e.target.value)
                    setScheduleMode('single_day')
                  }
                }}
                className="bg-transparent font-extrabold text-gray-950 focus:outline-none cursor-pointer"
              />
            </label>
            <button
              type="button"
              aria-label="Next schedule date"
              onClick={() => {
                setSelectedDate((d) => shiftDateYmd(d, 1))
                setScheduleMode('single_day')
              }}
              className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(todayStr)
                setScheduleMode('single_day')
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                scheduleMode === 'single_day' && selectedDate === todayStr
                  ? 'bg-amber-100 border-amber-300 text-amber-950'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(tomorrowStr)
                setScheduleMode('single_day')
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                scheduleMode === 'single_day' && selectedDate === tomorrowStr
                  ? 'bg-amber-100 border-amber-300 text-amber-950'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Tomorrow
            </button>
          </div>

          {scheduleMode === 'recurring' && (
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
              {[
                { id: 'ALL' as const, label: 'Both Routes' },
                { id: 'AHM_PUN' as const, label: 'Ahilyanagar → Pune' },
                { id: 'PUN_AHM' as const, label: 'Pune → Ahilyanagar' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRouteFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-all ${
                    routeFilter === f.id
                      ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-950'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {scheduleMode === 'single_day' ? (
        <SingleDayOverridePanel
          date={selectedDate}
          onDateChange={setSelectedDate}
          onChanged={onSaved}
        />
      ) : (
        <>

      {/* Expandable Add New Bus Schedule Card */}
      {showAddForm && (
        <section
          aria-label="Add New Route Bus Schedule"
          className="bg-white border border-amber-300 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-gray-950 m-0">
                Add New Daily Bus Schedule onto Route
              </h2>
              <p className="text-xs text-gray-500 m-0 mt-0.5">
                Pick a route direction, departure/arrival time, and one of the 3 bus seat patterns
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-bold text-gray-500 hover:text-gray-900 underline cursor-pointer"
            >
              Close
            </button>
          </div>

          <form
            onSubmit={async (e) => {
              await handleAddNewSchedule(e)
              setShowAddForm(false)
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            <div>
              <label
                htmlFor="new-schedule-route"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                Route Direction
              </label>
              <select
                id="new-schedule-route"
                value={newRouteId}
                onChange={(e) => setNewRouteId(e.target.value as RouteId)}
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
              >
                <option value="AHM_PUN">Ahilyanagar → Pune</option>
                <option value="PUN_AHM">Pune → Ahilyanagar</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="new-schedule-dep"
                  className="block text-xs font-bold text-gray-700 mb-1.5"
                >
                  Departure
                </label>
                <input
                  id="new-schedule-dep"
                  type="time"
                  value={newDepTime}
                  onChange={(e) => setNewDepTime(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                />
              </div>
              <div>
                <label
                  htmlFor="new-schedule-arr"
                  className="block text-xs font-bold text-gray-700 mb-1.5"
                >
                  Arrival
                </label>
                <input
                  id="new-schedule-arr"
                  type="time"
                  value={newArrTime}
                  onChange={(e) => setNewArrTime(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="new-schedule-pattern"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                Bus &amp; Seat Layout
              </label>
              <select
                id="new-schedule-pattern"
                value={newTemplateId}
                onChange={(e) => {
                  const tplId = e.target.value as BusTemplateId
                  setNewTemplateId(tplId)
                  setNewBusNumber(BUS_TEMPLATES[tplId].busNumber)
                }}
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
              >
                <option value="BUS_55">{`${BUS_TEMPLATES.BUS_55.busNumber} · 55 Seats (2+3)`}</option>
                <option value="BUS_44">{`${BUS_TEMPLATES.BUS_44.busNumber} · 44 Seats (2+2)`}</option>
                <option value="BUS_33">{`${BUS_TEMPLATES.BUS_33.busNumber} · 33 Seats (2+2)`}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-schedule-fare"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                Ticket Price (₹)
              </label>
              <input
                id="new-schedule-fare"
                type="number"
                min={50}
                max={5000}
                value={newFare}
                onChange={(e) => setNewFare(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-black text-gray-900 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label
                htmlFor="new-schedule-bus"
                className="block text-xs font-bold text-gray-700 mb-1.5"
              >
                Bus Number
              </label>
              <input
                id="new-schedule-bus"
                type="text"
                aria-label="New Bus Number"
                value={newBusNumber}
                onChange={(e) => setNewBusNumber(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={addingSchedule}
                className="w-full h-11 px-4 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-60"
              >
                {addingSchedule ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                <span>Create Daily Schedule</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Fleet Buses Bar (Bus Numbers & Capacities) */}
      <section
        aria-label="Fleet Buses"
        className="bg-white border border-gray-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-black text-gray-800">
          <Bus size={14} className="text-amber-700" />
          <span>Fleet Buses</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {DEFAULT_PATTERNS.map((pat) => (
            <div
              key={pat.id}
              className="rounded-2xl border border-gray-200/80 bg-gray-50/50 p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-xs sm:text-sm font-mono font-black text-gray-950">
                  {pat.busNumber}
                </strong>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono text-[10px] font-black">
                  {`${pat.capacity} Seats`}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-gray-500 m-0">{pat.layoutLabel}</p>
            </div>
          ))}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {savedBanner && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={15} />
          <span>{savedBanner}</span>
        </div>
      )}

      {/* Existing Default & Custom Schedules Grouped by the 2 Default Routes */}
      <div className="space-y-6">
        {routeDirections.map((rId) => {
          const rRoutes = routes.filter((r) => r.routeId === rId)
          const origin = rId === 'AHM_PUN' ? 'Ahilyanagar' : 'Pune'
          const dest = rId === 'AHM_PUN' ? 'Pune' : 'Ahilyanagar'

          return (
            <div key={rId} className="space-y-3.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-base font-black text-gray-950 m-0 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F8B018]" />
                  <span>{`Route: ${origin} → ${dest}`}</span>
                </h2>
                <span className="text-xs font-bold text-gray-500">
                  {`${rRoutes.length} Daily Bus Schedule(s)`}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {rRoutes.map((route) => {
                  const draft = drafts[route.key] || {
                    departureTime: route.departureTime,
                    arrivalTime: route.arrivalTime,
                    fare: String(route.fare),
                    templateId: route.templateId,
                    busNumber: route.busNumber,
                    active: route.active,
                  }
                  const isSaving = savingKey === route.key
                  const isDeleting = deletingKey === route.key

                  return (
                    <section
                      key={route.key}
                      className="bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                        <div className="flex items-center gap-3">
                          <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
                            <Bus size={16} />
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <strong className="text-sm font-black text-gray-950">
                                {`${origin} → ${dest}`}
                              </strong>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800">
                                {route.isCustom ? 'Added' : 'Default'}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-gray-400">
                              {route.key}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-bold text-gray-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.active}
                              onChange={(e) => updateDraft(route.key, { active: e.target.checked })}
                              className="w-4 h-4 accent-[#F8B018]"
                            />
                            <span>{draft.active ? 'Active Daily' : 'Paused'}</span>
                          </label>

                          {route.isCustom && (
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteSchedule(route.key)}
                              aria-label={`Remove schedule ${route.key}`}
                              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            >
                              {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Clean 3-Input Row: Departure, Arrival, Price */}
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label
                            htmlFor={`dep-${route.key}`}
                            className="flex items-center gap-1 text-xs font-bold text-gray-700 mb-1.5"
                          >
                            <Clock size={12} className="text-amber-700" />
                            <span>Departure</span>
                          </label>
                          <input
                            id={`dep-${route.key}`}
                            type="time"
                            value={draft.departureTime}
                            onChange={(e) => updateDraft(route.key, { departureTime: e.target.value })}
                            className="w-full h-10 px-2.5 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`arr-${route.key}`}
                            className="flex items-center gap-1 text-xs font-bold text-gray-700 mb-1.5"
                          >
                            <Clock size={12} className="text-gray-400" />
                            <span>Arrival</span>
                          </label>
                          <input
                            id={`arr-${route.key}`}
                            type="time"
                            value={draft.arrivalTime}
                            onChange={(e) => updateDraft(route.key, { arrivalTime: e.target.value })}
                            className="w-full h-10 px-2.5 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`fare-${route.key}`}
                            className="flex items-center gap-1 text-xs font-bold text-gray-700 mb-1.5"
                          >
                            <IndianRupee size={12} className="text-amber-700" />
                            <span>Price (₹)</span>
                          </label>
                          <input
                            id={`fare-${route.key}`}
                            type="number"
                            min={50}
                            max={5000}
                            value={draft.fare}
                            onChange={(e) => updateDraft(route.key, { fare: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-sm font-black text-gray-950 focus:outline-none focus:border-[#F8B018]"
                          />
                        </div>
                      </div>

                      {/* Quick Price Presets */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-gray-400 mr-1">Quick Fare:</span>
                        {FARE_PRESETS.slice(0, 4).map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => updateDraft(route.key, { fare: String(amt) })}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-all ${
                              Number(draft.fare) === amt
                                ? 'bg-[#F8B018] border-[#F8B018] text-gray-950'
                                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                            }`}
                          >
                            {`₹${amt}`}
                          </button>
                        ))}
                      </div>

                      {/* Fleet Bus & Seat Layout Picker */}
                      <div className="space-y-2">
                        <label className="block text-xs font-bold text-gray-700">
                          Bus &amp; Seat Layout
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {DEFAULT_PATTERNS.map((pat) => {
                            const selected = draft.templateId === pat.id
                            return (
                              <button
                                key={pat.id}
                                type="button"
                                onClick={() => updateDraft(route.key, { templateId: pat.id })}
                                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                  selected
                                    ? 'bg-amber-50 border-2 border-[#F8B018] text-gray-950 shadow-xs'
                                    : 'bg-gray-50/70 border-gray-200 text-gray-800 hover:border-amber-300'
                                }`}
                              >
                                <div className="text-[11px] font-mono font-black text-gray-950">
                                  {pat.busNumber}
                                </div>
                                <div
                                  className={`text-[10px] font-bold mt-0.5 ${
                                    selected ? 'text-amber-800' : 'text-gray-500'
                                  }`}
                                >
                                  {`${pat.capacity} Seats · ${pat.layoutType}`}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {/* Bus Number & Save Button */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end pt-1">
                        <div>
                          <label
                            htmlFor={`bus-${route.key}`}
                            className="block text-xs font-bold text-gray-700 mb-1.5"
                          >
                            Bus Number
                          </label>
                          <input
                            id={`bus-${route.key}`}
                            type="text"
                            value={draft.busNumber}
                            onChange={(e) => updateDraft(route.key, { busNumber: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50/70 font-mono text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                          />
                        </div>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSaveRoute(route)}
                          className="h-10 px-4 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-[#0B0F19] font-black text-xs flex items-center justify-center gap-2 shadow-2xs cursor-pointer transition-all disabled:opacity-60"
                        >
                          {isSaving ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Save size={14} />
                          )}
                          <span>Save Route Schedule</span>
                        </button>
                      </div>
                    </section>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
        </>
      )}
    </div>
  )
}
