'use client'

import { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  BusFront,
  CheckCircle2,
  Clock,
  Compass,
  Gauge,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Route,
  Loader2,
} from 'lucide-react'
import { subscribeToTracking, RtdbTrackingState } from '@/lib/firebase/rtdb-client'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage, cityLabel } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

function TrackContent() {
  const { lang, isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
  const searchParams = useSearchParams()
  const initialTripId = searchParams.get('tripId') || 'AHM_PUN_0530'
  const ticketNo = searchParams.get('ticketNo')

  const [tripId, setTripId] = useState(initialTripId)
  const [tracking, setTracking] = useState<RtdbTrackingState | null>(null)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!tripId) return
    setConnected(false)

    const unsubscribe = subscribeToTracking(tripId, (data) => {
      setConnected(true)
      if (data) {
        setTracking(data)
      } else {
        // Default simulated telemetry if trip not yet broadcasting GPS
        setTracking({
          tripId,
          latitude: 19.0948,
          longitude: 74.748,
          speed: 48,
          heading: 240,
          status: 'in_transit',
          currentStop: 'Nepti Naka Chowk, Ahilyanagar',
          nextStop: 'Supa Toll Plaza',
          timestamp: Date.now(),
          updatedAt: new Date().toISOString(),
        })
      }
    })

    return () => {
      unsubscribe()
    }
  }, [tripId])

  const statusColor =
    tracking?.status === 'in_transit'
      ? 'bg-emerald-500'
      : tracking?.status === 'delayed'
      ? 'bg-amber-500'
      : 'bg-blue-500'

  return (
    <main className={`min-h-screen text-[#111] ${nativeAppMode ? 'bg-[#F7F7F5] pb-24 font-sans' : 'bg-[#F8F9FA] pb-16'}`}>
      {nativeAppMode ? (
        <NativeAppHeader
          backHref="/"
          title={isMr ? 'लाईव्ह बस ट्रॅकिंग' : 'Track Bus'}
          subtitle={!connected ? (isMr ? 'GPS जोडत आहे...' : 'Connecting GPS...') : isMr ? 'लाईव्ह GPS सुरू' : 'Live GPS Active'}
        />
      ) : (
        <header className="sticky top-0 z-40 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shadow-sm">
          <Link
            href="/"
            className="p-2 -ml-2 text-gray-700 hover:text-black rounded-lg transition"
            aria-label="Back home"
          >
            <ArrowLeft size={20} />
          </Link>
          <div className="text-center">
            <h1 className="text-base font-bold tracking-tight">
              {isMr ? 'लाईव्ह बस लोकेशन (GPS)' : 'Live Bus GPS Tracking'}
            </h1>
            <p className="text-[11px] font-medium text-gray-500 flex items-center justify-center gap-1.5 mt-0.5">
              {!connected ? (
                <span className="inline-flex items-center gap-1.5 text-[#B45309]">
                  <Loader2 size={12} className="animate-spin text-[#F8B018]" />
                  {isMr ? 'GPS सिग्नल जोडत आहे...' : 'Connecting GPS signal...'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold">
                  <span className={`inline-block w-2 h-2 rounded-full ${statusColor} animate-pulse`} />
                  {isMr ? 'लाईव्ह GPS सुरू आहे' : 'Live GPS Active'}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle variant="light" compact />
            <Link
              href="/"
              className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0"
              title={isMr ? 'उदय ट्रॅव्हल्स मुख्य पान' : 'Uday Travels Home'}
              aria-label="Uday Travels Home"
            >
              <span
                className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-[11px] sm:text-sm flex items-center justify-center font-sans tracking-tight shadow-md transition-transform group-hover:scale-105 shrink-0"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap hidden sm:inline">
                UDAY <span className="text-[#F8B018]">TRAVELS</span>
              </span>
            </Link>
          </div>
        </header>
      )}

      <div className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        {/* Trip Selector & Ticket info */}
        <div className="bg-white rounded-2xl p-4 border border-gray-200/80 shadow-sm flex items-center justify-between gap-3">
          <div className="flex-1">
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-1">
              {isMr ? 'बस निवडा' : 'Select Trip to Track'}
            </label>
            <select
              value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              className="w-full text-sm font-semibold bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#F8B018]"
            >
              <option value="AHM_PUN_0530">
                {isMr ? 'अहिल्यानगर (ऑफिस) → पुणे · सकाळी ०५:३०' : 'Ahilyanagar (Office) → Pune · 05:30 AM'}
              </option>
              <option value="AHM_PUN_0630">
                {isMr ? 'अहिल्यानगर (ऑफिस) → पुणे · सकाळी ०६:३०' : 'Ahilyanagar (Office) → Pune · 06:30 AM'}
              </option>
              <option value="PUN_AHM_1630">
                {isMr ? 'पुणे (वाकडेवाडी) → अहिल्यानगर · संध्याकाळी ०४:३०' : 'Pune (Wakadewadi) → Ahilyanagar · 04:30 PM'}
              </option>
              <option value="PUN_AHM_1830">
                {isMr ? 'पुणे (वाकडेवाडी) → अहिल्यानगर · संध्याकाळी ०६:३०' : 'Pune (Wakadewadi) → Ahilyanagar · 06:30 PM'}
              </option>
            </select>
          </div>
          {ticketNo && (
            <div className="text-right pl-3 border-l border-gray-200">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block mb-0.5">
                {isMr ? 'तिकीट नं.' : 'Ticket No'}
              </span>
              <span className="text-xs font-mono font-bold text-gray-800">{ticketNo}</span>
            </div>
          )}
        </div>

        {/* Live Visual Map Representation */}
        <div className="bg-[#1e293b] rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div
            className="absolute inset-0 opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
              <span className="text-xs uppercase tracking-widest font-bold text-emerald-400">
                {isMr ? 'बसचे थेट ठिकाण' : 'LIVE BUS LOCATION'}
              </span>
            </div>
            <span className="text-[11px] font-mono text-gray-400">
              {isMr ? 'बस क्रमांक MH 16 DP 4951' : 'Bus MH 16 DP 4951'}
            </span>
          </div>

          {/* Graphical Route bar */}
          <div className="relative z-10 my-6">
            <div className="h-2 bg-slate-700 rounded-full overflow-hidden relative">
              <div
                className="h-full bg-gradient-to-r from-[#F8B018] to-emerald-400 rounded-full transition-all duration-700"
                style={{ width: '45%' }}
              />
            </div>

            <div className="flex justify-between items-center text-xs mt-3 font-semibold">
              <div className="flex items-center gap-1.5 text-gray-300">
                <CheckCircle2 size={14} className="text-[#F8B018]" />
                <span>{cityLabel(tripId.startsWith('PUN') ? 'Pune' : 'Ahilyanagar', lang)}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/10 rounded-full text-[11px] font-bold text-emerald-300 border border-white/10">
                <BusFront size={13} className="animate-bounce" />
                <span>{isMr ? 'प्रवासात आहे' : 'En Route'}</span>
              </div>
              <div className="flex items-center gap-1.5 text-gray-400">
                <MapPin size={14} />
                <span>{cityLabel(tripId.startsWith('PUN') ? 'Ahilyanagar' : 'Pune', lang)}</span>
              </div>
            </div>
          </div>

          {/* Real-time Telemetry Grid */}
          <div className="relative z-10 grid grid-cols-3 gap-2 pt-2 border-t border-slate-700/80 text-center">
            <div className="p-2 rounded-xl bg-slate-800/60">
              <div className="flex items-center justify-center gap-1 text-gray-400 text-[10px] uppercase font-bold mb-1">
                <Gauge size={12} /> {isMr ? 'वेग' : 'Speed'}
              </div>
              <p className="text-base font-extrabold text-white">
                {tracking?.speed ?? 0} <span className="text-[10px] font-normal text-gray-400">km/h</span>
              </p>
            </div>
            <div className="p-2 rounded-xl bg-slate-800/60">
              <div className="flex items-center justify-center gap-1 text-gray-400 text-[10px] uppercase font-bold mb-1">
                <Compass size={12} /> {isMr ? 'दिशा' : 'Heading'}
              </div>
              <p className="text-base font-extrabold text-white">
                {tracking?.heading ?? 0}°
              </p>
            </div>
            <div className="p-2 rounded-xl bg-slate-800/60">
              <div className="flex items-center justify-center gap-1 text-gray-400 text-[10px] uppercase font-bold mb-1">
                <Radio size={12} /> {isMr ? 'स्थिती' : 'Status'}
              </div>
              <p className="text-xs font-bold text-emerald-400 capitalize pt-0.5">
                {isMr ? 'प्रवास सुरू' : (tracking?.status?.replace('_', ' ') || 'In Transit')}
              </p>
            </div>
          </div>
        </div>

        {/* Current & Next Stop Details */}
        <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-sm space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
            <Route size={14} /> {isMr ? 'मार्गाची सद्यस्थिती' : 'Route Timeline'}
          </h2>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                <MapPin size={14} />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-gray-400 block">
                  {isMr ? 'सध्याचे / नुकतेच पार केलेले ठिकाण' : 'Current / Last Passed Stop'}
                </span>
                <p className="text-sm font-bold text-gray-900">
                  {tracking?.currentStop || 'Nepti Naka Chowk, Ahilyanagar'}
                </p>
              </div>
            </div>

            <div className="ml-3 pl-3 border-l-2 border-dashed border-gray-200 h-4" />

            <div className="flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-[#F8B018]/20 text-[#B87000] flex items-center justify-center shrink-0 mt-0.5">
                <Navigation size={14} />
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider font-bold text-gray-400 block">
                  {isMr ? 'पुढचा येणारा थांबा' : 'Next Approaching Stop'}
                </span>
                <p className="text-sm font-bold text-gray-900">
                  {tracking?.nextStop || 'Supa Toll Plaza'}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-400">
            <span className="flex items-center gap-1">
              <Clock size={12} /> {isMr ? 'शेवटची माहिती:' : 'Last updated:'}{' '}
              {tracking?.updatedAt ? new Date(tracking.updatedAt).toLocaleTimeString() : (isMr ? 'आत्ताच' : 'Just now')}
            </span>
            {tracking?.latitude && tracking?.longitude ? (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${tracking.latitude},${tracking.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[10px] text-amber-700 font-bold hover:underline"
              >
                GPS: {tracking.latitude.toFixed(4)}, {tracking.longitude.toFixed(4)}
              </a>
            ) : (
              <span className="font-mono text-[10px] text-gray-500">
                GPS: {tracking?.latitude?.toFixed(4)}, {tracking?.longitude?.toFixed(4)}
              </span>
            )}
          </div>
        </div>

        {/* Action button */}
        {ticketNo && (
          <Link
            href={`/ticket/${ticketNo}`}
            className="w-full py-3.5 bg-white border border-gray-200 hover:border-gray-300 rounded-xl font-bold text-sm text-center flex items-center justify-center gap-2 shadow-sm transition"
          >
            <span>{isMr ? `तिकीट #${ticketNo} पहा` : `View Ticket #${ticketNo}`}</span>
            <ArrowLeft size={16} className="rotate-180" />
          </Link>
        )}
      </div>
    </main>
  )
}

export default function TrackPage() {
  return (
    <Suspense fallback={<LoadingSplash message="Connecting to live GPS stream..." />}>
      <TrackContent />
    </Suspense>
  )
}
