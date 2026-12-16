'use client'

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useParams } from 'next/navigation'
import {
  BusFront,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react'
import {
  scanTicketQrNative,
  startDriverBackgroundGps,
  type BackgroundGpsController,
} from '@/lib/native/capacitor-bridge'
import { formatTime12h, formatDateWithDay } from '@/lib/time/cancellation-format'
import type {
  DriverTripStage,
  ManifestPassenger,
  PickupStopSummary,
} from '@/lib/driver/manifest-service'
import { LoadingSplash } from '@/components/ui/LoadingSplash'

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
  cancelledCount?: number
  groupCount?: number
  boardingPercentage: number
  tripStage: DriverTripStage
  pickupStops: PickupStopSummary[]
  passengers: ManifestPassenger[]
}

export function DriverPortalClient({
  token,
  embedded = false,
}: {
  token: string
  embedded?: boolean
}) {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [unauthorized, setUnauthorized] = useState(false)
  const [lockedReason, setLockedReason] = useState<'TOO_EARLY' | 'EXPIRED' | null>(null)
  const [tripInfo, setTripInfo] = useState<DriverTripInfo | null>(null)
  const [windowInfo, setWindowInfo] = useState<DriverWindowInfo | null>(null)
  const [manifest, setManifest] = useState<DriverManifestData | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'NOT_BOARDED' | 'BOARDED'>('ALL')
  const [selectedStop, setSelectedStop] = useState<string>('ALL')
  const [savingSeat, setSavingSeat] = useState<string | null>(null)
  const [updatingStage, setUpdatingStage] = useState(false)
  const [showCancelled, setShowCancelled] = useState(false)

  // Native QR Ticket Scanner & Verification state
  const [qrVerifying, setQrVerifying] = useState(false)
  const [qrManualOpen, setQrManualOpen] = useState(false)
  const [qrManualInput, setQrManualInput] = useState('')
  const [qrResult, setQrResult] = useState<{
    verified: boolean
    message: string
    ticketNo?: string
    seats?: string[]
    pickupStop?: string
  } | null>(null)

  // Live Background GPS Tracking state
  const [gpsEnabled, setGpsEnabled] = useState(false)
  const [gpsManualPaused, setGpsManualPaused] = useState(false)
  const [gpsCoords, setGpsCoords] = useState<{
    latitude: number
    longitude: number
    speedKmh: number
    updatedAt: string
  } | null>(null)
  const [gpsError, setGpsError] = useState<string | null>(null)
  const gpsControllerRef = useRef<BackgroundGpsController | null>(null)

  const loadDriverManifest = useCallback(
    async (background = false) => {
      if (!background) setLoading(true)
      else setRefreshing(true)
      if (!background) setErrorMsg('')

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
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadDriverManifest(true)
      }
    }, 4000)
    return () => clearInterval(timer)
  }, [loadDriverManifest])

  const submitQrVerification = useCallback(
    async (rawQrData: string) => {
      const cleaned = rawQrData.trim()
      if (!cleaned) return
      setQrVerifying(true)
      setQrResult(null)
      setErrorMsg('')
      try {
        const res = await fetch('/api/driver/verify-qr', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Driver-Token': token,
          },
          body: JSON.stringify({ token, qrData: cleaned, markBoarded: true }),
        })
        const data = await res.json().catch(() => null)
        if (!res.ok || !data?.verified) {
          setQrResult({
            verified: false,
            message: data?.error?.message || data?.message || 'Ticket verification failed.',
            ticketNo: data?.ticketNo,
          })
          return
        }
        setQrResult({
          verified: true,
          message: data.message || `Verified & Boarded ${data.ticketNo}`,
          ticketNo: data.ticketNo,
          seats: data.seats,
          pickupStop: data.pickupStop,
        })
        setQrManualOpen(false)
        setQrManualInput('')
        await loadDriverManifest(true)
      } catch (err: any) {
        setQrResult({
          verified: false,
          message: err?.message || 'Network error verifying QR ticket.',
        })
      } finally {
        setQrVerifying(false)
      }
    },
    [token, loadDriverManifest]
  )

  const handleScanQrClick = async () => {
    setQrResult(null)
    const scanRes = await scanTicketQrNative()
    if (scanRes.ok) {
      await submitQrVerification(scanRes.qrData)
      return
    }
    if (scanRes.reason === 'UNAVAILABLE') {
      // Browser / desktop fallback: open manual PNR or QR token verification box
      setQrManualOpen((v) => !v)
      return
    }
    if (scanRes.reason !== 'CANCELLED' && scanRes.message) {
      setQrResult({ verified: false, message: scanRes.message })
    }
  }

  // Background GPS Lifecycle: Auto-start when Driver marks trip DEPARTED (stop on COMPLETED/unmount)
  const shouldBroadcastGps = Boolean(
    !embedded &&
      !tripInfo?.adminPreview &&
      tripInfo?.tripId &&
      manifest?.tripStage === 'DEPARTED' &&
      !gpsManualPaused
  )

  useEffect(() => {
    let active = true
    if (!shouldBroadcastGps || !tripInfo?.tripId) {
      if (gpsControllerRef.current) {
        void gpsControllerRef.current.stop()
        gpsControllerRef.current = null
      }
      setGpsEnabled(false)
      return
    }

    setGpsError(null)
    void startDriverBackgroundGps({
      tripId: tripInfo.tripId,
      driverToken: token,
      onPosition: (coords) => {
        if (!active) return
        setGpsEnabled(true)
        setGpsCoords(coords)
        setGpsError(null)
      },
      onError: (msg) => {
        if (!active) return
        setGpsError(msg)
      },
    }).then((controller) => {
      if (!active) {
        void controller?.stop()
        return
      }
      gpsControllerRef.current = controller
      if (controller) setGpsEnabled(true)
    })

    return () => {
      active = false
      if (gpsControllerRef.current) {
        void gpsControllerRef.current.stop()
        gpsControllerRef.current = null
      }
    }
  }, [shouldBroadcastGps, tripInfo?.tripId, token])

  const handleSetBoarding = async (pax: ManifestPassenger, targetBoarded: boolean) => {
    if (pax.status === 'NOT_COMING') return
    if (pax.boarded === targetBoarded) return

    const previousManifest = manifest
    setSavingSeat(pax.seatNo)
    setErrorMsg('')
    setActionNotice(null)

    // Optimistic update so mobile taps feel instantaneous and reliable even on weak networks
    setManifest((prev) => {
      if (!prev) return prev
      const updatedPax = prev.passengers.map((p) =>
        p.ticketNo === pax.ticketNo && p.seatNo === pax.seatNo
          ? { ...p, boarded: targetBoarded }
          : p
      )
      const coming = updatedPax.filter((p) => p.status !== 'NOT_COMING')
      const boardedCount = coming.filter((p) => p.boarded).length
      const pendingBoarding = Math.max(0, coming.length - boardedCount)
      const boardingPercentage =
        coming.length > 0 ? Math.round((boardedCount / coming.length) * 100) : 0

      const updatedStops = prev.pickupStops.map((st) => {
        const atStop = coming.filter((p) => p.pickupStop === st.stopName)
        const bCount = atStop.filter((p) => p.boarded).length
        return {
          ...st,
          total: atStop.length,
          boarded: bCount,
          pending: Math.max(0, atStop.length - bCount),
        }
      })

      return {
        ...prev,
        boardedCount,
        pendingBoarding,
        boardingPercentage,
        pickupStops: updatedStops,
        passengers: updatedPax,
      }
    })

    try {
      const res = await fetch('/api/driver/manifest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          action: 'BOARDING',
          seatNo: pax.seatNo,
          ticketNo: pax.ticketNo,
          boarded: targetBoarded,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Could not update boarding status')
      }
      setActionNotice(
        `${pax.name} (${pax.seatNo}) → ${targetBoarded ? 'Boarded ✓' : 'Not Boarded'}`
      )
      await loadDriverManifest(true)
    } catch (err: any) {
      if (previousManifest) setManifest(previousManifest)
      setErrorMsg(err?.message || 'Network error saving boarding status. Please tap again.')
    } finally {
      setSavingSeat(null)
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

  const allPassengers = manifest?.passengers || []
  const comingPassengers = useMemo(
    () => allPassengers.filter((p) => p.status !== 'NOT_COMING'),
    [allPassengers]
  )
  const cancelledPassengers = useMemo(
    () => allPassengers.filter((p) => p.status === 'NOT_COMING'),
    [allPassengers]
  )

  const filteredPassengers = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return comingPassengers.filter((p) => {
      if (statusFilter === 'NOT_BOARDED' && p.boarded) return false
      if (statusFilter === 'BOARDED' && !p.boarded) return false
      if (selectedStop !== 'ALL' && p.pickupStop !== selectedStop) return false
      if (q) {
        const hay = `${p.name} ${p.mobile} ${p.seatNo} ${p.pickupStop} ${p.ticketNo}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [comingPassengers, statusFilter, selectedStop, searchQuery])

  if (loading) {
    if (embedded) {
      return (
        <div className="py-12 text-center text-xs font-bold text-gray-500">
          Loading Driver Boarding Sheet...
        </div>
      )
    }
    return <LoadingSplash message="Verifying Driver Access..." />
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
            This driver portal link is invalid or unauthorized. Please ask Admin Dispatch for a fresh driver link.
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
                Passenger list and boarding sheet release 1 hour before departure.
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

  return (
    <main
      className={
        embedded
          ? 'w-full text-gray-950 font-jakarta'
          : 'min-h-screen bg-[#F5F7FA] text-gray-950 pb-16 font-jakarta'
      }
    >
      {/* Compact Sticky Mobile Driver Bar */}
      {!embedded && (
        <header className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-xs px-3.5 py-2.5 sm:px-6">
          <div className="max-w-3xl mx-auto flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-9 h-9 rounded-xl bg-[#F8B018] flex items-center justify-center font-black text-xs shrink-0"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19' }}
              >
                UT
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-sm text-gray-950 truncate">
                    DRIVER PANEL
                  </span>
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                  {tripInfo?.adminPreview && (
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                      Preview
                    </span>
                  )}
                </div>
                {tripInfo && (
                  <span className="text-[11px] font-mono font-bold text-gray-600 block truncate">
                    {tripInfo.origin} → {tripInfo.destination} · {formatTime12h(tripInfo.departureTime, tripInfo.travelDate)}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => loadDriverManifest(true)}
              disabled={refreshing}
              className="h-9 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>Sync</span>
            </button>
          </div>
        </header>
      )}

      <div
        className={
          embedded
            ? 'w-full space-y-4'
            : 'max-w-3xl mx-auto px-3.5 sm:px-6 py-4 space-y-4'
        }
      >
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {actionNotice && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-extrabold flex items-center justify-between gap-2">
            <span>{actionNotice}</span>
            <button
              type="button"
              onClick={() => setActionNotice(null)}
              className="text-emerald-700 underline cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Trip Header + 3 Core Counters */}
        {tripInfo && manifest && (
          <section className="bg-white border border-gray-200 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xs space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <BusFront size={15} className="text-[#D97706]" />
                  <strong className="font-mono text-sm sm:text-base font-black text-gray-950">
                    {manifest.busNumber}
                  </strong>
                  <span className="text-xs font-bold text-gray-500 flex items-center gap-1">
                    <Calendar size={11} />
                    {formatDateWithDay(tripInfo.travelDate)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl">
                {(
                  [
                    { id: 'BOARDING', label: 'Boarding' },
                    { id: 'DEPARTED', label: 'On Trip' },
                    { id: 'COMPLETED', label: 'Done' },
                  ] as const
                ).map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={updatingStage}
                    onClick={() => handleStageChange(stage.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-all ${
                      manifest.tripStage === stage.id
                        ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                        : 'text-gray-600 hover:text-gray-950'
                    }`}
                  >
                    {stage.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Total Pax
                </span>
                <strong className="text-xl sm:text-2xl font-black text-gray-950 font-mono">
                  {comingPassengers.length}
                </strong>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Boarded
                </span>
                <strong className="text-xl sm:text-2xl font-black text-emerald-900 font-mono">
                  {manifest.boardedCount}
                </strong>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-center">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800">
                  Not Boarded
                </span>
                <strong className="text-xl sm:text-2xl font-black text-amber-950 font-mono">
                  {manifest.pendingBoarding}
                </strong>
              </div>
            </div>

            {/* Driver Quick Controls: Native QR Ticket Scanner & Background GPS Status */}
            {!embedded && (
              <div className="pt-1 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={qrVerifying}
                    onClick={() => void handleScanQrClick()}
                    className="min-h-[44px] px-4 rounded-xl bg-gray-950 hover:bg-black text-amber-400 font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-xs"
                  >
                    <QrCode size={15} />
                    <span>{qrVerifying ? 'Verifying QR...' : 'Scan / Verify Ticket QR'}</span>
                  </button>

                  {manifest.tripStage === 'DEPARTED' ? (
                    <button
                      type="button"
                      onClick={() => setGpsManualPaused((v) => !v)}
                      className={`min-h-[44px] px-4 rounded-xl border font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
                        gpsEnabled && !gpsManualPaused
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-gray-50 border-gray-300 text-gray-800'
                      }`}
                    >
                      <Radio size={14} className={gpsEnabled && !gpsManualPaused ? 'text-emerald-600 animate-pulse' : 'text-gray-500'} />
                      <span>
                        {gpsManualPaused
                          ? 'GPS Paused (Tap to Resume)'
                          : gpsCoords
                          ? `Live GPS On (${gpsCoords.speedKmh} km/h)`
                          : 'Broadcasting Live GPS...'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setGpsManualPaused(false)
                        void handleStageChange('DEPARTED')
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
                    >
                      <Navigation size={14} className="text-[#D97706]" />
                      <span>Start Trip &amp; Live GPS</span>
                    </button>
                  )}
                </div>

                {gpsError && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-900">
                    {gpsError}
                  </div>
                )}

                {qrManualOpen && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void submitQrVerification(qrManualInput)
                    }}
                    className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      value={qrManualInput}
                      onChange={(e) => setQrManualInput(e.target.value)}
                      placeholder="Enter Ticket No / QR Code (e.g. UT-PA-SMP001)"
                      className="flex-1 h-10 px-3 rounded-xl border border-gray-300 bg-white font-mono text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
                    />
                    <button
                      type="submit"
                      disabled={qrVerifying || !qrManualInput.trim()}
                      className="h-10 px-4 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Camera size={13} />
                      <span>Verify &amp; Board</span>
                    </button>
                  </form>
                )}

                {qrResult && (
                  <div
                    className={`rounded-2xl border p-3 text-xs font-bold flex items-start justify-between gap-2 ${
                      qrResult.verified
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                        : 'bg-rose-50 border-rose-300 text-rose-900'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="font-black">
                        {qrResult.verified ? '✓ QR Ticket Verified' : '✕ Verification Rejected'}
                      </div>
                      <div>{qrResult.message}</div>
                      {qrResult.verified && qrResult.pickupStop && (
                        <div className="text-[11px] text-emerald-800">
                          Pickup: {qrResult.pickupStop} {qrResult.seats?.length ? `· Seats: ${qrResult.seats.join(', ')}` : ''}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setQrResult(null)}
                      className="text-[11px] underline shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* UPSIDE PICKUP POINTS COUNT COLUMN / GRID */}
        {manifest && (
          <section
            aria-label="Pickup Point Passenger Counts"
            className="bg-white border border-gray-200 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin size={15} className="text-[#D97706]" />
                <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-gray-950 m-0">
                  Pickup Points · Passenger Count
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStop('ALL')}
                className={`px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                  selectedStop === 'ALL'
                    ? 'bg-gray-950 border-gray-950 text-white'
                    : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                }`}
              >
                All ({comingPassengers.length})
              </button>
            </div>

            {manifest.pickupStops.length === 0 ? (
              <p className="text-xs font-semibold text-gray-500 m-0">
                No pickup point bookings on this bus yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {manifest.pickupStops.map((st) => {
                  const active = selectedStop === st.stopName
                  return (
                    <button
                      key={st.stopName}
                      type="button"
                      onClick={() =>
                        setSelectedStop((prev) => (prev === st.stopName ? 'ALL' : st.stopName))
                      }
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-amber-50 border-2 border-[#F8B018] shadow-xs'
                          : 'bg-gray-50/70 border-gray-200 hover:border-amber-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <strong className="text-xs sm:text-sm font-black text-gray-950 truncate">
                          {st.stopName}
                        </strong>
                        <span className="px-2 py-0.5 rounded-full bg-[#F8B018] text-gray-950 font-mono text-xs font-black shrink-0">
                          {st.total}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold mt-1.5">
                        <span className="text-gray-500">
                          {formatTime12h(st.pickupTime, tripInfo?.travelDate)}
                        </span>
                        <span className="text-emerald-700">
                          {st.boarded} ✓ · <span className="text-amber-800">{st.pending} left</span>
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* Quick Search & Filter Tabs */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1 flex items-center gap-2 bg-white border border-gray-200 rounded-2xl px-3.5 h-11 shadow-2xs">
            <Search size={16} className="text-gray-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, mobile number, seat, or stop..."
              className="w-full bg-transparent border-0 outline-none text-xs sm:text-sm font-semibold text-gray-900"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'ALL', label: 'All' },
                { id: 'NOT_BOARDED', label: 'Not Boarded' },
                { id: 'BOARDED', label: 'Boarded' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 h-11 rounded-2xl text-xs font-extrabold border cursor-pointer transition-all ${
                  statusFilter === tab.id
                    ? 'bg-[#F8B018] border-[#F59E0B] text-gray-950'
                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile-First Systematic List: Sr No · Name · Phone · Clickable Boarded / Not Boarded */}
        {filteredPassengers.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center space-y-2 shadow-xs">
            <Users size={28} className="mx-auto text-gray-300" />
            <h3 className="text-sm font-extrabold text-gray-900 m-0">
              No Passengers in Current View
            </h3>
            <p className="text-xs text-gray-500 m-0">
              {comingPassengers.length === 0
                ? 'No confirmed bookings recorded for this departure yet.'
                : 'Clear search or pickup point filter above to view all passengers.'}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredPassengers.map((pax, idx) => {
              const busy = savingSeat === pax.seatNo
              return (
                <article
                  key={`${pax.ticketNo}_${pax.seatNo}`}
                  data-testid={`driver-pax-${pax.seatNo}`}
                  className={`rounded-2xl border bg-white p-3.5 sm:p-4 shadow-xs transition-all space-y-3 ${
                    pax.boarded
                      ? 'border-emerald-300 bg-emerald-50/25'
                      : 'border-gray-200'
                  }`}
                >
                  {/* Top Info Row: Sr No, Name, Phone, Pickup Point */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-gray-900 text-white font-mono font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                        {pax.srNo || idx + 1}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-sm sm:text-base font-black text-gray-950">
                            {pax.name}
                          </strong>
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-950 font-mono text-xs font-black">
                            {pax.seatNo}
                          </span>
                          {pax.isGroupBooking && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-extrabold">
                              Group ({pax.ticketTotalSeats})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="font-bold text-gray-700 inline-flex items-center gap-1">
                            <MapPin size={12} className="text-[#D97706]" />
                            {pax.pickupStop} ({formatTime12h(pax.pickupTime, tripInfo?.travelDate)})
                          </span>
                        </div>
                      </div>
                    </div>

                    {pax.mobile && (
                      <a
                        href={`tel:${pax.mobile}`}
                        className="px-2.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-800 font-mono font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Phone size={12} />
                        <span>{pax.mobile}</span>
                      </a>
                    )}
                  </div>

                  {/* Mobile-Friendly 1-Tap Boarded / Not Boarded Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetBoarding(pax, true)}
                      className={`min-h-[44px] rounded-xl font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                        pax.boarded
                          ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300'
                          : 'bg-white border border-gray-300 text-gray-800 hover:bg-emerald-50 hover:border-emerald-300'
                      }`}
                    >
                      <CheckCircle2 size={15} />
                      <span>Boarded</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetBoarding(pax, false)}
                      className={`min-h-[44px] rounded-xl font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 ${
                        !pax.boarded
                          ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-300'
                          : 'bg-white border border-gray-300 text-gray-700 hover:bg-rose-50 hover:border-rose-300'
                      }`}
                    >
                      <XCircle size={15} />
                      <span>Not Boarded</span>
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Cancelled / Not Coming Summary Drawer at bottom (keeps main checklist clean) */}
        {cancelledPassengers.length > 0 && (
          <div className="rounded-2xl bg-white border border-rose-200 p-4 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowCancelled((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-extrabold text-rose-800 cursor-pointer"
            >
              <span>Cancelled / Not Coming ({cancelledPassengers.length})</span>
              <span className="underline">{showCancelled ? 'Hide' : 'View'}</span>
            </button>
            {showCancelled && (
              <div className="space-y-1.5 pt-2 border-t border-rose-100">
                {cancelledPassengers.map((cp) => (
                  <div
                    key={`cancelled_${cp.ticketNo}_${cp.seatNo}`}
                    className="flex items-center justify-between text-xs text-rose-900 bg-rose-50/50 px-3 py-2 rounded-xl"
                  >
                    <span className="font-bold">
                      {cp.seatNo} · {cp.name} ({cp.pickupStop})
                    </span>
                    <span className="font-mono text-[11px]">{cp.mobile}</span>
                  </div>
                ))}
              </div>
            )}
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
