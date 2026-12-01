'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import {
  BusFront,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react'
import { formatTime12h, formatDateWithDay } from '@/lib/time/cancellation-format'
import type { DriverTripStage, ManifestPassenger, PickupStopSummary } from '@/lib/driver/manifest-service'

interface DriverTripInfo {
  tripId: string
  routeId: string
  routeName: string
  origin: string
  destination: string
  travelDate: string
  departureTime: string
  busNumber: string
  driverName?: string
  adminPreview?: boolean
}

interface DriverWindowInfo {
  status: 'ACTIVE' | 'TOO_EARLY' | 'EXPIRED'
  effectiveUnlocked: boolean
  opensAtMs: number
  departureMs: number
  minutesUntilOpen: number
  unlockTimeLabel: string
  departureTimeLabel: string
}

interface DriverManifestData {
  busNumber: string
  busName: string
  totalSeats: number
  totalBooked: number
  boardedCount: number
  pendingBoarding: number
  boardingPercentage: number
  tripStage: DriverTripStage
  pickupStops: PickupStopSummary[]
  passengers: ManifestPassenger[]
}

export function DriverPortalClient({ token }: { token: string }) {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [unauthorized, setUnauthorized] = useState(false)
  const [lockedReason, setLockedReason] = useState<'TOO_EARLY' | 'EXPIRED' | null>(null)
  const [tripInfo, setTripInfo] = useState<DriverTripInfo | null>(null)
  const [windowInfo, setWindowInfo] = useState<DriverWindowInfo | null>(null)
  const [manifest, setManifest] = useState<DriverManifestData | null>(null)
  const [errorMsg, setErrorMsg] = useState('')

  // UI filters on driver main page
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'BOARDED'>('ALL')
  const [selectedStop, setSelectedStop] = useState<string>('ALL')
  const [togglingSeat, setTogglingSeat] = useState<string | null>(null)
  const [updatingStage, setUpdatingStage] = useState(false)

  const loadDriverManifest = useCallback(
    async (background = false) => {
      if (!background) setLoading(true)
      else setRefreshing(true)
      setErrorMsg('')

      try {
        const res = await fetch(`/api/driver/manifest?token=${encodeURIComponent(token)}`, {
          cache: 'no-store',
        })
        const data = await res.json()

        if (res.status === 401) {
          setUnauthorized(true)
          setLockedReason(null)
          setManifest(null)
          return
        }

        if (res.status === 403 && data.locked) {
          setUnauthorized(false)
          setLockedReason(data.lockReason || 'TOO_EARLY')
          setTripInfo(data.tripInfo || null)
          setWindowInfo(data.window || null)
          setManifest(null)
          return
        }

        if (!res.ok || !data.success) {
          throw new Error(data.error?.message || 'Unable to load driver trip.')
        }

        setUnauthorized(false)
        setLockedReason(null)
        setTripInfo(data.tripInfo)
        setWindowInfo(data.window)
        setManifest(data.manifest)
      } catch (err: any) {
        if (!background) {
          setErrorMsg(err?.message || 'Network error loading trip manifest.')
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [token]
  )

  useEffect(() => {
    loadDriverManifest(false)
    const timer = setInterval(() => loadDriverManifest(true), 12000)
    return () => clearInterval(timer)
  }, [loadDriverManifest])

  const handleToggleBoarding = async (pax: ManifestPassenger) => {
    if (togglingSeat) return
    setTogglingSeat(pax.seatNo)
    const nextBoarded = !pax.boarded
    try {
      const res = await fetch('/api/driver/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          seatNo: pax.seatNo,
          ticketNo: pax.ticketNo,
          boarded: nextBoarded,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Could not update boarding status')
      }
      await loadDriverManifest(true)
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update passenger status.')
    } finally {
      setTogglingSeat(null)
    }
  }

  const handleStageChange = async (stage: DriverTripStage) => {
    if (updatingStage) return
    setUpdatingStage(true)
    try {
      const res = await fetch('/api/driver/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, tripStage: stage }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        setManifest((prev) => (prev ? { ...prev, tripStage: stage } : prev))
      }
    } finally {
      setUpdatingStage(false)
    }
  }

  const formatCountdown = (mins: number) => {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    if (h <= 0) return `${m} min`
    return `${h}h ${m}m`
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 font-jakarta">
        <div className="bg-white border border-amber-100 rounded-3xl p-8 text-center shadow-xs space-y-3">
          <Loader2 size={28} className="animate-spin text-[#F8B018] mx-auto" />
          <p className="text-xs font-bold uppercase tracking-widest text-gray-600 m-0">
            Verifying Driver Dispatch Access...
          </p>
        </div>
      </main>
    )
  }

  if (unauthorized) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 font-jakarta">
        <div className="w-full max-w-md bg-white border border-rose-200 rounded-3xl p-7 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert size={26} />
          </div>
          <h1 className="text-lg font-black text-gray-950 m-0">Invalid Driver Access Link</h1>
          <p className="text-xs sm:text-sm text-gray-600 m-0">
            This driver portal link is invalid or unauthorized. Please request a fresh dispatch link from the Uday Travels Admin Panel.
          </p>
        </div>
      </main>
    )
  }

  if (lockedReason && tripInfo && windowInfo) {
    const isTooEarly = lockedReason === 'TOO_EARLY'
    return (
      <main className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4 font-jakarta">
        <div className="w-full max-w-md bg-white border border-amber-200 rounded-3xl p-7 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-[#D97706] flex items-center justify-center mx-auto">
            <Lock size={28} />
          </div>

          <div className="space-y-1.5">
            <span className="inline-block text-[10px] font-black uppercase tracking-widest text-[#B45309] bg-amber-50 px-3 py-1 rounded-full">
              {isTooEarly ? 'Opens 1 Hour Before Trip' : 'Trip Link Expired'}
            </span>
            <h1 className="text-xl font-black text-gray-950 m-0">
              {tripInfo.origin} &rarr; {tripInfo.destination}
            </h1>
            <p className="text-xs text-gray-600 m-0">
              {formatDateWithDay(tripInfo.travelDate)} · {formatTime12h(tripInfo.departureTime, tripInfo.travelDate)} ·{' '}
              <strong className="font-mono text-gray-900">{tripInfo.busNumber}</strong>
            </p>
          </div>

          {isTooEarly ? (
            <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 space-y-1.5">
              <div className="text-xs font-bold text-amber-950">
                Unlocks automatically at {windowInfo.unlockTimeLabel} IST
              </div>
              <div className="text-2xl font-black font-mono text-[#B45309]">
                Opens in {formatCountdown(windowInfo.minutesUntilOpen)}
              </div>
              <p className="text-[11px] text-amber-900/80 m-0">
                Passenger list and boarding controls are released 1 hour before departure.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-gray-50 border border-gray-200 p-4 text-xs text-gray-600">
              This trip window has closed. Request a new link from Admin Dispatch if needed.
            </div>
          )}

          <button
            type="button"
            onClick={() => loadDriverManifest(false)}
            className="w-full h-11 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Check Unlock Status</span>
          </button>
        </div>
      </main>
    )
  }

  const passengers = manifest?.passengers || []
  const filteredPassengers = passengers.filter((p) => {
    if (statusFilter === 'PENDING' && p.boarded) return false
    if (statusFilter === 'BOARDED' && !p.boarded) return false
    if (selectedStop !== 'ALL' && p.pickupStop !== selectedStop) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      return (
        p.name.toLowerCase().includes(q) ||
        p.seatNo.toLowerCase().includes(q) ||
        p.ticketNo.toLowerCase().includes(q) ||
        p.mobile.includes(q) ||
        p.pickupStop.toLowerCase().includes(q)
      )
    }
    return true
  })

  return (
    <main className="min-h-screen bg-[#F8FAFC] text-gray-950 pb-16 font-jakarta">
      {/* Top Driver Portal Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-xs px-4 py-3 sm:px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-9 h-9 rounded-xl bg-[#F8B018] flex items-center justify-center font-black text-xs shrink-0"
              style={{ backgroundColor: '#F8B018', color: '#0B0F19' }}
            >
              UT
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-black text-sm text-gray-950 truncate">
                  DRIVER PORTAL
                </span>
                {tripInfo?.adminPreview && (
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    Admin Preview
                  </span>
                )}
              </div>
              {tripInfo && (
                <span className="text-[11px] font-mono font-bold text-gray-500 block truncate">
                  {tripInfo.busNumber} · {formatTime12h(tripInfo.departureTime, tripInfo.travelDate)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadDriverManifest(true)}
            disabled={refreshing}
            className="h-9 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            <span>Sync</span>
          </button>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {/* Driver Main Page Trip Hero & Stage Controls */}
        {tripInfo && manifest && (
          <section className="bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                  <BusFront size={12} /> Active Trip Sheet
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-gray-950 m-0">
                  {tripInfo.origin} &rarr; {tripInfo.destination}
                </h1>
                <p className="text-xs text-gray-600 m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={12} className="text-[#D97706]" />
                    {formatDateWithDay(tripInfo.travelDate)}
                  </span>
                  <span>&bull;</span>
                  <span className="font-mono font-bold text-gray-900">
                    {formatTime12h(tripInfo.departureTime, tripInfo.travelDate)}
                  </span>
                  <span>&bull;</span>
                  <span className="font-mono font-bold text-gray-900">{manifest.busNumber}</span>
                  {tripInfo.driverName && (
                    <>
                      <span>&bull;</span>
                      <span>Driver: {tripInfo.driverName}</span>
                    </>
                  )}
                </p>
              </div>

              {/* 1-Tap Trip Stage Selector */}
              <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-2xl shrink-0">
                {(
                  [
                    { id: 'BOARDING', label: 'Boarding' },
                    { id: 'DEPARTED', label: 'On Trip' },
                    { id: 'COMPLETED', label: 'Done' },
                  ] as const
                ).map((stage) => {
                  const active = manifest.tripStage === stage.id
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      disabled={updatingStage}
                      onClick={() => handleStageChange(stage.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                          : 'text-gray-600 hover:text-gray-950'
                      }`}
                    >
                      {stage.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-3.5 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Boarded
                </span>
                <strong className="text-xl sm:text-2xl font-black text-emerald-900 font-mono">
                  {manifest.boardedCount}
                </strong>
              </div>
              <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 p-3.5 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Pending
                </span>
                <strong className="text-xl sm:text-2xl font-black text-amber-950 font-mono">
                  {manifest.pendingBoarding}
                </strong>
              </div>
              <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Total Booked
                </span>
                <strong className="text-xl sm:text-2xl font-black text-gray-950 font-mono">
                  {manifest.totalBooked}
                </strong>
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-gray-100 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${manifest.boardingPercentage}%` }}
              />
            </div>
          </section>
        )}

        {/* Pickup Stops Quick Filter */}
        {manifest && manifest.pickupStops.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-gray-500 m-0 px-1">
              Boarding Points Queue
            </h2>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setSelectedStop('ALL')}
                className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all ${
                  selectedStop === 'ALL'
                    ? 'bg-gray-900 border-gray-900 text-white'
                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                All Stops ({passengers.length})
              </button>
              {manifest.pickupStops.map((st) => {
                const active = selectedStop === st.stopName
                return (
                  <button
                    key={st.stopName}
                    type="button"
                    onClick={() => setSelectedStop(st.stopName)}
                    className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-[#F8B018] border-[#F59E0B] text-gray-950'
                        : 'bg-white border-gray-200 text-gray-700 hover:bg-amber-50'
                    }`}
                  >
                    <MapPin size={12} className="shrink-0" />
                    <span>{st.stopName}</span>
                    <span className="font-mono text-[11px] opacity-80">
                      ({st.pending} left / {st.total})
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}

        {/* Search & Status Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 flex items-center gap-2 bg-white border border-gray-200 rounded-2xl px-3.5 h-11 shadow-2xs">
            <Search size={16} className="text-gray-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search seat, passenger, stop, or PNR..."
              className="w-full bg-transparent border-0 outline-none text-xs sm:text-sm font-medium text-gray-900"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {(['ALL', 'PENDING', 'BOARDED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-4 h-11 rounded-2xl text-xs font-extrabold border cursor-pointer transition-all ${
                  statusFilter === st
                    ? 'bg-[#F8B018] border-[#F59E0B] text-gray-950'
                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {st === 'ALL' ? 'All' : st === 'PENDING' ? 'Pending' : 'Boarded'}
              </button>
            ))}
          </div>
        </div>

        {/* Driver Main Page Passenger List */}
        {filteredPassengers.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-3xl p-10 text-center space-y-2 shadow-xs">
            <Users size={30} className="mx-auto text-gray-300" />
            <h3 className="text-sm sm:text-base font-extrabold text-gray-900 m-0">
              No Passengers in Current View
            </h3>
            <p className="text-xs text-gray-500 m-0">
              {passengers.length === 0
                ? 'No confirmed seat bookings recorded for this trip yet.'
                : 'Clear filters or switch boarding stops above to view passengers.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {filteredPassengers.map((pax) => {
              const busy = togglingSeat === pax.seatNo
              return (
                <article
                  key={`${pax.ticketNo}_${pax.seatNo}`}
                  data-testid={`driver-pax-${pax.seatNo}`}
                  className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    pax.boarded ? 'border-emerald-200 bg-emerald-50/20' : 'border-gray-200'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#FEF3C7] border border-amber-300 text-amber-950 font-black font-mono text-sm flex items-center justify-center shrink-0">
                      {pax.seatNo}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-sm sm:text-base font-extrabold text-gray-950 truncate">
                          {pax.name}
                        </strong>
                        <span className="text-[11px] font-semibold text-gray-500">
                          {pax.age}y · {pax.gender === 'female' ? 'Female' : 'Male'}
                        </span>
                      </div>

                      <div className="text-xs text-gray-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-bold text-emerald-700 inline-flex items-center gap-1">
                          <MapPin size={11} />
                          {pax.pickupStop} ({formatTime12h(pax.pickupTime, tripInfo?.travelDate)})
                        </span>
                        <span className="text-gray-300">&rarr;</span>
                        <span>{pax.dropStop}</span>
                      </div>

                      <div className="text-[11px] font-mono text-gray-400">
                        PNR: {pax.ticketNo}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {pax.mobile && (
                      <a
                        href={`tel:${pax.mobile}`}
                        className="h-10 px-3.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Phone size={13} />
                        <span>Call</span>
                      </a>
                    )}

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleBoarding(pax)}
                      className={`h-10 px-4 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                        pax.boarded
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                          : 'bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 shadow-xs'
                      }`}
                    >
                      {busy ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : pax.boarded ? (
                        <CheckCircle2 size={14} />
                      ) : (
                        <Clock size={14} />
                      )}
                      <span>{pax.boarded ? 'Boarded ✓' : 'Mark Boarded'}</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}

export default function DriverTokenPage() {
  const params = useParams<{ token?: string }>()
  const token = decodeURIComponent(String(params?.token || ''))
  return <DriverPortalClient token={token} />
}
