'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  BusFront,
  CheckCircle2,
  Search,
  XCircle,
  Clock,
  Download,
  Ticket as TicketIcon,
  Loader2,
  User,
  Copy,
  Check,
  X,
  MapPin,
  Calendar,
  Navigation,
  Users,
  Menu,
} from 'lucide-react'
import {
  formatDateWithDay,
  formatTime12h,
  calculateCancellationTimeline,
} from '@/lib/time/cancellation-format'
import { todayIST } from '@/lib/time/ist'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { subscribeToAuth, signOutUser, fetchCurrentProfile } from '@/lib/auth/client-auth'
import { CancellationModal } from '@/components/cancellation/CancellationModal'
import NavDrawer from '@/components/navigation/NavDrawer'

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

function computeArrival12h(depRaw: string, travelDate: string, durationMin = 195): string {
  const clean = (depRaw || '06:00').trim()
  let hh = 6
  let mm = 0
  if (/AM|PM/i.test(clean)) {
    const m = clean.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i)
    if (m) {
      hh = parseInt(m[1]!, 10)
      mm = parseInt(m[2]!, 10)
      if (m[3]!.toUpperCase() === 'PM' && hh !== 12) hh += 12
      if (m[3]!.toUpperCase() === 'AM' && hh === 12) hh = 0
    }
  } else {
    const parts = clean.split(':')
    hh = parseInt(parts[0] ?? '6', 10) || 0
    mm = parseInt(parts[1] ?? '0', 10) || 0
  }
  const total = hh * 60 + mm + durationMin
  const arrH = Math.floor(total / 60) % 24
  const arrM = total % 60
  return formatTime12h(`${String(arrH).padStart(2, '0')}:${String(arrM).padStart(2, '0')}`, travelDate)
}

function sortBookingsChronologically(list: any[]): any[] {
  return [...list].sort((a, b) => {
    const dateA = String(a?.travelDate || '')
    const dateB = String(b?.travelDate || '')
    if (dateA !== dateB) return dateB.localeCompare(dateA)
    const bookedA = new Date(a?.bookedAt || a?.createdAt || 0).getTime()
    const bookedB = new Date(b?.bookedAt || b?.createdAt || 0).getTime()
    return bookedB - bookedA
  })
}

type BookingFilter = 'ALL' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED'

export default function BookingsPage() {
  const [tickets, setTickets] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<BookingFilter>('ALL')
  const [selectedTicketForCancel, setSelectedTicketForCancel] = useState<string | null>(null)
  const [copiedTicket, setCopiedTicket] = useState<string | null>(null)
  const [now, setNow] = useState(new Date())
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [userName, setUserName] = useState('')
  const [sheet, setSheet] = useState(false)

  const today = useMemo(() => todayIST(), [])

  // Keep live time ticking for cancellation window checks
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const loadAllUserBookings = async (user: any) => {
    setLoading(true)
    let fetchedTickets: any[] = []
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/bookings', { headers })
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.tickets)) {
          fetchedTickets = data.tickets
        }
      }
    } catch {
      // Safe catch for bookings fetch
    }

    // Merge strictly user-owned localStorage tickets for offline/immediate feedback
    if (typeof window !== 'undefined' && user?.uid) {
      try {
        const myTickets = JSON.parse(localStorage.getItem('uday_my_tickets') || '[]')
        if (Array.isArray(myTickets)) {
          for (const localT of myTickets) {
            const ticketOwnerUid = localT?.uid || localT?.userId
            if (
              ticketOwnerUid === user.uid &&
              localT?.ticketNo &&
              !fetchedTickets.some((ft) => ft.ticketNo === localT.ticketNo)
            ) {
              fetchedTickets.push(localT)
            }
          }
        }
      } catch {}
    }

    const reconciled = fetchedTickets.map((item) => {
      if (isTicketCancelled(item) || isLocalTicketCancelled(item?.ticketNo)) {
        return { ...item, status: 'CANCELLED' }
      }
      return item
    })

    setTickets(sortBookingsChronologically(reconciled))
    setLoading(false)
  }

  // Load user's bookings from API and reconcile with local storage
  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        try {
          const { profile } = await fetchCurrentProfile()
          if (profile?.name) setUserName(profile.name)
        } catch {}
        await loadAllUserBookings(user)
      } else {
        setCurrentUser(null)
        setUserName('')
        setTickets([])
        setLoading(false)
      }
    })

    return () => unsub()
  }, [])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setTickets([])
    setSheet(false)
  }

  // Search by ticket number, passenger name, or route
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanQ = searchQuery.trim()
    if (!cleanQ) {
      await loadAllUserBookings(currentUser)
      return
    }
    setLoading(true)
    const upperQ = cleanQ.toUpperCase()
    try {
      const res = await fetch(`/api/bookings?ticketNo=${encodeURIComponent(upperQ)}`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.tickets) && data.tickets.length > 0) {
          const reconciled = data.tickets.map((item: any) =>
            isTicketCancelled(item) ? { ...item, status: 'CANCELLED' } : item
          )
          setTickets(sortBookingsChronologically(reconciled))
          setActiveFilter('ALL')
          setLoading(false)
          return
        }
      }
    } catch {}

    // Fallback: filter locally owned tickets
    if (typeof window !== 'undefined' && currentUser?.uid) {
      try {
        const myTickets = JSON.parse(localStorage.getItem('uday_my_tickets') || '[]')
        const matches = (Array.isArray(myTickets) ? myTickets : []).filter((x: any) => {
          const ownerUid = x?.uid || x?.userId
          if (ownerUid !== currentUser.uid) return false
          const pnrMatch = String(x.ticketNo || '').toUpperCase().includes(upperQ)
          const paxMatch = Array.isArray(x.passengers)
            ? x.passengers.some((p: any) => String(p.name || '').toUpperCase().includes(upperQ))
            : false
          return pnrMatch || paxMatch
        })
        if (matches.length > 0) {
          setTickets(
            sortBookingsChronologically(
              matches.map((m: any) => (isTicketCancelled(m) ? { ...m, status: 'CANCELLED' } : m))
            )
          )
          setActiveFilter('ALL')
          setLoading(false)
          return
        }
      } catch {}
    }

    setTickets([])
    setLoading(false)
  }

  const handleResetSearch = async () => {
    setSearchQuery('')
    setActiveFilter('ALL')
    await loadAllUserBookings(currentUser)
  }

  const copyTicketNo = (ticketNo: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(ticketNo)
      setCopiedTicket(ticketNo)
      setTimeout(() => setCopiedTicket(null), 2000)
    }
  }

  // Classify each booking cleanly into Upcoming, Completed, or Cancelled
  const classifiedBookings = useMemo(() => {
    return tickets.map((t) => {
      const cancelled = isTicketCancelled(t)
      const depTimeRaw = t.pickup?.pickupTime || t.pickup?.time || t.departureTime || '06:00'
      const tl = calculateCancellationTimeline({
        travelDate: t.travelDate,
        departureTime: depTimeRaw,
        now,
      })
      const isPastDate = Boolean(t.travelDate && String(t.travelDate) < today)
      const isCompleted = !cancelled && (isPastDate || tl.departureDate.getTime() <= now.getTime())
      const lifecycle: 'UPCOMING' | 'COMPLETED' | 'CANCELLED' = cancelled
        ? 'CANCELLED'
        : isCompleted
        ? 'COMPLETED'
        : 'UPCOMING'

      return {
        raw: t,
        cancelled,
        lifecycle,
        depTimeRaw,
        tl,
      }
    })
  }, [tickets, today, now])

  const counts = useMemo(() => {
    let upcoming = 0
    let completed = 0
    let cancelled = 0
    for (const item of classifiedBookings) {
      if (item.lifecycle === 'UPCOMING') upcoming++
      else if (item.lifecycle === 'COMPLETED') completed++
      else cancelled++
    }
    return {
      all: classifiedBookings.length,
      upcoming,
      completed,
      cancelled,
    }
  }, [classifiedBookings])

  const visibleBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return classifiedBookings.filter((item) => {
      if (activeFilter !== 'ALL' && item.lifecycle !== activeFilter) return false
      if (!q) return true
      const t = item.raw
      const inTicket = String(t.ticketNo || '').toLowerCase().includes(q)
      const inRoute = `${t.route?.from || ''} ${t.route?.to || ''}`.toLowerCase().includes(q)
      const inPax = Array.isArray(t.passengers)
        ? t.passengers.some((p: any) => String(p.name || '').toLowerCase().includes(q))
        : false
      return inTicket || inRoute || inPax
    })
  }, [classifiedBookings, activeFilter, searchQuery])

  return (
    <main className="hub-page min-h-screen bg-[#F8FAFC] text-gray-900 pb-14 font-jakarta">
      {/* Sticky Top Header */}
      <header className="availability-header hub-header sticky top-0 z-50 bg-white border-b border-gray-200 shadow-xs flex items-center justify-between px-3 sm:px-6 h-16">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/"
            aria-label="Back home"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-600 hover:text-gray-950 hover:bg-gray-100 transition-colors"
          >
            <ArrowLeft size={19} />
          </Link>
          <Link
            href="/"
            className="page-brand flex items-center gap-2 group"
            aria-label="Uday Travels Home"
            title="Uday Travels Home"
          >
            <span
              className="page-brand-mark bg-[#F8B018] font-black rounded-lg w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-xs tracking-wider shadow-xs group-hover:scale-105 transition-transform"
              style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="page-brand-name font-black tracking-widest text-xs sm:text-sm text-gray-950 group-hover:text-[#D97706] transition-colors">
              UDAY TRAVELS
            </span>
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
            <Link
              href="/account"
              aria-label="My Account"
              className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-2xs"
            >
              <User size={14} className="stroke-[2.2]" />
              <span>{currentUser ? (userName || 'My Account') : 'Account'}</span>
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label="Open menu"
            className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
          >
            <Menu size={22} />
          </button>
        </div>
      </header>

      {/* Clean Title & Summary Ribbon */}
      <section className="bg-white border-b border-gray-200/80 py-5 sm:py-6 px-4 sm:px-6 lg:px-8 shadow-2xs">
        <div className="max-w-xl lg:max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#F8B018]" />
              <span className="text-[10px] font-black uppercase tracking-widest text-[#B45309]">
                PASSENGER HUB
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-gray-950 tracking-tight mt-0.5 mb-0">
              My Bookings
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1 mb-0">
              All your upcoming, completed, and previous bookings sorted chronologically.
            </p>
          </div>

          {!loading && counts.all > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 font-bold text-xs">
                <TicketIcon size={13} className="text-[#F8B018]" />
                <span>{counts.all} Total</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs">
                <span>{counts.upcoming} Upcoming</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs">
                <span>{counts.completed} Completed</span>
              </span>
              {counts.cancelled > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs">
                  <span>{counts.cancelled} Cancelled</span>
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="hub-content space-y-5 max-w-xl lg:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {/* Search & Filter Controls Bar (Aligned Side-by-Side on Laptop) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            {(
              [
                { id: 'ALL', label: `All (${counts.all})` },
                { id: 'UPCOMING', label: `Upcoming (${counts.upcoming})` },
                { id: 'COMPLETED', label: `Previous / Past (${counts.completed})` },
                { id: 'CANCELLED', label: `Cancelled (${counts.cancelled})` },
              ] as Array<{ id: BookingFilter; label: string }>
            ).map((tab) => {
              const active = activeFilter === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#0B0F19] border-[#0B0F19] text-[#F8B018] font-bold shadow-xs'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 font-semibold'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          {/* Search Bar */}
          <form
            onSubmit={handleSearch}
            className="relative flex items-center gap-2 bg-white rounded-2xl border border-gray-200 p-1.5 pl-3 shadow-2xs focus-within:border-[#F8B018] focus-within:ring-2 focus-within:ring-[#F8B018]/20 transition-all lg:w-[360px] shrink-0"
          >
            <Search size={16} className="text-gray-400 shrink-0" />
            <input
              type="text"
              placeholder="Search PNR, route, or passenger..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent border-0 outline-none text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 font-medium py-1"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleResetSearch}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md cursor-pointer"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-black text-xs transition-colors shadow-2xs shrink-0 cursor-pointer"
            >
              Find
            </button>
          </form>
        </div>

        {loading && (
          <div className="py-14 text-center bg-white rounded-2xl border border-gray-200 shadow-xs animate-in fade-in duration-300">
            <div className="relative w-14 h-14 flex items-center justify-center mx-auto mb-3">
              <div className="absolute inset-0 rounded-2xl bg-[#F8B018]/15 animate-ping" />
              <div className="w-12 h-12 rounded-2xl bg-white border border-amber-200 shadow-sm flex items-center justify-center relative z-10">
                <Loader2 size={24} className="animate-spin text-[#F8B018]" />
              </div>
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-slate-700 font-mono">
              Loading your bookings...
            </p>
          </div>
        )}

        {!loading && visibleBookings.length === 0 && (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 sm:p-10 text-center space-y-3 shadow-xs">
            <TicketIcon size={38} className="text-gray-300 mx-auto" />
            <h3 className="text-base font-bold text-gray-900">
              {currentUser ? 'No Matching Bookings Found' : 'Sign in to see your bookings'}
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto">
              {currentUser
                ? 'Try switching tabs above, clearing your search query, or book your next Ahilyanagar ⇄ Pune journey.'
                : 'Log in to your Uday Travels account or search directly by PNR ticket number above.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href="/availability"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#F8B018] text-gray-950 font-bold text-xs rounded-xl shadow-xs hover:bg-[#e09b0b] transition-colors"
              >
                Book a Journey <ArrowRight size={14} />
              </Link>
              {!currentUser && (
                <Link
                  href="/account?mode=login&redirect=/bookings"
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-white border border-gray-300 text-gray-800 font-bold text-xs rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}

        {/* 2-Column Laptop Grid of Visually Distinct Booking Cards */}
        {!loading && visibleBookings.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {visibleBookings.map(({ raw: t, cancelled, lifecycle, depTimeRaw, tl }) => {
              const dateWithDay = formatDateWithDay(t.travelDate)
              const depTime12h = formatTime12h(depTimeRaw, t.travelDate)
              const arrTime12h = t.drop?.time
                ? formatTime12h(t.drop.time, t.travelDate)
                : computeArrival12h(depTimeRaw, t.travelDate)

              const canCancelTicket =
                !cancelled && String(t.status || '').trim().toUpperCase() === 'CONFIRMED' && !tl.isClosed

              const totalPaise = t.fare?.totalPaise || (t.fare?.total ? t.fare.total * 100 : 20000)
              const totalFormatted = `₹${(totalPaise / 100).toFixed(2)}`
              const passengers = Array.isArray(t.passengers) ? t.passengers : []
              const seatList = passengers.map((p: any) => p.seat).filter(Boolean).join(', ')
              const passengerNames = passengers.map((p: any) => p.name).filter(Boolean).join(', ')

              const fromCity = t.route?.from || (t.routeId === 'PUN_AHM' ? 'Pune' : 'Ahilyanagar')
              const toCity = t.route?.to || (t.routeId === 'PUN_AHM' ? 'Ahilyanagar' : 'Pune')

              const topAccentClass =
                lifecycle === 'CANCELLED'
                  ? 'border-t-4 border-t-rose-500 bg-white'
                  : lifecycle === 'COMPLETED'
                  ? 'border-t-4 border-t-slate-400 bg-white/95'
                  : 'border-t-4 border-t-[#F8B018] bg-white'

              return (
                <article
                  key={t.ticketNo}
                  data-testid={`booking-card-${t.ticketNo}`}
                  className={`booking-card rounded-2xl border border-gray-200/90 ${topAccentClass} p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4`}
                >
                  <div className="space-y-3.5">
                    {/* Header: Distinct Lifecycle Status Pill + PNR Copy */}
                    <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3 flex-wrap">
                      <div className="flex items-center gap-2">
                        {cancelled ? (
                          <span
                            data-testid={`status-badge-${t.ticketNo}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-black tracking-wide"
                          >
                            <XCircle size={13} className="text-rose-600 stroke-[2.5]" /> CANCELLED
                          </span>
                        ) : lifecycle === 'COMPLETED' ? (
                          <span
                            data-testid={`status-badge-${t.ticketNo}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-black tracking-wide"
                          >
                            <CheckCircle2 size={13} className="text-slate-600 stroke-[2.5]" /> COMPLETED
                          </span>
                        ) : (
                          <span
                            data-testid={`status-badge-${t.ticketNo}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-black tracking-wide"
                          >
                            <CheckCircle2 size={13} className="text-emerald-600 stroke-[2.5]" /> CONFIRMED
                          </span>
                        )}

                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                            lifecycle === 'UPCOMING'
                              ? 'bg-amber-100 text-amber-900'
                              : lifecycle === 'COMPLETED'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {lifecycle === 'UPCOMING'
                            ? 'Upcoming Trip'
                            : lifecycle === 'COMPLETED'
                            ? 'Past Journey'
                            : 'Refunded / Void'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 px-2.5 py-1 rounded-lg">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">PNR</span>
                        <code className="text-xs font-mono font-black text-gray-900">{t.ticketNo}</code>
                        <button
                          type="button"
                          onClick={() => copyTicketNo(t.ticketNo)}
                          className="text-gray-400 hover:text-[#D97706] p-0.5 transition-colors cursor-pointer"
                          title="Copy Ticket Number"
                          aria-label="Copy Ticket Number"
                        >
                          {copiedTicket === t.ticketNo ? (
                            <Check size={13} className="text-emerald-600" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Corridor & Bus Identity */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg sm:text-xl font-black text-gray-950 tracking-tight m-0 flex items-center gap-2">
                          <span>{fromCity}</span>
                          <span className="text-[#F8B018]">→</span>
                          <span>{toCity}</span>
                        </h2>
                        <div className="flex items-center gap-2 text-xs text-gray-500 font-medium mt-1">
                          <Calendar size={12} className="text-amber-600 shrink-0" />
                          <span>{dateWithDay}</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold bg-slate-900 text-[#F8B018] px-2.5 py-1 rounded-lg">
                          <BusFront size={12} />
                          {t.busNumber || 'MH 16 DP 4951'}
                        </span>
                      </div>
                    </div>

                    {/* Visual Departure -> Arrival Timeline with Pickup & Drop Stops */}
                    <div
                      className={`rounded-xl border p-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 ${
                        cancelled
                          ? 'bg-rose-50/40 border-rose-100'
                          : lifecycle === 'COMPLETED'
                          ? 'bg-slate-50/80 border-slate-200/80'
                          : 'bg-amber-50/60 border-amber-200/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
                          Pickup (IST)
                        </span>
                        <strong className="text-base sm:text-lg font-black font-mono text-gray-950 block leading-tight">
                          {depTime12h}
                        </strong>
                        <span className="text-xs font-semibold text-gray-700 truncate block mt-0.5 flex items-center gap-1">
                          <MapPin size={11} className="text-emerald-600 shrink-0" />
                          <span className="truncate">{t.pickup?.name || 'Boarding Stop'}</span>
                        </span>
                      </div>

                      <div className="flex flex-col items-center justify-center px-1">
                        <span className="text-[10px] font-bold text-gray-600 bg-white border border-gray-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                          3h 15m
                        </span>
                        <div className="w-12 border-t border-dashed border-gray-300 mt-1.5" />
                      </div>

                      <div className="text-right min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
                          Est. Arrival
                        </span>
                        <strong className="text-base sm:text-lg font-black font-mono text-gray-950 block leading-tight">
                          {arrTime12h}
                        </strong>
                        <span className="text-xs font-semibold text-gray-700 truncate block mt-0.5">
                          {t.drop?.name || 'Destination Stop'}
                        </span>
                      </div>
                    </div>

                    {/* Passenger Names, Seats & Fare Comparison Strip */}
                    <div className="grid grid-cols-3 gap-2 py-2.5 px-3 rounded-xl bg-gray-50/90 border border-gray-100">
                      <div className="min-w-0">
                        <small className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                          Passengers
                        </small>
                        <b className="text-xs font-bold text-gray-900 truncate block mt-0.5" title={passengerNames}>
                          {passengerNames || `${passengers.length || 1} Traveller`}
                        </b>
                      </div>

                      <div className="text-center border-x border-gray-200/70 px-1.5">
                        <small className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                          Seats
                        </small>
                        <b className="text-xs font-mono font-black text-gray-900 block truncate mt-0.5">
                          {seatList || 'Seat 1'}
                        </b>
                      </div>

                      <div className="text-right">
                        <small className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                          {cancelled ? 'Refunded' : 'Amount Paid'}
                        </small>
                        <b
                          className={`text-xs sm:text-sm font-mono font-black block mt-0.5 ${
                            cancelled ? 'text-rose-600 line-through' : 'text-[#B45309]'
                          }`}
                        >
                          {totalFormatted}
                        </b>
                      </div>
                    </div>
                  </div>

                  {/* Card Actions Pinned Flush to Bottom */}
                  <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2 mt-auto">
                    <Link
                      className="flex-1 min-w-[120px] min-h-[42px] rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                      href={`/ticket/${t.ticketNo}`}
                    >
                      <span>View Ticket</span>
                      <ArrowRight size={15} />
                    </Link>

                    <a
                      href={`/api/tickets/${t.ticketNo}/pdf`}
                      download={`UdayTravels-${t.ticketNo}.pdf`}
                      className="min-h-[42px] px-3.5 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                      title="Download Ticket as PDF"
                    >
                      <Download size={14} className="text-amber-600 shrink-0" />
                      <span>PDF</span>
                    </a>

                    {lifecycle === 'UPCOMING' && t.tripId && (
                      <Link
                        href={`/track?tripId=${encodeURIComponent(t.tripId)}&ticketNo=${encodeURIComponent(t.ticketNo)}`}
                        className="min-h-[42px] px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                        title="Live GPS Bus Tracking"
                      >
                        <Navigation size={13} />
                        <span>Track</span>
                      </Link>
                    )}

                    {canCancelTicket && (
                      <button
                        type="button"
                        data-testid={`cancel-button-${t.ticketNo}`}
                        onClick={() => setSelectedTicketForCancel(t.ticketNo)}
                        className="min-h-[42px] px-3.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Clock size={13} />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* Quick Book New Journey Card */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs">
          <Link
            href="/availability"
            className="flex items-center gap-3.5 p-4 sm:p-5 hover:bg-amber-50/40 transition-colors group"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-[#F8B018] flex items-center justify-center shrink-0 border border-amber-200/60 group-hover:bg-[#F8B018] group-hover:text-gray-950 transition-colors">
              <BusFront size={20} />
            </div>
            <div className="flex-1 min-w-0">
              <b className="text-xs sm:text-sm font-black text-gray-900 block group-hover:text-[#D97706] transition-colors">
                Book a new journey
              </b>
              <small className="text-[11px] sm:text-xs text-gray-500 block">
                Ahilyanagar (05:30 AM, 06:30 AM) ⇄ Pune (04:30 PM, 06:30 PM) · Flat ₹200
              </small>
            </div>
            <ArrowRight size={17} className="text-gray-400 group-hover:text-gray-700 transition-colors" />
          </Link>
        </div>
      </div>

      {/* Cancellation Modal on "My Bookings" page */}
      {selectedTicketForCancel && (
        <CancellationModal
          ticketNo={selectedTicketForCancel}
          isOpen={Boolean(selectedTicketForCancel)}
          initialTicket={tickets.find((t: any) => t.ticketNo === selectedTicketForCancel)}
          onClose={() => setSelectedTicketForCancel(null)}
          onSuccess={(res) => {
            setTickets((prev) =>
              prev.map((item) =>
                item.ticketNo === res.ticketNo ? { ...item, status: 'CANCELLED' } : item
              )
            )
            setSelectedTicketForCancel(null)
          }}
        />
      )}

      {/* Navigation Drawer */}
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
