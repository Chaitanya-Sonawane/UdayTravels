'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowLeftRight,
  BusFront,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Home,
  Loader2,
  MapPin,
  Menu,
  MessageCircle,
  Pencil,
  Receipt,
  Ticket as TicketIcon,
  UserRound,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { getTicket } from '@/lib/mock-tickets'
import { CancelBookingButton } from '@/components/ui/CancelBookingButton'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { CancellationModal } from '@/components/cancellation/CancellationModal'
import { subscribeToAuth, signOutUser, fetchCurrentProfile } from '@/lib/auth/client-auth'
import { isNativeCapacitor, saveAndSharePdfNative } from '@/lib/native/capacitor-bridge'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import { shareTicketPdfToWhatsApp } from '@/lib/client/whatsapp-share'
import { EditTicketDetailsModal } from '@/components/admin/EditTicketDetailsModal'
import { User } from 'firebase/auth'
import NavDrawer from '@/components/navigation/NavDrawer'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import { getStopMapUrl } from '@/lib/routes/stop-locations'

function addMinutesToTimeStr(timeStr: string, minutesToAdd: number): string {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)
  if (!match) return timeStr
  let h = parseInt(match[1] || '0', 10)
  const m = parseInt(match[2] || '0', 10)
  const mer = match[3]?.toUpperCase()
  if (mer === 'PM' && h < 12) h += 12
  if (mer === 'AM' && h === 12) h = 0
  const total = (((h * 60 + m + minutesToAdd) % (24 * 60)) + 24 * 60) % (24 * 60)
  const nh = Math.floor(total / 60)
  const nm = total % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

function formatHhMm(timeStr?: string): string {
  if (!timeStr) return '00:00'
  return addMinutesToTimeStr(timeStr, 0)
}

function formatGenderBadge(gender?: string, isMr = false): string {
  const g = String(gender || '').trim().toLowerCase()
  if (g === 'female' || g === 'f') return isMr ? 'महिला' : 'F Female'
  if (g === 'male' || g === 'm') return isMr ? 'पुरुष' : 'M Male'
  if (!g) return isMr ? 'प्रवासी' : 'Passenger'
  return `${g.charAt(0).toUpperCase()} ${g.charAt(0).toUpperCase()}${g.slice(1)}`
}

function isLocalTicketCancelled(ticketNo?: string): boolean {
  if (typeof window === 'undefined' || !ticketNo) return false
  try {
    const local = localStorage.getItem(`uday_ticket_${ticketNo}`)
    if (local) {
      const parsed = JSON.parse(local)
      const ls = String(parsed.status || '').trim().toUpperCase()
      if (ls === 'CANCELLED' || ls === 'CANCELED' || parsed.cancelledAt) {
        return true
      }
    }
    const cancelledList = JSON.parse(localStorage.getItem('uday_cancelled_tickets') || '[]')
    if (Array.isArray(cancelledList) && cancelledList.includes(ticketNo)) {
      return true
    }
  } catch {}
  return false
}

function isTicketCancelled(t: any): boolean {
  if (!t) return false
  const s = String(t.status || '').trim().toUpperCase()
  if (
    s === 'CANCELLED' ||
    s === 'CANCELED' ||
    s === 'REFUND_INITIATED' ||
    s === 'REFUNDED'
  ) {
    return true
  }
  if (t.cancelledAt || t.cancellationReason || t.cancellationSource) {
    return true
  }
  return false
}

const dateShort = (value: string) => {
  if (!value) return ''
  try {
    return new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return value
  }
}

export default function TicketPage() {
  const { lang, isMr } = useUserLanguage()
  const { ticketNo } = useParams<{ ticketNo: string }>()
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState(false)
  const [cancelModal, setCancelModal] = useState(false)
  const [editModal, setEditModal] = useState(false)

  const [ticket, setTicket] = useState<any>(() => {
    if (!ticketNo) return null
    return getTicket(String(ticketNo)) || null
  })
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [sharingWhatsApp, setSharingWhatsApp] = useState(false)

  const [sheet, setSheet] = useState(false)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [userName, setUserName] = useState<string>('')

  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        try {
          const { profile } = await fetchCurrentProfile()
          if (profile?.name) setUserName(profile.name)
        } catch {}
      } else {
        setCurrentUser(null)
        setUserName('')
      }
    })
    return () => unsub()
  }, [])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setSheet(false)
  }

  useEffect(() => {
    if (typeof window !== 'undefined' && ticketNo) {
      try {
        const cached = localStorage.getItem(`uday_ticket_${ticketNo}`)
        if (cached) {
          const parsed = JSON.parse(cached)
          if (isTicketCancelled(parsed) || isLocalTicketCancelled(ticketNo)) {
            parsed.status = 'CANCELLED'
          }
          setTicket(parsed)
          setLoading(false)
        } else if (isLocalTicketCancelled(ticketNo)) {
          setTicket((prev: any) => (prev ? { ...prev, status: 'CANCELLED' } : prev))
        }
      } catch {}
    }
  }, [ticketNo])

  useEffect(() => {
    let active = true
    let retries = 0
    const maxRetries = 4

    async function fetchLiveTicket() {
      if (!ticketNo) return
      try {
        const headers = await getApiAuthHeaders()
        const search = typeof window !== 'undefined' ? window.location.search : ''
        const res = await fetch(`/api/tickets/${encodeURIComponent(String(ticketNo))}${search}`, {
          headers,
          credentials: 'include',
          cache: 'no-store',
        })
        if (res.ok) {
          const liveData = await res.json()
          if (active && liveData) {
            if (isTicketCancelled(liveData)) {
              liveData.status = 'CANCELLED'
            }
            setAccessDenied(false)
            setTicket(liveData)
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(`uday_ticket_${ticketNo}`, JSON.stringify(liveData))
              } catch {}
            }
            setLoading(false)
            return
          }
        } else if (res.status === 401 || res.status === 403) {
          if (active) {
            setAccessDenied(true)
            setTicket(null)
            setLoading(false)
          }
          return
        } else if (res.status === 404) {
          retries = maxRetries
        }
      } catch {}

      if (active && retries < maxRetries) {
        retries++
        setTimeout(fetchLiveTicket, 700 * retries)
        return
      }

      if (active) {
        if (typeof window !== 'undefined') {
          try {
            const cached = localStorage.getItem(`uday_ticket_${ticketNo}`)
            if (cached) {
              const parsed = JSON.parse(cached)
              if (isTicketCancelled(parsed)) parsed.status = 'CANCELLED'
              setTicket(parsed)
              setLoading(false)
              return
            }
            const myTickets = JSON.parse(localStorage.getItem('uday_my_tickets') || '[]')
            const match = myTickets.find(
              (x: any) => String(x.ticketNo || '').toUpperCase() === String(ticketNo || '').toUpperCase()
            )
            if (match) {
              if (isTicketCancelled(match)) match.status = 'CANCELLED'
              setTicket(match)
              setLoading(false)
              return
            }
          } catch {}
        }
        setLoading(false)
      }
    }
    fetchLiveTicket()
    return () => {
      active = false
    }
  }, [ticketNo])

  if (!ticket && !loading) {
    return (
      <main className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4 font-jakarta">
        <div className="text-center max-w-sm bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
          <TicketIcon size={42} className="mx-auto text-amber-500 mb-2" />
          <h1 className="text-lg font-bold text-gray-900">
            {accessDenied
              ? (isMr ? `${ticketNo} साठी पडताळणी आवश्यक आहे` : `Verification required for ${ticketNo}`)
              : (isMr ? `${ticketNo} क्रमांकाचे तिकीट सापडले नाही` : `No booking found for ${ticketNo}`)}
          </h1>
          {accessDenied && (
            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
              {isMr
                ? 'कृपया बुकिंग केलेल्या खात्यातून लॉगिन करा किंवा तिकीट लिंक उघडा.'
                : 'Sign in with the booking account or open the full ticket link with token/mobile proof.'}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 w-full mt-4">
            {accessDenied ? (
              <Link
                className="py-2.5 px-4 rounded-xl bg-[#F8B018] text-[#0B0F19] font-bold text-xs flex items-center justify-center gap-1.5 w-full"
                href={`/login?redirect=${encodeURIComponent(`/ticket/${String(ticketNo || '')}`)}`}
              >
                <UserRound size={15} />
                <span>{isMr ? 'लॉगिन करा' : 'Sign In to View Ticket'}</span>
              </Link>
            ) : (
              <Link
                className="py-2.5 px-4 rounded-xl bg-[#F8B018] text-[#0B0F19] font-bold text-xs flex items-center justify-center gap-1.5 w-full"
                href="/"
              >
                <Home size={15} />
                <span>{isMr ? 'मुख्य पानावर जा' : 'Back to Home'}</span>
              </Link>
            )}
            <Link
              className="py-2.5 px-4 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs flex items-center justify-center w-full"
              href={accessDenied ? '/' : '/bookings'}
            >
              {accessDenied
                ? (isMr ? 'मुख्य पानावर जा' : 'Back to Home')
                : (isMr ? 'सर्व तिकिटे पहा' : 'View all bookings')}
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (!ticket) {
    return <LoadingSplash message={isMr ? 'तुमचे तिकीट उघडत आहे...' : 'Loading your ticket...'} />
  }

  const passengers = Array.isArray(ticket.passengers) ? ticket.passengers : []
  const paxCount = passengers.length || ticket.fare?.seats || 1
  const perSeatRupees =
    ticket.fare?.perSeatPaise !== undefined
      ? ticket.fare.perSeatPaise / 100
      : ticket.fare?.perSeat || 200
  const totalRupees =
    ticket.fare?.totalPaise !== undefined
      ? ticket.fare.totalPaise / 100
      : ticket.fare?.total || perSeatRupees * paxCount

  const isCancelled = isTicketCancelled(ticket)
  const rawPickupTime = ticket.pickup?.time || ticket.pickup?.pickupTime || '05:30'
  const rawDropTime = ticket.drop?.time || ticket.drop?.dropTime || addMinutesToTimeStr(rawPickupTime, 195)
  const pickupTimeHhMm = formatHhMm(rawPickupTime)
  const dropTimeHhMm = formatHhMm(rawDropTime)
  const reportByTimeHhMm = addMinutesToTimeStr(pickupTimeHhMm, -15)

  const fromCity = ticket.route?.from || 'Ahilyanagar'
  const toCity = ticket.route?.to || 'Pune'
  const busTypeLabel = ticket.busType || ticket.seatLayout || '3+2 Seater'
  const busNameLabel = ticket.busName || 'Uday Express'

  const copyTicket = () => {
    navigator.clipboard?.writeText(ticket.ticketNo)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  return (
    <main className="ticket-page min-h-screen bg-[#EFEFEF] text-[#0F172A] font-jakarta pb-16">
      {/* Top Navbar */}
      <header className="availability-header sticky top-0 z-50 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shadow-xs font-jakarta">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/bookings"
            aria-label="Back to bookings"
            className="ticket-header-back p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl transition-colors cursor-pointer"
            title="Back to bookings"
          >
            <ArrowLeft size={18} />
          </Link>
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0" aria-label="Uday Travels Home">
            <span
              className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
              style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
              UDAY <span className="text-[#F8B018]">TRAVELS</span>
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <nav className="hidden items-center gap-5 text-xs uppercase tracking-[0.14em] text-gray-700 md:flex">
            <Link href="/availability" className="font-bold text-[#D97706] hover:text-[#B45309]">
              {isMr ? 'सीट बुक करा' : 'Book a seat'}
            </Link>
            <Link href="/about" className="hover:text-[#D97706] transition-colors">
              {isMr ? 'आमची माहिती' : 'About Us'}
            </Link>
            <Link href="/policies" className="hover:text-[#D97706] transition-colors">
              {isMr ? 'नियम' : 'Policies'}
            </Link>
            <Link href="/contact" className="hover:text-[#D97706] transition-colors">
              {isMr ? 'संपर्क' : 'Contact Us'}
            </Link>
            <button
              type="button"
              onClick={() => setSheet(true)}
              className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-sm cursor-pointer !w-auto !h-9"
            >
              <UserRound size={14} className="stroke-[2.2]" />
              <span>{currentUser ? (userName || (isMr ? 'माझे खाते' : 'My Account')) : (isMr ? 'खाते' : 'Account')}</span>
              <ChevronDown size={13} className="opacity-75" />
            </button>
          </nav>
          <LanguageToggle variant="light" compact />
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label={isMr ? 'मेनू उघडा' : 'Open menu'}
            className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
          >
            <Menu size={24} />
          </button>
        </div>
      </header>

      <div className="ticket-shell w-full max-w-[1360px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-8">
        <div className="w-full lg:grid lg:grid-cols-12 lg:gap-8 xl:gap-10 lg:items-start">
          {/* Left Primary Column (8/12 on Laptop): Horizontal Boarding Pass on Laptop + Vertical Perforated Receipt on Mobile + Action Buttons */}
          <div className="lg:col-span-8 space-y-5">
            <article className="w-full max-w-[440px] mx-auto md:max-w-none drop-shadow-[0_14px_34px_rgba(15,23,42,0.10)] md:drop-shadow-none">
              {/* Mobile-only Top Scalloped Perforated Edge */}
              <div
                aria-hidden="true"
                className="h-3 w-full md:hidden"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 8px 0px, transparent 5px, #ffffff 5.5px)',
                  backgroundSize: '16px 12px',
                  backgroundRepeat: 'repeat-x',
                }}
              />

              <div className="bg-white md:rounded-3xl md:border md:border-gray-200/95 md:shadow-md md:overflow-hidden">
                {/* 1. Ticket Brand Top Bar (Laptop keeps status inline cleanly) */}
                <div className="px-5 sm:px-7 pt-2 md:pt-4 pb-3.5 border-b border-gray-200 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Link
                      href="/bookings"
                      aria-label={isMr ? 'तिकिटांकडे परत' : 'Back'}
                      className="text-gray-900 hover:text-[#D97706] transition-colors"
                    >
                      <ArrowLeft size={18} strokeWidth={2.2} />
                    </Link>
                    <span className="font-extrabold text-sm sm:text-[15px] tracking-wide text-gray-900 uppercase">
                      {isMr ? 'उदय ट्रॅव्हल्स' : 'UDAY TRAVELS'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="hidden md:flex items-center gap-2">
                      {isCancelled ? (
                        <XCircle size={18} className="text-rose-600 shrink-0" strokeWidth={2} />
                      ) : (
                        <CheckCircle2 size={18} className="text-gray-900 shrink-0" strokeWidth={1.9} />
                      )}
                      <span
                        className={`text-sm font-bold ${
                          isCancelled ? 'text-rose-700' : 'text-gray-900'
                        }`}
                      >
                        {isCancelled ? (isMr ? 'तिकीट रद्द केले आहे' : 'Booking cancelled') : (isMr ? 'तिकीट पक्के झाले आहे' : 'Booking confirmed')}
                      </span>
                    </div>
                    {isCancelled && (
                      <span
                        data-testid="ticket-status-badge"
                        className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 font-black text-[10px] uppercase tracking-wider"
                      >
                        {isMr ? 'रद्द' : 'CANCELLED'}
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. Mobile-only Confirmation Status Row */}
                <div className="md:hidden px-5 py-4 flex items-center gap-3">
                  {isCancelled ? (
                    <XCircle size={24} className="text-rose-600 shrink-0" strokeWidth={1.9} />
                  ) : (
                    <CheckCircle2 size={24} className="text-gray-900 shrink-0" strokeWidth={1.7} />
                  )}
                  <h1
                    className={`text-lg font-bold tracking-tight ${
                      isCancelled ? 'text-rose-700' : 'text-gray-900'
                    }`}
                  >
                    {isCancelled ? (isMr ? 'तिकीट रद्द केले आहे' : 'Booking cancelled') : (isMr ? 'तिकीट पक्के झाले आहे' : 'Booking confirmed')}
                  </h1>
                </div>

                {/* 3. Full-Width Amber Gold PNR Strip */}
                <div
                  className={`px-5 sm:px-7 py-4 flex items-center justify-between gap-4 ${
                    isCancelled ? 'bg-rose-600' : 'bg-[#F8B018]'
                  }`}
                >
                  <div>
                    <span className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.12em] text-amber-50/95">
                      {isMr ? 'तिकीट क्रमांक (PNR)' : 'TICKET NO. (PNR)'}
                    </span>
                    <button
                      type="button"
                      onClick={copyTicket}
                      aria-label={`Copy Ticket Number ${ticket.ticketNo}`}
                      className="mt-1 inline-flex items-center gap-2.5 text-left group cursor-pointer bg-transparent border-0 p-0"
                    >
                      <strong className="font-mono text-2xl sm:text-[27px] font-black tracking-wide text-white leading-none">
                        {ticket.ticketNo}
                      </strong>
                      <Copy
                        size={15}
                        className={copied ? 'text-white' : 'text-white/75 group-hover:text-white transition-colors'}
                      />
                      {copied && (
                        <span className="text-[11px] font-bold text-white bg-black/20 px-2 py-0.5 rounded-full">
                          {isMr ? 'कॉपी झाले' : 'Copied'}
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="hidden md:flex items-center gap-2.5 shrink-0">
                    <span className="px-3 py-1 rounded-full bg-white/20 border border-white/40 text-white text-xs font-bold whitespace-nowrap">
                      {busTypeLabel}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-white text-gray-950 text-[11px] font-black uppercase tracking-wider">
                      {isCancelled ? (isMr ? 'रद्द' : 'CANCELLED') : (isMr ? 'पैसे भरले' : 'PAID')}
                    </span>
                  </div>
                </div>

                {/* 4. Horizontal Split Ticket Body on Laptop (8/12 Main + 4/12 QR Stub) / Stacked on Mobile */}
                <div className="relative grid grid-cols-1 md:grid-cols-12">
                  {/* Decorative horizontal boarding-pass cutout notches on Laptop */}
                  <span
                    aria-hidden="true"
                    className="hidden md:block absolute -left-3.5 top-[56%] w-7 h-7 rounded-full bg-[#EFEFEF] border-r border-gray-200 z-10"
                  />
                  <span
                    aria-hidden="true"
                    className="hidden md:block absolute -right-3.5 top-[56%] w-7 h-7 rounded-full bg-[#EFEFEF] border-l border-gray-200 z-10"
                  />

                  {/* Left Main Details Panel (8/12 on md+) */}
                  <div className="md:col-span-8 md:border-r md:border-dashed md:border-gray-300">
                    {/* Route, Schedule & Bus Number */}
                    <div className="px-5 sm:px-7 py-5 bg-white">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center justify-between md:justify-start gap-3">
                            <div className="text-xl sm:text-[22px] font-black text-gray-950 tracking-tight leading-snug">
                              {`${cityLabel(fromCity, lang)} → ${cityLabel(toCity, lang)}`}
                            </div>
                            <span className="md:hidden px-3 py-1 rounded-full border border-gray-400/80 text-xs font-semibold text-gray-700 whitespace-nowrap shrink-0">
                              {busTypeLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs sm:text-[13px] text-gray-500 font-medium">
                            <Calendar size={14} className="text-gray-400 shrink-0" />
                            <span>{`${isMr ? dateLabel(ticket.travelDate, 'mr') : dateShort(ticket.travelDate)} • ${busNameLabel}`}</span>
                          </div>
                        </div>

                        <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-xl border border-gray-300 bg-white self-start md:self-auto shrink-0">
                          <BusFront size={18} className="text-gray-700 shrink-0" />
                          <div>
                            <strong className="block font-mono text-sm font-extrabold text-gray-950 tracking-wider leading-tight">
                              {ticket.busNumber}
                            </strong>
                            <span className="block text-[9px] font-bold uppercase tracking-wider text-gray-500 leading-tight mt-0.5">
                              {isMr ? 'बस क्रमांक' : 'BUS NUMBER'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Pickup & Drop Split Gray Band */}
                    <div className="bg-[#F3F4F6] border-y border-gray-200/80 grid grid-cols-2 divide-x divide-gray-200">
                      <div className="px-5 sm:px-7 py-4">
                        <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500">
                          <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                          <span>{isMr ? 'बसमध्ये चढण्याचे ठिकाण' : 'PICKUP POINT'}</span>
                        </div>
                        <div className="text-sm sm:text-base font-bold text-gray-900 mt-1 leading-snug">
                          {ticket.pickup?.name}
                        </div>
                        <div className="text-2xl sm:text-[28px] font-black text-gray-950 font-mono leading-tight mt-0.5">
                          {pickupTimeHhMm}
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF3C7] text-[#78350F] text-[10px] sm:text-[11px] font-semibold leading-snug">
                            <Clock size={12} className="shrink-0" />
                            <span>{isMr ? `${reportByTimeHhMm} पर्यंत स्टॉपवर पोहोचा` : `Be at the stop by ${reportByTimeHhMm}`}</span>
                          </div>
                          {ticket.pickup?.name && (
                            <a
                              href={getStopMapUrl(ticket.pickup.name, ticket.route?.from, ticket.pickup?.mapUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-300 hover:bg-amber-50 text-gray-900 text-[10px] sm:text-[11px] font-bold no-underline transition"
                            >
                              <MapPin size={11} className="text-amber-700 shrink-0" />
                              <span>{isMr ? 'नकाशा' : 'View Map'}</span>
                              <ExternalLink size={10} />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="px-5 sm:px-7 py-4">
                        <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-500">
                          <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                          <span>{isMr ? 'उतरण्याचे ठिकाण' : 'DROP POINT'}</span>
                        </div>
                        <div className="text-sm sm:text-base font-bold text-gray-900 mt-1 leading-snug">
                          {ticket.drop?.name}
                        </div>
                        <div className="text-2xl sm:text-[28px] font-black text-gray-950 font-mono leading-tight mt-0.5">
                          {dropTimeHhMm}
                        </div>
                        {ticket.drop?.name && (
                          <div className="mt-2.5">
                            <a
                              href={getStopMapUrl(ticket.drop.name, ticket.route?.to, ticket.drop?.mapUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-300 hover:bg-gray-100 text-gray-900 text-[10px] sm:text-[11px] font-bold no-underline transition"
                            >
                              <MapPin size={11} className="text-amber-700 shrink-0" />
                              <span>{isMr ? 'नकाशा' : 'View Map'}</span>
                              <ExternalLink size={10} />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Passenger Details Section */}
                    <div className="px-5 sm:px-7 py-5 bg-white">
                      <div className="flex items-center gap-2 mb-3">
                        <Users size={15} className="text-gray-600" />
                        <h2 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-gray-700">
                          {isMr ? `प्रवासी माहिती (${paxCount})` : `PASSENGER DETAILS (${paxCount})`}
                        </h2>
                      </div>

                      <div className="space-y-2.5">
                        {passengers.map((passenger: any, idx: number) => (
                          <div
                            key={`${passenger.seat}-${idx}`}
                            className="rounded-xl border border-gray-300 px-3 py-2.5 flex items-center justify-between gap-2.5 bg-white"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-11 py-1 rounded-lg border border-gray-400 text-center shrink-0 bg-white">
                                <span className="block text-[9px] font-bold uppercase tracking-wider text-gray-500 leading-none">
                                  {isMr ? 'सीट' : 'SEAT'}
                                </span>
                                <strong className="block text-sm font-black font-mono text-gray-950 leading-tight mt-0.5">
                                  {passenger.seat}
                                </strong>
                              </div>
                              <div className="min-w-0 text-sm text-gray-900">
                                <strong className="font-bold text-gray-950">{passenger.name}</strong>
                                {passenger.age ? (
                                  <span className="text-xs text-gray-500 font-medium ml-1.5">
                                    {`(${passenger.age} ${isMr ? 'वर्षे' : 'yrs'})`}
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold shrink-0 whitespace-nowrap">
                              {formatGenderBadge(passenger.gender, isMr)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right Fare & QR Stub (4/12 on md+, flex-col on mobile / flex-col-reverse on md+ so QR sits centered above dashed Fare breakdown on laptop!) */}
                  <div className="md:col-span-4 flex flex-col md:flex-col-reverse justify-between bg-white md:bg-gray-50/45">
                    {/* Dashed Fare Row */}
                    <div className="mx-5 md:mx-0 md:px-6 border-t border-dashed border-gray-300 py-4 flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-[13px] text-gray-600 font-medium">
                        {isMr ? `भाडे (${paxCount} सीट × ₹${perSeatRupees})` : `Fare (${paxCount} ${paxCount === 1 ? 'seat' : 'seats'} × ₹${perSeatRupees})`}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <strong className="text-xl font-black text-gray-950 font-mono">
                          {`₹${totalRupees}`}
                        </strong>
                        <span className="md:hidden px-2.5 py-0.5 rounded-full border border-gray-400 text-[10px] font-extrabold uppercase tracking-wider text-gray-700">
                          {isCancelled ? (isMr ? 'रद्द' : 'CANCELLED') : (isMr ? 'पैसे भरले' : 'PAID')}
                        </span>
                      </div>
                    </div>

                    {/* Centered QR Code */}
                    <div className="px-5 md:px-6 pb-6 pt-2 md:py-7 flex-1 flex flex-col items-center justify-center text-center">
                      <button
                        type="button"
                        onClick={() => setQr(true)}
                        aria-label={isMr ? 'QR कोड मोठा करून पहा' : 'Enlarge boarding QR code'}
                        className="p-2 bg-white rounded-2xl md:border md:border-gray-200 md:shadow-xs hover:border-[#F8B018] transition-colors cursor-pointer"
                      >
                        <QRCodeSVG
                          value={ticket.qrToken || ticket.ticketNo}
                          size={140}
                          level="M"
                        />
                      </button>
                      <span className="mt-2.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-gray-700">
                        {isMr ? 'बसमध्ये स्कॅनसाठी QR कोड' : 'SCAN FOR BOARDING'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile-only Bottom Scalloped Perforated Edge */}
              <div
                aria-hidden="true"
                className="h-3 w-full md:hidden"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 8px 12px, transparent 5px, #ffffff 5.5px)',
                  backgroundSize: '16px 12px',
                  backgroundRepeat: 'repeat-x',
                }}
              />
            </article>

            {/* Primary & Secondary Action Buttons Below Ticket */}
            <div className="max-w-[440px] mx-auto md:max-w-none space-y-4">
              {/* Row 1: Primary Actions (Download PDF & Book Return Trip) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <a
                  href={`/api/tickets/${ticket.ticketNo}/pdf`}
                  download={`UdayTravels-${ticket.ticketNo}.pdf`}
                  onClick={async (e) => {
                    e.preventDefault()
                    try {
                      const headers = await getApiAuthHeaders()
                      const pdfUrl = ticket.qrToken
                        ? `/api/tickets/${ticket.ticketNo}/pdf?token=${encodeURIComponent(ticket.qrToken)}`
                        : `/api/tickets/${ticket.ticketNo}/pdf`
                      const res = await fetch(pdfUrl, { headers })
                      if (!res.ok) throw new Error('Download failed')
                      const blob = await res.blob()
                      if (isNativeCapacitor()) {
                        const saved = await saveAndSharePdfNative({
                          blob,
                          fileName: `UdayTravels-${ticket.ticketNo}.pdf`,
                          title: `Uday Travels Ticket ${ticket.ticketNo}`,
                          preferShareSheet: false,
                        })
                        if (saved.ok) return
                      }
                      const url = URL.createObjectURL(blob)
                      const link = document.createElement('a')
                      link.href = url
                      link.download = `UdayTravels-${ticket.ticketNo}.pdf`
                      document.body.appendChild(link)
                      link.click()
                      link.remove()
                      URL.revokeObjectURL(url)
                    } catch {
                      window.location.href = ticket.qrToken
                        ? `/api/tickets/${ticket.ticketNo}/pdf?token=${encodeURIComponent(ticket.qrToken)}`
                        : `/api/tickets/${ticket.ticketNo}/pdf`
                    }
                  }}
                  className="group w-full h-[58px] sm:h-[62px] px-5 rounded-2xl bg-white border border-slate-200/95 hover:border-amber-400 hover:bg-amber-50/40 text-slate-900 font-bold text-sm sm:text-[15px] flex items-center justify-center gap-3 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
                >
                  <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 flex items-center justify-center shrink-0 group-hover:bg-amber-100 transition-colors">
                    <Download size={16} className="stroke-[2.3]" />
                  </span>
                  <span>Download Ticket (PDF)</span>
                </a>

                <Link
                  href={`/availability?from=${encodeURIComponent(toCity)}&to=${encodeURIComponent(fromCity)}`}
                  className="group w-full h-[58px] sm:h-[62px] px-5 rounded-2xl bg-[#F8B018] hover:bg-[#e5a010] border border-[#F59E0B] text-[#0B0F19] font-extrabold text-sm sm:text-[15px] flex items-center justify-center gap-3 shadow-sm shadow-amber-500/20 hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
                >
                  <span className="w-8 h-8 rounded-xl bg-[#0B0F19]/10 text-[#0B0F19] flex items-center justify-center shrink-0">
                    <ArrowLeftRight size={16} className="stroke-[2.4]" />
                  </span>
                  <span>Book Return Trip</span>
                </Link>
              </div>

              {/* Row 2: Account & Booking Management Actions */}
              <div className={`grid gap-4 ${!isCancelled ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'}`}>
                <Link
                  href="/account"
                  className="group w-full h-[54px] sm:h-[58px] px-4 rounded-2xl bg-white hover:bg-amber-50/60 border border-amber-200/90 hover:border-amber-400 text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
                >
                  <span className="w-7 h-7 rounded-lg bg-amber-100/80 text-[#B45309] flex items-center justify-center shrink-0">
                    <Wallet size={15} className="stroke-[2.2]" />
                  </span>
                  <span>Go to Wallet</span>
                </Link>

                <Link
                  href="/bookings"
                  className="group w-full h-[54px] sm:h-[58px] px-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/95 hover:border-slate-300 text-slate-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
                >
                  <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <TicketIcon size={15} className="text-amber-600 stroke-[2.2]" />
                  </span>
                  <span>View all bookings</span>
                </Link>

                {!isCancelled && (
                  <button
                    type="button"
                    onClick={() => setEditModal(true)}
                    className="group w-full h-[54px] sm:h-[58px] px-4 rounded-2xl bg-white hover:bg-indigo-50/70 border border-indigo-200 hover:border-indigo-400 text-indigo-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
                  >
                    <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                      <Pencil size={14} className="stroke-[2.2]" />
                    </span>
                    <span>Edit Details</span>
                  </button>
                )}

                {!isCancelled && (
                  <CancelBookingButton
                    onClick={() => setCancelModal(true)}
                    className="!h-[54px] sm:!h-[58px] !text-xs sm:!text-sm"
                  />
                )}

                {/* Preserved headless QA reference hook */}
                <span className="track-button hidden" aria-hidden="true" />
              </div>

              {/* Row 3: Share PDF on WhatsApp & Back to Home */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  disabled={sharingWhatsApp}
                  onClick={async () => {
                    setSharingWhatsApp(true)
                    try {
                      await shareTicketPdfToWhatsApp({
                        ticketNo: ticket.ticketNo,
                        qrToken: ticket.qrToken,
                        contactMobile: ticket.contactMobile || ticket.contact?.mobile || ticket.passengerMobile,
                        routeName: `${fromCity} → ${toCity}`,
                        travelDate: ticket.travelDate,
                        departureTime: pickupTimeHhMm,
                        pickupStop: ticket.pickup?.name,
                        dropStop: ticket.drop?.name,
                        seats: passengers.map((p: any) => p.seat).filter(Boolean),
                        passengerNames: passengers.map((p: any) => p.name).filter(Boolean),
                        totalInr: totalRupees,
                      })
                    } finally {
                      setSharingWhatsApp(false)
                    }
                  }}
                  className="group w-full h-[54px] sm:h-[58px] px-5 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm sm:text-[15px] flex items-center justify-center gap-2.5 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <span className="w-7 h-7 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
                    {sharingWhatsApp ? (
                      <Loader2 size={15} className="animate-spin" />
                    ) : (
                      <MessageCircle size={15} className="stroke-[2.2]" />
                    )}
                  </span>
                  <span>{sharingWhatsApp ? (isMr ? 'PDF तयार करत आहे...' : 'Preparing PDF...') : (isMr ? 'व्हॉट्सअ‍ॅपवर तिकीट पाठवा' : 'Share PDF on WhatsApp')}</span>
                </button>

                <Link
                  href="/"
                  className="group w-full h-[54px] sm:h-[58px] px-5 rounded-2xl bg-slate-900 hover:bg-black text-white font-bold text-sm sm:text-[15px] flex items-center justify-center gap-2.5 shadow-sm hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#F8B018]/15 text-[#F8B018] flex items-center justify-center shrink-0">
                    <Home size={15} className="stroke-[2.2]" />
                  </span>
                  <span>{isMr ? 'मुख्य पानावर जा' : 'Back to Home'}</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Right Sidebar Column (4/12 on Laptop): Fare Summary & Quick Trip Info */}
          <div className="lg:col-span-4 space-y-5 mt-6 lg:mt-0 lg:sticky lg:top-24 hidden lg:block">
            <div className="bg-white rounded-3xl border border-gray-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                <span className="w-8 h-8 rounded-xl bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                  <Receipt size={16} />
                </span>
                <h2 className="text-base font-black text-gray-950">{isMr ? 'भाडे तपशील' : 'Booking Summary'}</h2>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between text-gray-600">
                  <span>{isMr ? `मूळ भाडे (₹${perSeatRupees} × ${paxCount})` : `Base Fare (₹${perSeatRupees} × ${paxCount})`}</span>
                  <strong className="font-mono font-bold text-gray-900">{`₹${totalRupees}`}</strong>
                </div>
                <div className="flex items-center justify-between text-gray-600">
                  <span>{isMr ? 'अतिरिक्त शुल्क' : 'Convenience Fee'}</span>
                  <strong className="font-mono font-bold text-gray-900">₹0</strong>
                </div>
              </div>

              <div className="rounded-2xl bg-amber-50/90 border border-amber-200/70 px-4 py-3.5 flex items-center justify-between">
                <strong className="text-sm font-black text-gray-950">{isMr ? 'एकूण भरलेली रक्कम' : 'Total Paid'}</strong>
                <strong className="text-lg font-black font-mono text-gray-950">
                  {`₹${totalRupees}`}
                </strong>
              </div>

              {isCancelled && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <XCircle size={13} />
                  </span>
                  <div className="text-xs">
                    <strong className="block font-extrabold text-rose-800">{isMr ? 'तिकीट रद्द झाले' : 'Booking Cancelled'}</strong>
                    <span className="text-rose-700 block mt-0.5">
                      {isMr
                        ? 'तिकिटाचे ७५% पैसे उदय वॉलेटमध्ये जमा केले आहेत · २५% रद्द शुल्क.'
                        : 'Cancellation processed: 75% credited to Uday Wallet · 25% non-refundable charge.'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-gray-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                <span className="w-8 h-8 rounded-xl bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                  <BusFront size={16} />
                </span>
                <h2 className="text-base font-black text-gray-950">{isMr ? 'प्रवासाची माहिती' : 'Trip Information'}</h2>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-gray-500 font-medium">{isMr ? 'मार्ग' : 'Route'}</dt>
                  <dd className="font-bold text-gray-950 text-right">{`${cityLabel(fromCity, lang)} → ${cityLabel(toCity, lang)}`}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-gray-500 font-medium">{isMr ? 'बस प्रकार' : 'Bus & Layout'}</dt>
                  <dd className="font-bold text-gray-950 text-right">{`${busNameLabel} · ${busTypeLabel}`}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-gray-500 font-medium">{isMr ? 'बस क्रमांक' : 'Bus Number'}</dt>
                  <dd className="font-mono font-extrabold text-gray-950 text-right">{ticket.busNumber}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-gray-500 font-medium shrink-0">Boarding Point</dt>
                  <dd className="font-bold text-gray-950 text-right">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticket.pickup?.name || '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-[#D97706] inline-flex items-center gap-1.5"
                    >
                      <span>{ticket.pickup?.name}</span>
                      <ExternalLink size={12} className="text-amber-600 shrink-0" />
                    </a>
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-gray-500 font-medium shrink-0">Dropping Point</dt>
                  <dd className="font-bold text-gray-950 text-right">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticket.drop?.name || '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-[#D97706] inline-flex items-center gap-1.5"
                    >
                      <span>{ticket.drop?.name}</span>
                      <ExternalLink size={12} className="text-amber-600 shrink-0" />
                    </a>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Full-screen QR Modal */}
      {qr && (
        <div
          className="fixed inset-0 z-[150] bg-black/70 flex items-center justify-center p-4"
          onClick={() => setQr(false)}
        >
          <div className="bg-white p-6 rounded-2xl text-center max-w-xs w-full shadow-2xl">
            <QRCodeSVG value={ticket.qrToken || ticket.ticketNo} size={220} level="M" className="mx-auto" />
            <strong className="block text-base font-black font-mono text-gray-900 mt-3">
              {ticket.ticketNo}
            </strong>
            <p className="text-xs text-gray-500 mt-1">Conductor Boarding Scan</p>
            <span className="inline-block mt-3 text-[11px] text-amber-600 font-bold">
              Tap anywhere to close
            </span>
          </div>
        </div>
      )}

      {/* Cancellation Modal (with Yes/No confirmation step) */}
      {cancelModal && (
        <CancellationModal
          ticketNo={ticket.ticketNo}
          isOpen={cancelModal}
          initialTicket={ticket}
          onClose={() => setCancelModal(false)}
          onSuccess={(res) => {
            if (res?.ticket) {
              setTicket({ ...res.ticket, status: 'CANCELLED' })
            } else {
              setTicket((prev: any) => ({ ...prev, status: 'CANCELLED', cancelledAt: new Date().toISOString() }))
            }
            setCancelModal(false)
          }}
        />
      )}

      {/* Edit Ticket Details Modal */}
      {editModal && (
        <EditTicketDetailsModal
          key={ticket.ticketNo}
          mode="user"
          ticket={{
            ticketNo: ticket.ticketNo,
            contactMobile: ticket.contactMobile || '',
            email: ticket.email || '',
            pickupName: ticket.pickup?.name || '',
            dropName: ticket.drop?.name || '',
            busNumber: ticket.busNumber || '',
            passengers: (ticket.passengers || []).map((p: any) => ({
              seat: String(p.seat || ''),
              name: String(p.name || ''),
              age: Number(p.age) || 18,
              gender: String(p.gender).toLowerCase() === 'female' ? 'female' : 'male',
            })),
          }}
          onClose={() => setEditModal(false)}
          onSaved={(updated) => {
            if (updated) {
              setTicket(updated)
              try {
                localStorage.setItem(
                  `uday_ticket_${updated.ticketNo}`,
                  JSON.stringify(updated)
                )
              } catch {}
            }
            setEditModal(false)
          }}
        />
      )}

      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={userName}
        userPhone={currentUser?.phoneNumber || ''}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}
