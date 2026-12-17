'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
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
import { subscribeToAuth, signOutUser, fetchCurrentProfile, waitForClientAuthReady, isUserLoggedIn } from '@/lib/auth/client-auth'
import { recoverPendingPaymentsClient } from '@/lib/payments/recovery'
import { CancellationModal } from '@/components/cancellation/CancellationModal'
import NavDrawer from '@/components/navigation/NavDrawer'
import { EmptyBookingsState } from '@/components/bookings/EmptyBookingsState'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import { BookingOptionsMenu } from '@/components/bookings/BookingOptionsMenu'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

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
  const router = useRouter()
  const { lang, isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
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
      await recoverPendingPaymentsClient().catch(() => null)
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

  // Load user's bookings from API in parallel with profile fetch and reconcile with local storage
  useEffect(() => {
    let active = true
    let authResolved = false

    void waitForClientAuthReady().then((restored) => {
      authResolved = true
      if (!active) return
      if (!restored && !isUserLoggedIn(null)) {
        setLoading(false)
        router.replace('/account?mode=login&redirect=%2Fbookings')
      }
    })

    const unsub = subscribeToAuth(async (user) => {
      if (!active) return
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        await Promise.all([
          fetchCurrentProfile()
            .then(({ profile }) => {
              if (active && profile?.name) setUserName(profile.name)
            })
            .catch(() => {}),
          loadAllUserBookings(user),
        ])
      } else if (authResolved && !isUserLoggedIn(null)) {
        setCurrentUser(null)
        setUserName('')
        setTickets([])
        setLoading(false)
        router.replace('/account?mode=login&redirect=%2Fbookings')
      }
    })

    return () => {
      active = false
      unsub()
    }
  }, [router])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setTickets([])
    setSheet(false)
    router.replace('/account?mode=login&redirect=%2Fbookings')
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
      const headers = await getApiAuthHeaders()
      const res = await fetch(`/api/bookings?ticketNo=${encodeURIComponent(upperQ)}`, { headers })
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
    <main className={`hub-page min-h-screen text-gray-900 font-jakarta ${nativeAppMode ? 'bg-[#F7F7F5] pb-24' : 'bg-[#F8FAFC] pb-14'}`}>
      {nativeAppMode ? (
        <NativeAppHeader backHref="/" title={isMr ? 'माझी तिकिटे' : 'My Bookings'} />
      ) : (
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
              className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0"
              aria-label="Uday Travels Home"
              title="Uday Travels Home"
            >
              <span
                className="brand-logo-mark bg-[#F8B018] font-black rounded-lg w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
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
              <Link
                href="/account"
                aria-label={isMr ? 'माझे खाते' : 'My Account'}
                className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-2xs"
              >
                <User size={14} className="stroke-[2.2]" />
                <span>{currentUser ? (userName || (isMr ? 'माझे खाते' : 'My Account')) : (isMr ? 'खाते' : 'Account')}</span>
              </Link>
            </nav>

            <LanguageToggle variant="light" compact />
            <button
              type="button"
              onClick={() => setSheet(true)}
              aria-label={isMr ? 'मेनू उघडा' : 'Open menu'}
              className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
            >
              <Menu size={22} />
            </button>
          </div>
        </header>
      )}

      {/* Clean Title & Summary Ribbon */}
      <section className="bg-white border-b border-gray-200/80 py-5 sm:py-6 px-4 sm:px-6 lg:px-8 shadow-2xs">
        <div className="max-w-xl lg:max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#F8B018]" />
              <span className="text-[10px] font-black uppercase tracking-widest text-[#B45309]">
                {isMr ? 'प्रवासी केंद्र' : 'PASSENGER HUB'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-gray-950 tracking-tight mt-0.5 mb-0">
              {isMr ? 'माझी तिकिटे' : 'My Bookings'}
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1 mb-0">
              {isMr
                ? 'तुमची सर्व पुढील, पूर्ण झालेली आणि रद्द तिकिटे येथे पाहता येतील.'
                : 'All your upcoming, completed, and previous bookings sorted chronologically.'}
            </p>
          </div>
        </div>
      </section>

      <div className="space-y-5 w-full max-w-xl lg:max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
        {/* Search & Filter Controls Bar (Aligned Side-by-Side on Laptop) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Status Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 scrollbar-none">
            {(
              [
                { id: 'ALL', label: isMr ? `सर्व (${counts.all})` : `All (${counts.all})` },
                { id: 'UPCOMING', label: isMr ? `येणारे प्रवास (${counts.upcoming})` : `Upcoming (${counts.upcoming})` },
                { id: 'COMPLETED', label: isMr ? `झालेले प्रवास (${counts.completed})` : `Previous / Past (${counts.completed})` },
                { id: 'CANCELLED', label: isMr ? `रद्द तिकिटे (${counts.cancelled})` : `Cancelled (${counts.cancelled})` },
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
                      ? 'bg-[#F8B018] border-[#F59E0B] text-[#0B0F19] font-extrabold shadow-xs'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-amber-50/60 hover:border-amber-300 font-semibold'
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
              placeholder={isMr ? 'तिकीट नंबर, मार्ग किंवा नाव शोधा...' : 'Search PNR, route, or passenger...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent border-0 outline-none text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 font-medium py-1"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleResetSearch}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md cursor-pointer"
                aria-label={isMr ? 'शोध पुसून टाका' : 'Clear search'}
              >
                <X size={15} />
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-black text-xs transition-colors shadow-2xs shrink-0 cursor-pointer"
            >
              {isMr ? 'शोधा' : 'Find'}
            </button>
          </form>
        </div>

        {loading && <LoadingSplash message={isMr ? 'तुमची तिकिटे शोधत आहे...' : 'Loading your bookings...'} />}

        {!loading && visibleBookings.length === 0 && (
          <EmptyBookingsState
            title={
              searchQuery.trim()
                ? (isMr ? 'कोणतेही जुळणारे तिकीट सापडले नाही.' : 'No matching trips found.')
                : activeFilter === 'COMPLETED'
                ? (isMr ? 'तुमचे कोणतेही पूर्ण झालेले प्रवास नाहीत.' : 'You have no completed trips.')
                : activeFilter === 'CANCELLED'
                ? (isMr ? 'तुमचे कोणतेही रद्द तिकीट नाही.' : 'You have no cancelled trips.')
                : (isMr ? 'तुमचे कोणतेही पुढील प्रवास नाहीत.' : 'You have no upcoming trips.')
            }
            subtitle={
              searchQuery.trim()
                ? (isMr ? 'कृपया दुसरे नाव शोधा किंवा वरील टॅब बदला.' : 'Try clearing your search query or switching tabs above.')
                : (isMr ? 'आजच तुमचे नवीन तिकीट बुक करा!' : 'Plan your next journey today!')
            }
            extraAction={
              <>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    className="inline-flex items-center justify-center px-6 h-11 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    {isMr ? 'शोध काढा' : 'Clear search'}
                  </button>
                )}
                {!currentUser && (
                  <Link
                    href="/account?mode=login&redirect=/bookings"
                    className="inline-flex items-center justify-center px-6 h-11 rounded-full bg-white border border-gray-200 text-gray-800 font-bold text-xs sm:text-sm hover:bg-gray-50 transition-colors"
                  >
                    {isMr ? 'लॉगिन करा' : 'Sign In'}
                  </Link>
                )}
              </>
            }
          />
        )}

        {/* Clean Single-Column Ticket List (One Below One) */}
        {!loading && visibleBookings.length > 0 && (
          <div className="flex flex-col gap-4 w-full">
            {visibleBookings.map(({ raw: t, cancelled, lifecycle, depTimeRaw, tl }) => {
              const dateWithDay = formatDateWithDay(t.travelDate)
              const depTime12h = formatTime12h(depTimeRaw, t.travelDate)

              const canCancelTicket =
                !cancelled && String(t.status || '').trim().toUpperCase() === 'CONFIRMED' && !tl.isClosed

              const totalPaise = t.fare?.totalPaise || (t.fare?.total ? t.fare.total * 100 : 20000)
              const totalFormatted = `₹${(totalPaise / 100).toFixed(2)}`
              const passengers = Array.isArray(t.passengers) ? t.passengers : []
              const seatList = passengers.map((p: any) => p.seat).filter(Boolean).join(', ')

              const fromCity = t.route?.from || (t.routeId === 'PUN_AHM' ? 'Pune' : 'Ahilyanagar')
              const toCity = t.route?.to || (t.routeId === 'PUN_AHM' ? 'Ahilyanagar' : 'Pune')

              return (
                <article
                  key={t.ticketNo}
                  data-testid={`booking-card-${t.ticketNo}`}
                  className="booking-card rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 shadow-xs transition-shadow hover:shadow-sm space-y-3.5"
                >
                  {/* Top Row: PNR + Status Badge + Three-Dot Corner Menu */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <code className="text-xs font-mono font-bold text-gray-800">{t.ticketNo}</code>
                      {cancelled ? (
                        <span
                          data-testid={`status-badge-${t.ticketNo}`}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[11px] font-bold uppercase tracking-wide"
                        >
                          {isMr ? 'रद्द' : 'Cancelled'}
                        </span>
                      ) : lifecycle === 'COMPLETED' ? (
                        <span
                          data-testid={`status-badge-${t.ticketNo}`}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold uppercase tracking-wide"
                        >
                          {isMr ? 'प्रवास पूर्ण' : 'Completed'}
                        </span>
                      ) : (
                        <span
                          data-testid={`status-badge-${t.ticketNo}`}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold uppercase tracking-wide"
                        >
                          {isMr ? 'पक्के तिकीट' : 'Confirmed'}
                        </span>
                      )}
                    </div>

                    <BookingOptionsMenu
                      ticketNo={t.ticketNo}
                      canCancel={canCancelTicket}
                      onCancelClick={() => setSelectedTicketForCancel(t.ticketNo)}
                    />
                  </div>

                  {/* Essential Route & Schedule Line */}
                  <div className="space-y-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-gray-950 m-0 flex items-center gap-2">
                      <span>{cityLabel(fromCity, lang)}</span>
                      <span className="text-[#D97706]">&rarr;</span>
                      <span>{cityLabel(toCity, lang)}</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-gray-600 m-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span>{isMr ? dateLabel(t.travelDate, 'mr') : dateWithDay}</span>
                      <span className="text-gray-300">&bull;</span>
                      <span className="font-mono font-semibold text-gray-800">{depTime12h}</span>
                      <span className="text-gray-300">&bull;</span>
                      <span>{isMr ? `सीट: ${seatList || '1'}` : `Seats: ${seatList || '1'}`}</span>
                      <span className="text-gray-300">&bull;</span>
                      <span className={`font-mono font-bold ${cancelled ? 'text-rose-600 line-through' : 'text-gray-900'}`}>
                        {totalFormatted}
                      </span>
                    </p>
                  </div>

                  {/* Clean Action Button */}
                  <div className="pt-1">
                    <Link
                      className="inline-flex items-center justify-center gap-1.5 h-[40px] px-5 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-bold text-xs shadow-2xs transition-colors"
                      href={`/ticket/${t.ticketNo}`}
                    >
                      <span>{isMr ? 'तिकीट पहा' : 'View Ticket'}</span>
                      <ArrowRight size={14} />
                    </Link>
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
                {isMr ? 'नवीन प्रवासाचे तिकीट बुक करा' : 'Book a new journey'}
              </b>
              <small className="text-[11px] sm:text-xs text-gray-500 block">
                {isMr
                  ? 'अहिल्यानगर (सकाळी ०५:३०, ०६:३०) ⇄ पुणे (संध्याकाळी ०४:३०, ०६:३०) · फक्त ₹२००'
                  : 'Ahilyanagar (05:30 AM, 06:30 AM) ⇄ Pune (04:30 PM, 06:30 PM) · Flat ₹200'}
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
