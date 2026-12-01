'use client'

import React, { useEffect, useState } from 'react'
import {
  BusFront,
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  MessageSquare,
  ShieldCheck,
  Unlock,
  UserRound,
} from 'lucide-react'
import { RouteId, ROUTES } from '@/lib/config/routes'
import { todayIST } from '@/lib/time/ist'
import { formatTime12h } from '@/lib/time/cancellation-format'

interface TripOption {
  tripId: string
  routeId?: string
  busNumber: string
  busName?: string
  departureTime: string
  arrivalTime: string
  booked?: number
  totalSeats?: number
}

interface GeneratedLinkResult {
  driverToken: string
  driverUrl: string
  previewUrl: string
  window: {
    status: 'ACTIVE' | 'TOO_EARLY' | 'EXPIRED'
    effectiveUnlocked: boolean
    unlockTimeLabel: string
    departureTimeLabel: string
    minutesUntilOpen: number
  }
}

export function DriverLinkManager() {
  const [routeId, setRouteId] = useState<RouteId>('AHM_PUN')
  const [travelDate, setTravelDate] = useState<string>(todayIST())
  const [trips, setTrips] = useState<TripOption[]>([])
  const [selectedTripId, setSelectedTripId] = useState('')
  const [loadingTrips, setLoadingTrips] = useState(false)

  const [driverName, setDriverName] = useState('')
  const [driverPhone, setDriverPhone] = useState('')
  const [generating, setGenerating] = useState(false)
  const [generated, setGenerated] = useState<GeneratedLinkResult | null>(null)
  const [copiedType, setCopiedType] = useState<'driver' | 'preview' | null>(null)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    let active = true
    async function loadTrips() {
      setLoadingTrips(true)
      setErrorMsg('')
      setGenerated(null)
      try {
        const res = await fetch(`/api/admin/schedule?route=${routeId}&date=${travelDate}`)
        const data = await res.json()
        const list = (data.scheduledTrips || data.trips || []) as TripOption[]
        if (active && Array.isArray(list)) {
          setTrips(list)
          setSelectedTripId(list[0]?.tripId || '')
        }
      } catch {
        if (active) setErrorMsg('Could not load scheduled buses for this date.')
      } finally {
        if (active) setLoadingTrips(false)
      }
    }
    loadTrips()
    return () => {
      active = false
    }
  }, [routeId, travelDate])

  const selectedTrip = trips.find((t) => t.tripId === selectedTripId) || trips[0]

  const buildAbsoluteUrl = (path: string) => {
    if (typeof window === 'undefined') return path
    return `${window.location.origin}${path}`
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTrip) return
    setGenerating(true)
    setErrorMsg('')
    try {
      const res = await fetch('/api/admin/driver-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tripId: selectedTrip.tripId,
          routeId,
          date: travelDate,
          departureTime: selectedTrip.departureTime || '06:30',
          busNumber: selectedTrip.busNumber || 'MH 16 DP 4951',
          driverName: driverName.trim() || undefined,
          driverPhone: driverPhone.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Failed to generate driver link')
      }
      setGenerated({
        driverToken: data.driverToken,
        driverUrl: data.driverUrl,
        previewUrl: data.previewUrl,
        window: data.window,
      })
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate driver link.')
    } finally {
      setGenerating(false)
    }
  }

  const copyLink = async (urlPath: string, type: 'driver' | 'preview') => {
    try {
      await navigator.clipboard.writeText(buildAbsoluteUrl(urlPath))
      setCopiedType(type)
      setTimeout(() => setCopiedType(null), 2000)
    } catch {}
  }

  const buildWhatsAppShareUrl = () => {
    if (!generated || !selectedTrip) return '#'
    const fullUrl = buildAbsoluteUrl(generated.driverUrl)
    const routeName = ROUTES[routeId].name
    const depLabel = formatTime12h(selectedTrip.departureTime, travelDate)
    const text =
      `UDAY TRAVELS - Driver Trip Link\n` +
      `Route: ${routeName}\n` +
      `Date: ${travelDate}\n` +
      `Departure: ${depLabel} (${selectedTrip.busNumber})\n` +
      `Link opens 1 hour before departure (${generated.window.unlockTimeLabel} IST):\n` +
      `${fullUrl}`
    const cleanPhone = driverPhone.replace(/\D/g, '')
    const prefix = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone
    return prefix
      ? `https://wa.me/${prefix}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`
  }

  return (
    <div className="space-y-5">
      <section className="bg-white border border-gray-200 rounded-3xl p-5 md:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] border border-amber-200 text-[#B45309] flex items-center justify-center shrink-0">
              <Link2 size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-950 m-0">
                Admin-Only Driver Webapp Link
              </h2>
              <p className="text-xs text-gray-500 m-0">
                Generate secure trip dispatch links that unlock for the driver 1 hour before departure.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full shrink-0">
            <ShieldCheck size={14} className="text-[#D97706]" />
            Admin Dispatch Access Only
          </span>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Route Selector */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                Corridor Route
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['AHM_PUN', 'PUN_AHM'] as RouteId[]).map((rKey) => {
                  const active = routeId === rKey
                  return (
                    <button
                      key={rKey}
                      type="button"
                      onClick={() => setRouteId(rKey)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#F8B018] border-[#F59E0B] text-gray-950 shadow-2xs'
                          : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {rKey === 'AHM_PUN' ? 'Nagar → Pune' : 'Pune → Nagar'}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Date Picker */}
            <div>
              <label
                htmlFor="driver-dispatch-date"
                className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5"
              >
                Travel Date
              </label>
              <div className="relative flex items-center">
                <Calendar size={15} className="text-amber-600 absolute left-3 pointer-events-none" />
                <input
                  id="driver-dispatch-date"
                  type="date"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900"
                />
              </div>
            </div>

            {/* Trip Bus Selector */}
            <div>
              <label
                htmlFor="driver-dispatch-trip"
                className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5"
              >
                Bus Departure
              </label>
              <select
                id="driver-dispatch-trip"
                value={selectedTripId}
                onChange={(e) => {
                  setSelectedTripId(e.target.value)
                  setGenerated(null)
                }}
                disabled={loadingTrips || trips.length === 0}
                className="w-full h-10 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-900 cursor-pointer"
              >
                {trips.length === 0 ? (
                  <option value="">{loadingTrips ? 'Loading buses...' : 'No trips found'}</option>
                ) : (
                  trips.map((t) => (
                    <option key={t.tripId} value={t.tripId}>
                      {formatTime12h(t.departureTime, travelDate)} · {t.busNumber} ({t.booked || 0} booked)
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="driver-name-input"
                className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5"
              >
                Driver Name (Optional)
              </label>
              <div className="relative flex items-center">
                <UserRound size={15} className="text-gray-400 absolute left-3 pointer-events-none" />
                <input
                  id="driver-name-input"
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="e.g. Rajesh Pawar"
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-900"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="driver-phone-input"
                className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5"
              >
                Driver Mobile (for WhatsApp Dispatch)
              </label>
              <input
                id="driver-phone-input"
                type="tel"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full h-10 px-3 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-900"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-gray-600">
              <Clock size={14} className="text-[#D97706] shrink-0" />
              <span>
                Driver link remains locked until <strong>1 hour before departure</strong>, then unlocks automatically.
              </span>
            </div>

            <button
              type="submit"
              disabled={generating || !selectedTrip}
              data-testid="generate-driver-link-btn"
              className="h-11 px-6 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <Link2 size={16} />
              <span>{generating ? 'Generating Link...' : 'Generate Driver Link'}</span>
            </button>
          </div>
        </form>
      </section>

      {generated && selectedTrip && (
        <section className="bg-white border border-amber-200 rounded-3xl p-5 md:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div className="flex items-center gap-2.5">
              <BusFront size={18} className="text-[#D97706]" />
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-gray-950 m-0">
                  {ROUTES[routeId].name} · {formatTime12h(selectedTrip.departureTime, travelDate)} ({selectedTrip.busNumber})
                </h3>
                <span className="text-xs text-gray-500">
                  Scheduled for {travelDate}
                </span>
              </div>
            </div>

            {generated.window.status === 'ACTIVE' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-extrabold">
                <Unlock size={13} /> Active Window Open Now
              </span>
            ) : generated.window.status === 'TOO_EARLY' ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-extrabold">
                <Lock size={13} /> Unlocks at {generated.window.unlockTimeLabel} IST (1 hr prior)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gray-100 border border-gray-200 text-gray-600 text-xs font-extrabold">
                Trip Window Ended
              </span>
            )}
          </div>

          {/* 1-Hr Locked Driver Link */}
          <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-gray-700">
                Driver Share Link (Enforces 1-Hour Pre-Trip Unlock)
              </span>
            </div>

            <code
              data-testid="generated-driver-url"
              className="block w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-mono text-gray-800 break-all"
            >
              {buildAbsoluteUrl(generated.driverUrl)}
            </code>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => copyLink(generated.driverUrl, 'driver')}
                className="h-10 px-4 rounded-xl bg-white border border-gray-300 hover:bg-gray-100 text-gray-900 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedType === 'driver' ? (
                  <>
                    <Check size={14} className="text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copy Driver Link</span>
                  </>
                )}
              </button>

              <a
                href={generated.driverUrl}
                target="_blank"
                rel="noreferrer"
                className="h-10 px-4 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-extrabold text-xs inline-flex items-center gap-1.5"
              >
                <ExternalLink size={14} />
                <span>Open Driver Link</span>
              </a>

              <a
                href={buildWhatsAppShareUrl()}
                target="_blank"
                rel="noreferrer"
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center gap-1.5"
              >
                <MessageSquare size={14} />
                <span>Send via WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Admin Instant Preview Link */}
          <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <strong className="text-xs font-extrabold text-amber-950 block">
                Admin Live Preview (Bypass 1-Hour Wait)
              </strong>
              <span className="text-[11px] text-amber-900/80 block">
                Inspect the Driver Webapp Main Page immediately even if departure is more than 1 hour away.
              </span>
            </div>
            <a
              href={generated.previewUrl}
              target="_blank"
              rel="noreferrer"
              className="h-10 px-4 rounded-xl bg-gray-900 hover:bg-black text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <ExternalLink size={14} />
              <span>Preview Driver Main Page</span>
            </a>
          </div>
        </section>
      )}
    </div>
  )
}
