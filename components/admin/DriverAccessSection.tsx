'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import type { DriverAuthorizationRecord } from '@/lib/driver/driver-roster'
import { DriverPortalClient } from '@/app/driver/[token]/page'

interface LiveDriverMirrorState {
  phone: string
  driverName: string
  status: 'ACTIVE' | 'TOO_EARLY' | 'NO_TRIPS'
  driverToken: string | null
  previewToken: string | null
  window?: {
    unlockTimeLabel?: string
    minutesUntilOpen?: number
  } | null
  tripInfo?: {
    tripId: string
    routeId: RouteId
    routeName: string
    travelDate: string
    departureTime: string
    busNumber: string
  } | null
}

export function DriverAccessSection() {
  const [singleLinkCopied, setSingleLinkCopied] = useState(false)
  const [roster, setRoster] = useState<DriverAuthorizationRecord[]>([])
  const [rosterLoading, setRosterLoading] = useState(true)
  const [rosterBusy, setRosterBusy] = useState(false)
  const [sampleBusy, setSampleBusy] = useState(false)
  const [rosterMsg, setRosterMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const [phone, setPhone] = useState('')
  const [driverName, setDriverName] = useState('')
  const [routeId, setRouteId] = useState<RouteId | 'ALL'>('AHM_PUN')
  const [departureTime, setDepartureTime] = useState<string>('ANY')
  const [routeTimings, setRouteTimings] = useState<Array<{ routeId: RouteId; departureTime: string }>>([
    { routeId: 'AHM_PUN', departureTime: '05:30' },
    { routeId: 'AHM_PUN', departureTime: '06:30' },
    { routeId: 'PUN_AHM', departureTime: '16:30' },
    { routeId: 'PUN_AHM', departureTime: '18:30' },
  ])

  // Real-time Driver Board embedded natively in Admin Panel
  const [selectedMirrorPhone, setSelectedMirrorPhone] = useState<string>('')
  const [mirrorState, setMirrorState] = useState<LiveDriverMirrorState | null>(null)
  const [mirrorLoading, setMirrorLoading] = useState(false)

  const singleDriverUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/driver` : '/driver'

  const loadMirror = useCallback(async (targetPhone: string) => {
    if (!targetPhone) {
      setMirrorState(null)
      return
    }
    setMirrorLoading(true)
    try {
      const res = await fetch(
        `/api/admin/driver-live?phone=${encodeURIComponent(targetPhone)}`,
        { cache: 'no-store', credentials: 'include' }
      )
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success) {
        setMirrorState({
          phone: json.phone,
          driverName: json.driverName,
          status: json.status,
          driverToken: json.driverToken || null,
          previewToken: json.previewToken || null,
          window: json.window || null,
          tripInfo: json.tripInfo || null,
        })
      }
    } catch {}
    finally {
      setMirrorLoading(false)
    }
  }, [])

  const loadRoster = useCallback(async () => {
    setRosterLoading(true)
    try {
      const res = await fetch('/api/admin/driver-roster', {
        cache: 'no-store',
        credentials: 'include',
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.success) {
        const list: DriverAuthorizationRecord[] = Array.isArray(json.drivers) ? json.drivers : []
        setRoster(list)
        if (list.length > 0) {
          setSelectedMirrorPhone((prev) => {
            const next = prev && list.some((d) => d.phone === prev) ? prev : list[0]!.phone
            void loadMirror(next)
            return next
          })
        } else {
          setSelectedMirrorPhone('')
          setMirrorState(null)
        }
      }
    } catch {}
    finally {
      setRosterLoading(false)
    }
  }, [loadMirror])

  useEffect(() => {
    loadRoster()
    fetch('/api/admin/route-defaults', { cache: 'no-store', credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.success && Array.isArray(json.routes)) {
          const parsed = json.routes
            .filter((r: any) => r?.active !== false && r?.departureTime && r?.routeId)
            .map((r: any) => ({
              routeId: r.routeId as RouteId,
              departureTime: String(r.departureTime),
            }))
          if (parsed.length > 0) setRouteTimings(parsed)
        }
      })
      .catch(() => {})
  }, [loadRoster])

  const availableTimingsForSelectedRoute = Array.from(
    new Set(
      routeTimings
        .filter((t) => routeId === 'ALL' || t.routeId === routeId)
        .map((t) => t.departureTime)
    )
  ).sort()

  const handleAuthorize = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{10}$/.test(phone)) {
      setRosterMsg({ type: 'err', text: 'Enter a valid 10-digit driver mobile number.' })
      return
    }
    setRosterBusy(true)
    setRosterMsg(null)
    try {
      const res = await fetch('/api/admin/driver-roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          phone,
          driverName: driverName.trim() || undefined,
          routeId,
          departureTime,
          travelDate: '',
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Failed to save driver access.')
      }
      const savedPhone = phone
      setRosterMsg({
        type: 'ok',
        text: `Saved +91 ${savedPhone} for ${
          routeId === 'ALL' ? 'All Routes' : ROUTES[routeId].name
        } (${departureTime === 'ANY' ? 'Any Bus Timing' : `${departureTime} Bus`}). Same live screen loaded below.`,
      })
      setPhone('')
      setDriverName('')
      setDepartureTime('ANY')
      setSelectedMirrorPhone(savedPhone)
      await loadRoster()
      await loadMirror(savedPhone)
    } catch (err: any) {
      setRosterMsg({ type: 'err', text: err?.message || 'Could not authorize driver.' })
    } finally {
      setRosterBusy(false)
    }
  }

  const handleSeedSample = async () => {
    setSampleBusy(true)
    setRosterMsg(null)
    try {
      const res = await fetch('/api/admin/driver-live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          phone: '9890011223',
          driverName: 'Ramesh Patil',
          routeId: 'AHM_PUN',
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || 'Could not create sample driver trip.')
      }
      setRosterMsg({
        type: 'ok',
        text: `Sample ready! Open /driver on mobile & log in with 9890011223 — live window updated below.`,
      })
      setSelectedMirrorPhone(json.samplePhone || '9890011223')
      await loadRoster()
      await loadMirror(json.samplePhone || '9890011223')
    } catch (err: any) {
      setRosterMsg({ type: 'err', text: err?.message || 'Could not load sample.' })
    } finally {
      setSampleBusy(false)
    }
  }

  const handleRemove = async (id: string) => {
    try {
      await fetch(`/api/admin/driver-roster?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      await loadRoster()
    } catch {}
  }

  const effectiveMirrorToken =
    mirrorState?.previewToken || mirrorState?.driverToken || null

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* 1. Single Reusable Driver Link + Phone & Route Authorization */}
      <section className="rounded-3xl bg-white border-2 border-amber-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#F8B018] text-gray-950 flex items-center justify-center shrink-0">
              <KeyRound size={18} />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-gray-950 m-0">
                Single Reusable Driver Link &amp; Route Access
              </h1>
              <p className="text-xs text-gray-600 m-0 mt-0.5">
                Share this link once. Driver enters their authorized mobile number on mobile, and both their phone &amp; the Admin mirror below open the same live route list <strong>1 hour before departure</strong>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <code className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 font-mono text-xs font-black text-gray-950">
              {singleDriverUrl}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(singleDriverUrl).catch(() => {})
                setSingleLinkCopied(true)
                setTimeout(() => setSingleLinkCopied(false), 2000)
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 cursor-pointer"
            >
              <Copy size={13} />
              <span>{singleLinkCopied ? 'Copied ✓' : 'Copy Link'}</span>
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `🚌 *Uday Travels Driver Panel*\nOpen & login with your mobile number (opens 1h before departure):\n${singleDriverUrl}`
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold"
            >
              <MessageCircle size={13} />
              <span>WhatsApp</span>
            </a>
            <a
              href="/driver"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold"
            >
              <span>Open Separate Driver Panel</span>
              <ExternalLink size={13} />
            </a>
          </div>
        </div>

        <form
          onSubmit={handleAuthorize}
          className="rounded-2xl bg-amber-50/50 border border-amber-200/80 p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
        >
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Driver Mobile Number (10 digits)
            </label>
            <input
              type="tel"
              maxLength={10}
              placeholder="e.g. 9890011223"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white font-mono text-xs font-black text-gray-950 focus:outline-none focus:border-[#F8B018]"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Driver Name (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Ramesh Patil"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Route
            </label>
            <select
              value={routeId}
              onChange={(e) => {
                setRouteId(e.target.value as RouteId | 'ALL')
                setDepartureTime('ANY')
              }}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
            >
              <option value="AHM_PUN">Ahilyanagar → Pune</option>
              <option value="PUN_AHM">Pune → Ahilyanagar</option>
              <option value="ALL">All Routes (Both)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Bus Timing (1h Rule)
            </label>
            <select
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
            >
              <option value="ANY">Any Bus Timing</option>
              {availableTimingsForSelectedRoute.map((dep) => (
                <option key={dep} value={dep}>
                  {dep} Departure
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={rosterBusy}
              className="w-full h-10 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {rosterBusy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
              <span>Authorize Number</span>
            </button>
          </div>
        </form>

        {rosterMsg && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
              rosterMsg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            <CheckCircle2 size={14} />
            <span>{rosterMsg.text}</span>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-gray-700">
            <span>Authorized Drivers ({roster.length}) — click a driver to view their real-time mobile window below</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={sampleBusy}
                onClick={handleSeedSample}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-extrabold cursor-pointer"
              >
                {sampleBusy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                <span>Load Live Sample (9890011223)</span>
              </button>
              <button
                type="button"
                onClick={loadRoster}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-gray-200 text-gray-600 hover:text-gray-950 cursor-pointer"
              >
                <RefreshCw size={12} className={rosterLoading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {roster.length === 0 ? (
            <p className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-xl p-3 m-0">
              No driver numbers added yet. Add a number above or click <strong>Load Live Sample (9890011223)</strong> to test mobile + live Admin view immediately.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {roster.map((drv) => {
                const selected = selectedMirrorPhone === drv.phone
                return (
                  <div
                    key={drv.id}
                    className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs transition-all ${
                      selected
                        ? 'border-[#F8B018] bg-amber-50/70 ring-2 ring-[#F8B018]/30'
                        : 'border-gray-200 bg-gray-50/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMirrorPhone(drv.phone)
                        void loadMirror(drv.phone)
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="font-black text-gray-950 font-mono truncate">
                        +91 {drv.phone}{' '}
                        {drv.driverName && (
                          <span className="font-jakarta font-bold text-gray-700">
                            · {drv.driverName}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-semibold text-gray-500 truncate">
                        {drv.routeId === 'ALL'
                          ? 'All Routes'
                          : ROUTES[drv.routeId]?.name || drv.routeId}{' '}
                        · {drv.departureTime && drv.departureTime !== 'ANY' ? `${drv.departureTime} Bus` : 'Any Bus'}{' '}
                        · {selected ? 'Viewing Live ✓' : 'Click to view live'}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={`https://wa.me/91${drv.phone}?text=${encodeURIComponent(
                          `🚌 *Uday Travels Driver Panel*\nOpen & login with ${drv.phone}:\n${singleDriverUrl}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        title="Send link on WhatsApp"
                        className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                      >
                        <MessageCircle size={13} />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleRemove(drv.id)}
                        title="Remove driver"
                        className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. Real-Time Driver Boarding Panel (Full Admin Width — No Mobile Frame) */}
      {selectedMirrorPhone && (
        <section
          aria-label="Live Driver Screen Window"
          className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
                <ShieldCheck size={18} />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-black text-gray-950 m-0 flex flex-wrap items-center gap-2">
                  <span>
                    Admin Live Driver Board · +91 {selectedMirrorPhone}
                    {mirrorState?.driverName ? ` (${mirrorState.driverName})` : ''}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Synced 4s Live
                  </span>
                  {mirrorState?.status === 'ACTIVE' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-[10px] font-extrabold text-emerald-900">
                      <CheckCircle2 size={10} /> Driver Portal UNLOCKED Now
                    </span>
                  )}
                  {mirrorState?.status === 'TOO_EARLY' && mirrorState.window?.unlockTimeLabel && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-[10px] font-extrabold text-amber-900">
                      <Clock size={10} /> Driver Locked (Unlocks at {mirrorState.window.unlockTimeLabel} IST · Admin Preview Open)
                    </span>
                  )}
                </h2>
                {mirrorState?.tripInfo && (
                  <p className="text-xs text-gray-500 m-0 mt-0.5">
                    {mirrorState.tripInfo.routeName} · {mirrorState.tripInfo.travelDate} · {mirrorState.tripInfo.departureTime} · {mirrorState.tripInfo.busNumber}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/driver"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 text-xs font-black"
              >
                <span>Open Separate Driver Panel</span>
                <ExternalLink size={12} />
              </a>
              <button
                type="button"
                onClick={() => loadMirror(selectedMirrorPhone)}
                disabled={mirrorLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 cursor-pointer"
              >
                <RefreshCw size={12} className={mirrorLoading ? 'animate-spin' : ''} />
                <span>Reload</span>
              </button>
            </div>
          </div>

          {mirrorLoading && !mirrorState ? (
            <div className="py-12 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin" /> Loading real-time driver board...
            </div>
          ) : effectiveMirrorToken ? (
            <div className="w-full">
              <DriverPortalClient key={effectiveMirrorToken} token={effectiveMirrorToken} embedded />
            </div>
          ) : (
            <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-600">
              No scheduled trip found for +91 {selectedMirrorPhone} right now. Click <strong>Load Live Sample (9890011223)</strong> above to inspect a full active route screen immediately.
            </div>
          )}
        </section>
      )}
    </div>
  )
}
