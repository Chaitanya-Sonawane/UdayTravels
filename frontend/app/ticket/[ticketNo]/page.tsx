'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  BusFront,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Home,
  Info,
  MapPin,
  MessageCircle,
  Users,
  XCircle,
  Loader2,
  Wallet,
  Ticket as TicketIcon,
  Menu,
  UserRound,
  ChevronDown,
  Navigation,
  Receipt,
  Armchair,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { getTicket } from '@/lib/mock-tickets'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { CancellationModal } from '@/components/cancellation/CancellationModal'
import { subscribeToAuth, signOutUser, fetchCurrentProfile } from '@/lib/auth/client-auth'
import { User } from 'firebase/auth'
import NavDrawer from '@/components/navigation/NavDrawer'
import { formatTime12h } from '@/lib/time/cancellation-format'

function addMinutesToTimeStr(timeStr: string, minutesToAdd: number): string {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)
  if (!match) return timeStr
  let h = parseInt(match[1] || '0', 10)
  const m = parseInt(match[2] || '0', 10)
  const mer = match[3]?.toUpperCase()
  if (mer === 'PM' && h < 12) h += 12
  if (mer === 'AM' && h === 12) h = 0
  const total = (h * 60 + m + minutesToAdd) % (24 * 60)
  const nh = Math.floor(total / 60)
  const nm = total % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

function getCityCode(city?: string): string {
  const c = String(city || '').trim().toLowerCase()
  if (!c) return 'UDY'
  if (c.includes('ahilya') || c.includes('ahmednagar') || c === 'nagar') return 'AHM'
  if (c.includes('pune')) return 'PUN'
  return c.replace(/[^a-z]/g, '').slice(0, 3).toUpperCase() || 'UDY'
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

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2, 1, 2, 3, 1]

export default function TicketPage() {
  const { ticketNo } = useParams<{ ticketNo: string }>()
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState(false)
  const [cancelModal, setCancelModal] = useState(false)

  const [ticket, setTicket] = useState<any>(() => {
    if (!ticketNo) return null
    return getTicket(String(ticketNo)) || null
  })
  const [loading, setLoading] = useState(true)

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
        const res = await fetch(`/api/tickets/${ticketNo}`, { headers })
        if (res.ok) {
          const liveData = await res.json()
          if (active && liveData) {
            if (isTicketCancelled(liveData)) {
              liveData.status = 'CANCELLED'
            }
            setTicket(liveData)
            if (typeof window !== 'undefined') {
              try {
                localStorage.setItem(`uday_ticket_${ticketNo}`, JSON.stringify(liveData))
              } catch {}
            }
            setLoading(false)
            return
          }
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
          <h1 className="text-lg font-bold text-gray-900">No booking found for {ticketNo}</h1>
          <div className="flex flex-col sm:flex-row gap-2.5 w-full mt-4">
            <Link
              className="py-2.5 px-4 rounded-xl bg-[#F8B018] text-[#0B0F19] font-bold text-xs flex items-center justify-center gap-1.5 w-full"
              href="/"
            >
              <Home size={15} />
              <span>Back to Home</span>
            </Link>
            <Link
              className="py-2.5 px-4 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs flex items-center justify-center w-full"
              href="/bookings"
            >
              View all bookings
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (!ticket) {
    return (
      <main className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-4 font-jakarta animate-in fade-in duration-300">
        <div className="text-center">
          <div className="relative w-14 h-14 flex items-center justify-center mx-auto mb-3">
            <div className="absolute inset-0 rounded-2xl bg-[#F8B018]/15 animate-ping" />
            <div className="w-12 h-12 rounded-2xl bg-white border border-amber-200 shadow-sm flex items-center justify-center relative z-10">
              <Loader2 size={24} className="animate-spin text-[#F8B018]" />
            </div>
          </div>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-700 font-mono">
            Loading your ticket...
          </p>
        </div>
      </main>
    )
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
  const pickupTime = formatTime12h(rawPickupTime, ticket.travelDate)
  const dropTime = formatTime12h(rawDropTime, ticket.travelDate)

  const fromCity = ticket.route?.from || 'Ahilyanagar'
  const toCity = ticket.route?.to || 'Pune'
  const fromCode = getCityCode(fromCity)
  const toCode = getCityCode(toCity)
  const seatNumbers = passengers.map((p: any) => p.seat).filter(Boolean).join(', ') || '-'

  const walletPaidPaise = ticket.payment?.walletDebitPaise || 0
  const razorpayPaidPaise = ticket.payment?.razorpayPaise || 0
  const paymentMethodLabel =
    walletPaidPaise > 0 && razorpayPaidPaise > 0
      ? 'Razorpay + Uday Wallet'
      : walletPaidPaise > 0 && razorpayPaidPaise === 0
      ? 'Uday Wallet'
      : 'Razorpay'
  const paymentRef = ticket.payment?.razorpayPaymentId || ticket.payment?.walletTxId || ticket.ticketNo

  const copyTicket = () => {
    navigator.clipboard?.writeText(ticket.ticketNo)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  const handleShareWhatsApp = () => {
    const text = [
      `*Uday Travels E-Ticket (${ticket.ticketNo})*`,
      `Route: ${fromCity} → ${toCity}`,
      `Date: ${dateShort(ticket.travelDate)} · Departure: ${pickupTime}`,
      `Pickup: ${ticket.pickup?.name || ''} | Drop: ${ticket.drop?.name || ''}`,
      `Bus: ${ticket.busNumber || ''} · Seats: ${seatNumbers}`,
      `Passengers: ${passengers.map((p: any) => `${p.name} (${p.seat})`).join(', ')}`,
    ].join('\n')
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer')
  }

  const handleAddToCalendar = () => {
    const cleanDate = String(ticket.travelDate || '2026-12-01').replace(/-/g, '')
    const match = rawPickupTime.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i)
    let hh = match ? parseInt(match[1] || '6', 10) : 6
    const mm = match ? parseInt(match[2] || '0', 10) : 0
    if (match?.[3]?.toUpperCase() === 'PM' && hh < 12) hh += 12
    if (match?.[3]?.toUpperCase() === 'AM' && hh === 12) hh = 0
    const endTotal = hh * 60 + mm + 195
    const endH = Math.floor((endTotal % (24 * 60)) / 60)
    const endM = endTotal % 60
    const startStr = `${cleanDate}T${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}00`
    const endStr = `${cleanDate}T${String(endH).padStart(2, '0')}${String(endM).padStart(2, '0')}00`

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Uday Travels//E-Ticket//EN',
      'BEGIN:VEVENT',
      `UID:${ticket.ticketNo}@udaytravels.in`,
      `SUMMARY:Uday Travels Bus (${fromCity} to ${toCity}) - ${ticket.ticketNo}`,
      `DTSTART;TZID=Asia/Kolkata:${startStr}`,
      `DTEND;TZID=Asia/Kolkata:${endStr}`,
      `LOCATION:${ticket.pickup?.name || fromCity}`,
      `DESCRIPTION:Booking ID ${ticket.ticketNo}. Bus ${ticket.busNumber || ''}. Seats: ${seatNumbers}.`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `UdayTravels-${ticket.ticketNo}.ics`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="ticket-page min-h-screen bg-[#F8F9FA] text-[#0F172A] font-jakarta pb-16">
      {/* Top Navbar */}
      <header className="availability-header sticky top-0 z-50 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shadow-xs font-jakarta">
        <div className="flex items-center gap-3">
          <Link
            href="/bookings"
            aria-label="Back to bookings"
            className="ticket-header-back p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl transition-colors cursor-pointer"
            title="Back to bookings"
          >
            <ArrowLeft size={18} />
          </Link>
        </div>

        <div className="flex items-center gap-4">
          <nav className="hidden items-center gap-6 text-xs uppercase tracking-[0.14em] text-gray-700 md:flex">
            <Link href="/availability" className="font-bold text-[#D97706] hover:text-[#B45309]">
              Book a seat
            </Link>
            <Link href="/about" className="hover:text-[#D97706] transition-colors">
              About Us
            </Link>
            <Link href="/policies" className="hover:text-[#D97706] transition-colors">
              Policies
            </Link>
            <Link href="/contact" className="hover:text-[#D97706] transition-colors">
              Contact Us
            </Link>
            <button
              type="button"
              onClick={() => setSheet(true)}
              className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-sm cursor-pointer !w-auto !h-9"
            >
              <UserRound size={14} className="stroke-[2.2]" />
              <span>{currentUser ? (userName || 'My Account') : 'Account'}</span>
              <ChevronDown size={13} className="opacity-75" />
            </button>
          </nav>
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label="Open menu"
            className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
          >
            <Menu size={24} />
          </button>
        </div>
      </header>

      <div className="ticket-shell w-full max-w-2xl lg:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-12">
        {/* Centered Confirmation Hero matching target design */}
        <div className="text-center mb-7 space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            {isCancelled ? (
              <div className="w-14 h-14 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <div className="w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-md shadow-rose-500/25">
                  <XCircle size={22} strokeWidth={2.5} />
                </div>
              </div>
            ) : (
              <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <div className="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/25">
                  <Check size={22} strokeWidth={3} />
                </div>
              </div>
            )}

            <div className="text-center sm:text-left">
              <h1 className="text-2xl sm:text-[28px] font-black text-gray-950 tracking-tight leading-tight">
                {isCancelled ? 'Booking Cancelled!' : 'Booking Confirmed!'}
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
                {isCancelled
                  ? 'This ticket has been cancelled and refund processed as per policy.'
                  : 'Your ticket has been successfully booked.'}
              </p>
            </div>
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={copyTicket}
              className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-50 border border-[#F8B018]/60 hover:bg-amber-100/70 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="text-xs font-medium text-gray-600">Booking ID</span>
              <strong className="font-mono text-xs sm:text-sm font-black text-gray-950 tracking-wide">
                {ticket.ticketNo}
              </strong>
              <Copy size={13} className={copied ? 'text-emerald-600' : 'text-gray-500'} />
              {copied && <span className="text-[11px] font-bold text-emerald-700">Copied!</span>}
            </button>
          </div>
        </div>

        {/* 2-Column Laptop Grid */}
        <div className="lg:grid lg:grid-cols-12 lg:gap-7 lg:items-start">
          {/* Left Column: Gold Boarding Pass E-Ticket + Primary Actions Row */}
          <div className="lg:col-span-8 space-y-4">
            <div
              className={`bg-white rounded-3xl border overflow-hidden shadow-md ${
                isCancelled ? 'border-rose-300' : 'border-[#F8B018]/65'
              }`}
            >
              {/* Gold Boarding Pass Header Strip */}
              <div
                className={`px-5 sm:px-6 py-3.5 flex items-center justify-between ${
                  isCancelled ? 'bg-rose-600 text-white' : 'bg-[#F8B018] text-[#0B0F19]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-[#0B0F19] text-[#F8B018] font-black text-[11px] flex items-center justify-center tracking-tight shadow-2xs">
                    UT
                  </span>
                  <span className="font-black text-sm sm:text-base tracking-wide uppercase">
                    UDAY TRAVELS
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                  {isCancelled && (
                    <span
                      data-testid="ticket-status-badge"
                      className="px-2.5 py-0.5 rounded-full bg-white text-rose-700 font-black text-[11px] uppercase tracking-wider"
                    >
                      CANCELLED
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <span>E-Ticket</span>
                    <TicketIcon size={15} />
                  </span>
                </div>
              </div>

              {/* Ticket Body Split with Perforated Vertical Line + Side Cutout Notches */}
              <div className="relative grid grid-cols-1 md:grid-cols-12">
                {/* Decorative semicircular ticket cutouts on left/right outer edges */}
                <span
                  aria-hidden="true"
                  className="hidden md:block absolute -left-3 top-[60%] w-6 h-6 rounded-full bg-[#F8F9FA] border-r border-gray-200 z-10"
                />
                <span
                  aria-hidden="true"
                  className="hidden md:block absolute -right-3 top-[60%] w-6 h-6 rounded-full bg-[#F8F9FA] border-l border-gray-200 z-10"
                />

                {/* Main Left Section (8/12) */}
                <div className="md:col-span-8 p-5 sm:p-6 md:border-r md:border-dashed md:border-gray-200 space-y-5">
                  {/* Route Header with City Codes */}
                  <div className="flex flex-wrap items-center gap-4 sm:gap-7">
                    <div>
                      <div className="text-lg sm:text-xl font-black text-gray-950 tracking-tight">
                        {`${fromCity} (${fromCode})`}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mt-1">
                        <MapPin size={12} className="text-[#F8B018] shrink-0" />
                        <span className="line-clamp-1">{ticket.pickup?.name}</span>
                      </div>
                    </div>

                    <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                      <ArrowRight size={15} className="text-gray-800" />
                    </div>

                    <div>
                      <div className="text-lg sm:text-xl font-black text-gray-950 tracking-tight">
                        {`${toCity} (${toCode})`}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mt-1">
                        <MapPin size={12} className="text-[#F8B018] shrink-0" />
                        <span className="line-clamp-1">{ticket.drop?.name}</span>
                      </div>
                    </div>
                  </div>

                  {/* 5-Column Metadata Strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-3.5 border-y border-gray-100">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                        <Calendar size={12} className="text-[#F8B018] shrink-0" />
                        <span>Travel Date</span>
                      </div>
                      <strong className="block text-xs font-extrabold text-gray-950 leading-snug">
                        {dateShort(ticket.travelDate)}
                      </strong>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                        <BusFront size={12} className="text-[#F8B018] shrink-0" />
                        <span>Departure</span>
                      </div>
                      <strong className="block text-xs font-extrabold text-gray-950 font-mono">
                        {pickupTime}
                      </strong>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                        <Clock size={12} className="text-[#F8B018] shrink-0" />
                        <span>Arrival (Est.)</span>
                      </div>
                      <strong className="block text-xs font-extrabold text-gray-950 font-mono">
                        {dropTime}
                      </strong>
                      <span className="block text-[10px] text-gray-400 font-semibold">~3h 15m</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                        <Armchair size={12} className="text-[#F8B018] shrink-0" />
                        <span>Seats</span>
                      </div>
                      <strong className="block text-xs font-extrabold text-gray-950 font-mono">
                        {seatNumbers}
                      </strong>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-[11px] text-gray-500 font-medium">
                        <Users size={12} className="text-[#F8B018] shrink-0" />
                        <span>Passengers</span>
                      </div>
                      <strong className="block text-xs font-extrabold text-gray-950">
                        {paxCount}
                      </strong>
                    </div>
                  </div>

                  {/* Passenger Details List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center">
                        <UserRound size={12} className="text-[#B45309]" />
                      </span>
                      <h2 className="text-xs sm:text-sm font-extrabold text-gray-900">
                        Passenger Details
                      </h2>
                    </div>

                    <div className="divide-y divide-gray-100">
                      {passengers.map((passenger: any, idx: number) => (
                        <div
                          key={`${passenger.seat}-${idx}`}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-950 font-black text-xs flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-gray-900">
                              <strong className="font-extrabold text-gray-950">{passenger.name}</strong>
                              <span className="text-gray-300">•</span>
                              <span className="text-xs text-gray-500 capitalize">
                                {passenger.gender || 'Passenger'}
                                {passenger.age ? `, ${passenger.age} yrs` : ''}
                              </span>
                              <span className="text-gray-300">•</span>
                              <span className="text-xs text-gray-700 font-semibold">
                                Seat <strong className="font-mono font-black text-gray-950">{passenger.seat}</strong>
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right QR Stub Section (4/12) */}
                <div className="md:col-span-4 p-5 sm:p-6 border-t md:border-t-0 border-dashed border-gray-200 flex flex-col items-center justify-center text-center bg-gray-50/40">
                  <button
                    type="button"
                    onClick={() => setQr(true)}
                    className="relative p-2.5 bg-white rounded-2xl border border-gray-200 shadow-xs hover:border-[#F8B018] transition-colors cursor-pointer group"
                    aria-label="Enlarge boarding QR code"
                  >
                    <QRCodeSVG
                      value={ticket.qrToken || ticket.ticketNo}
                      size={112}
                      level="M"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 m-auto w-6 h-6 rounded-md bg-[#F8B018] border-2 border-white text-[#0B0F19] font-black text-[9px] flex items-center justify-center shadow-xs"
                    >
                      UT
                    </span>
                  </button>

                  <span className="text-[11px] text-gray-500 font-medium mt-3">Ticket No.</span>
                  <strong className="font-mono text-xs sm:text-sm font-black text-gray-950 tracking-wide mt-0.5">
                    {ticket.ticketNo}
                  </strong>

                  {/* Crisp Decorative Barcode Strip */}
                  <div className="mt-3 flex items-stretch justify-center gap-[2px] h-7 opacity-85" aria-hidden="true">
                    {BARCODE_WIDTHS.map((w, idx) => (
                      <span
                        key={idx}
                        className="bg-gray-900 rounded-[0.5px]"
                        style={{ width: `${w}px` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Primary Action Buttons below Boarding Pass */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <a
                href={`/api/tickets/${ticket.ticketNo}/pdf`}
                download={`UdayTravels-${ticket.ticketNo}.pdf`}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white border border-gray-200 hover:border-amber-400 hover:bg-amber-50/40 text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer text-center"
              >
                <Download size={15} className="text-gray-700 shrink-0" />
                <span>Download Ticket (PDF)</span>
              </a>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white border border-gray-200 hover:border-emerald-300 hover:bg-emerald-50/40 text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <MessageCircle size={15} className="text-emerald-600 shrink-0" />
                <span>Share on WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleAddToCalendar}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-white border border-gray-200 hover:border-amber-400 hover:bg-amber-50/40 text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <CalendarPlus size={15} className="text-gray-700 shrink-0" />
                <span>Add to Calendar</span>
              </button>

              <Link
                href={`/availability?from=${encodeURIComponent(toCity)}&to=${encodeURIComponent(fromCity)}`}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-[#F8B018] hover:bg-[#e5a010] border border-[#F59E0B] text-[#0B0F19] font-black text-xs flex items-center justify-center gap-2 shadow-xs shadow-amber-500/20 transition-all cursor-pointer"
              >
                <ArrowLeftRight size={15} className="text-[#0B0F19] shrink-0" />
                <span>Book Return Trip</span>
              </Link>
            </div>

            {/* Compact Manage & Tracking Action Strip */}
            <div className="bg-white rounded-2xl border border-gray-200/90 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/account"
                  className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <Wallet size={14} className="text-[#B45309]" />
                  <span>Go to Wallet</span>
                </Link>

                {!isCancelled ? (
                  <Link
                    href={`/track${ticket.tripId ? `?tripId=${encodeURIComponent(ticket.tripId)}` : ''}`}
                    className="track-button px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Navigation size={14} className="text-emerald-700" />
                    <span>Track Bus Live</span>
                  </Link>
                ) : (
                  <span className="track-button hidden" aria-hidden="true" />
                )}

                <Link
                  href="/bookings"
                  className="px-3.5 py-2 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-800 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <TicketIcon size={14} className="text-amber-600" />
                  <span>View all bookings</span>
                </Link>
              </div>

              {!isCancelled && (
                <button
                  type="button"
                  onClick={() => setCancelModal(true)}
                  className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <XCircle size={14} className="text-rose-600" />
                  <span>Cancel booking</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Booking Summary, Trip Information & Important Notes */}
          <div className="lg:col-span-4 space-y-4 mt-6 lg:mt-0 lg:sticky lg:top-24">
            {/* 1. Booking Summary Card */}
            <div className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
                <span className="w-7 h-7 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                  <Receipt size={15} />
                </span>
                <h2 className="text-sm sm:text-base font-black text-gray-950">Booking Summary</h2>
              </div>

              <div className="space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between text-gray-600">
                  <span>Base Fare (₹{perSeatRupees} × {paxCount})</span>
                  <strong className="font-mono font-bold text-gray-900">₹{totalRupees}</strong>
                </div>
                <div className="flex items-center justify-between text-gray-600">
                  <span>Convenience Fee</span>
                  <strong className="font-mono font-bold text-gray-900">₹0</strong>
                </div>
              </div>

              <div className="rounded-xl bg-amber-50/90 border border-amber-200/70 px-3.5 py-2.5 flex items-center justify-between">
                <strong className="text-xs sm:text-sm font-black text-gray-950">Total Paid</strong>
                <strong className="text-sm sm:text-base font-black font-mono text-gray-950">
                  ₹{totalRupees}
                </strong>
              </div>

              {isCancelled ? (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <XCircle size={13} />
                  </span>
                  <div className="text-xs">
                    <strong className="block font-extrabold text-rose-800">Booking Cancelled</strong>
                    <span className="text-[11px] text-rose-700 block mt-0.5">
                      Refund split processed: 25% source + 75% Uday Wallet.
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 p-3 flex items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 mt-0.5">
                      <Check size={13} strokeWidth={3} />
                    </span>
                    <div className="min-w-0">
                      <strong className="block text-xs font-extrabold text-emerald-800">
                        Payment Successful
                      </strong>
                      <span className="block text-[11px] text-emerald-700 truncate">
                        Paid via <b>{paymentMethodLabel}</b> · Ref: {paymentRef}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Trip Information Card */}
            <div className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-xs space-y-3.5">
              <div className="flex items-center gap-2.5 pb-2 border-b border-gray-100">
                <span className="w-7 h-7 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                  <BusFront size={15} />
                </span>
                <h2 className="text-sm sm:text-base font-black text-gray-950">Trip Information</h2>
              </div>

              <dl className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-gray-500 font-medium">Route</dt>
                  <dd className="font-bold text-gray-950 text-right">{fromCity} → {toCity}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-gray-500 font-medium">Service</dt>
                  <dd className="font-bold text-gray-950 text-right">
                    NH60 Express {ticket.busName ? `· ${ticket.busName}` : ''}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-gray-500 font-medium">Bus Number</dt>
                  <dd className="font-mono font-extrabold text-gray-950 text-right">
                    {ticket.busNumber}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-gray-500 font-medium shrink-0">Boarding Point</dt>
                  <dd className="font-bold text-gray-950 text-right">
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticket.pickup?.name || '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-[#D97706] inline-flex items-center gap-1"
                    >
                      <span>{ticket.pickup?.name}</span>
                      <ExternalLink size={10} className="text-amber-600 shrink-0" />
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
                      className="hover:text-[#D97706] inline-flex items-center gap-1"
                    >
                      <span>{ticket.drop?.name}</span>
                      <ExternalLink size={10} className="text-amber-600 shrink-0" />
                    </a>
                  </dd>
                </div>
              </dl>
            </div>

            {/* 3. Important Notes Card */}
            <div className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                    <Info size={15} />
                  </span>
                  <h2 className="text-sm sm:text-base font-black text-gray-950">Important Notes</h2>
                </div>
                <Link
                  href="/policies"
                  className="text-[11px] font-bold text-[#D97706] hover:text-[#B45309] whitespace-nowrap"
                >
                  View Travel Policy →
                </Link>
              </div>

              <ul className="space-y-2 text-xs text-gray-600 list-disc pl-4">
                <li>Please carry a valid photo ID if asked.</li>
                <li>Reach your boarding point 15 minutes before departure.</li>
                <li>Ticket can be cancelled as per travel policy.</li>
                <li>
                  For any assistance, contact us at{' '}
                  <a href="tel:+919890066580" className="font-extrabold text-gray-950 hover:text-[#D97706]">
                    +91 98900 66580
                  </a>.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Full-screen QR Modal */}
      {qr && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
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
