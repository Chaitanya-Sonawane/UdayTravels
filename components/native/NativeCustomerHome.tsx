'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { User } from 'firebase/auth'
import {
  ArrowRight,
  ArrowUpDown,
  Bell,
  Bus,
  CalendarDays,
  ChevronRight,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  Sparkles,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react'
import { todayIST, getNextDate } from '@/lib/time/ist'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import { useBookingStore } from '@/lib/booking-store'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import type { BusinessSettings } from '@/lib/config/site-settings'

interface UpcomingTicketPreview {
  ticketNo: string
  fromCity?: string
  toCity?: string
  routeId?: string
  travelDate?: string
  departureTime?: string
  status?: string
  seatIds?: string[]
  passengers?: Array<{ seatId?: string; seat?: string }>
}

interface NativeCustomerHomeProps {
  currentUser: User | null
  userName: string
  siteSettings: BusinessSettings
}

function formatAppCardDate(dateStr: string, lang: 'en' | 'mr'): string {
  if (lang === 'mr') return dateLabel(dateStr, 'mr')
  try {
    return new Date(`${dateStr}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return dateStr
  }
}

export function NativeCustomerHome({
  currentUser,
  userName,
  siteSettings,
}: NativeCustomerHomeProps) {
  const router = useRouter()
  const { lang, isMr } = useUserLanguage()

  const todayStr = useMemo(() => todayIST(), [])
  const tomorrowStr = useMemo(() => getNextDate(todayStr, 1), [todayStr])

  const [fromCity, setFromCity] = useState<'Ahilyanagar' | 'Pune'>('Ahilyanagar')
  const [toCity, setToCity] = useState<'Ahilyanagar' | 'Pune'>('Pune')
  const [selectedDate, setSelectedDate] = useState<string>(tomorrowStr)
  const [passengerCount, setPassengerCount] = useState<number>(1)
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false)
  const [searching, setSearching] = useState(false)

  const [walletDisplay, setWalletDisplay] = useState<string | null>(null)
  const [upcomingTicket, setUpcomingTicket] = useState<UpcomingTicketPreview | null>(null)

  const route: 'AHM_PUN' | 'PUN_AHM' = fromCity === 'Ahilyanagar' ? 'AHM_PUN' : 'PUN_AHM'

  useEffect(() => {
    if (!currentUser || currentUser.isAnonymous) {
      setWalletDisplay(null)
      setUpcomingTicket(null)
      return
    }
    let active = true

    const loadUserDashboard = async () => {
      try {
        const headers = await getApiAuthHeaders()
        const [walletRes, bookingsRes] = await Promise.all([
          fetch('/api/wallet', { headers }).catch(() => null),
          fetch('/api/bookings', { headers }).catch(() => null),
        ])

        if (active && walletRes && walletRes.ok) {
          const wData = await walletRes.json().catch(() => null)
          if (wData?.availableDisplay) {
            setWalletDisplay(String(wData.availableDisplay))
          }
        }

        if (active && bookingsRes && bookingsRes.ok) {
          const bData = await bookingsRes.json().catch(() => null)
          const list: UpcomingTicketPreview[] = Array.isArray(bData?.tickets) ? bData.tickets : []
          const activeUpcoming = list
            .filter(
              (t) =>
                String(t.status || '').toUpperCase() === 'CONFIRMED' &&
                String(t.travelDate || '') >= todayStr
            )
            .sort((a, b) => String(a.travelDate || '').localeCompare(String(b.travelDate || '')))
          setUpcomingTicket(activeUpcoming[0] || null)
        }
      } catch {
        // Non-blocking dashboard enrichment
      }
    }

    void loadUserDashboard()
    return () => {
      active = false
    }
  }, [currentUser, todayStr])

  const handleSwap = () => {
    setFromCity((prev) => (prev === 'Ahilyanagar' ? 'Pune' : 'Ahilyanagar'))
    setToCity((prev) => (prev === 'Pune' ? 'Ahilyanagar' : 'Pune'))
  }

  const handleSearchBuses = () => {
    setSearching(true)
    const store = useBookingStore.getState()
    store.setPassengerCount(passengerCount)
    store.setJourney({
      from: fromCity,
      to: toCity,
      routeId: route,
      tripId: '',
      busId: '',
      busName: '',
      date: selectedDate,
      departure: '',
      arrival: '',
      fare: 200,
    })
    router.push(`/availability?route=${route}&date=${selectedDate}&pax=${passengerCount}`)
  }

  const firstName = useMemo(() => {
    const raw = (userName || currentUser?.displayName || '').trim()
    if (!raw) return ''
    return raw.split(/\s+/)[0] || raw
  }, [userName, currentUser])

  const profileInitial = (firstName || currentUser?.phoneNumber || 'U').charAt(0).toUpperCase()

  const upcomingSeats = useMemo(() => {
    if (!upcomingTicket) return []
    if (Array.isArray(upcomingTicket.seatIds) && upcomingTicket.seatIds.length > 0) {
      return upcomingTicket.seatIds
    }
    if (Array.isArray(upcomingTicket.passengers)) {
      return upcomingTicket.passengers.map((p) => p.seatId || p.seat).filter(Boolean) as string[]
    }
    return []
  }, [upcomingTicket])

  return (
    <div
      data-testid="native-customer-home"
      className="min-h-screen w-full max-w-full overflow-x-clip bg-gradient-to-b from-[#FFF6D6] via-[#FBF9F3] to-[#FFFFFF] text-gray-950 pb-24 font-sans"
    >
      {/* ------------------------------------------------------------------ */}
      {/* 1. CLEAN LIGHT APP HEADER BAR                                      */}
      {/* ------------------------------------------------------------------ */}
      <header className="sticky top-0 z-50 bg-[#FBF9F3]/90 backdrop-blur-lg border-b border-amber-200/50 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-8 h-8 rounded-lg bg-[#F8B018] text-gray-950 font-black flex items-center justify-center text-xs shadow-sm shrink-0"
            style={{ backgroundColor: '#F8B018', color: '#111827' }}
          >
            UT
          </span>
          <span className="font-chakra text-base font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
            UDAY <span className="text-[#D97706]">TRAVELS</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageToggle variant="light" compact />

          <Link
            href="/bookings"
            aria-label={isMr ? 'सूचना आणि तिकिटे' : 'Notifications and tickets'}
            className="w-8 h-8 rounded-xl bg-white border border-stone-200 text-gray-700 hover:text-gray-950 flex items-center justify-center no-underline shadow-2xs active:scale-95"
          >
            <Bell size={15} strokeWidth={2.2} />
          </Link>

          <Link
            href="/account"
            aria-label={isMr ? 'माझे खाते' : 'Account'}
            className="w-8 h-8 rounded-xl bg-[#F8B018] text-gray-950 font-black text-xs flex items-center justify-center no-underline shadow-xs active:scale-95"
          >
            {currentUser && !currentUser.isAnonymous ? profileInitial : <UserRound size={15} strokeWidth={2.3} />}
          </Link>
        </div>
      </header>

      <div className="max-w-lg mx-auto px-4 pt-5 space-y-5">
        {/* ---------------------------------------------------------------- */}
        {/* 2. CLEAN HERO HEADLINE (NO BUS ILLUSTRATION AS REQUESTED)        */}
        {/* ---------------------------------------------------------------- */}
        <section className="space-y-2">
          {firstName && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100/80 border border-amber-300/60 text-amber-900 text-[11px] font-bold">
              <span>{isMr ? `नमस्कार, ${firstName}` : `Hi, ${firstName}`}</span>
              {walletDisplay && (
                <>
                  <span>•</span>
                  <span>{isMr ? `वॉलेट ${walletDisplay}` : `Wallet ${walletDisplay}`}</span>
                </>
              )}
            </div>
          )}

          <h1 className="text-[30px] sm:text-4xl font-black text-gray-950 tracking-tight leading-[1.08]">
            {isMr ? (
              <>
                तुमचा बस प्रवास{' '}
                <span className="text-[#D97706]">सोप्या पद्धतीने बुक करा.</span>
              </>
            ) : (
              <>
                Book your
                <br />
                bus journey.
              </>
            )}
          </h1>

          <p className="text-sm text-stone-600 font-medium leading-relaxed max-w-sm">
            {isMr
              ? 'अहिल्यानगर ⇄ पुणे आणि उदय ट्रॅव्हल्सच्या विश्वासार्ह बस सेवा.'
              : 'Ahilyanagar ⇄ Pune and scheduled departures with Uday Travels.'}
          </p>

          {siteSettings.announcementBanner?.trim() && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-amber-100/75 border border-amber-300 text-amber-950 text-xs font-semibold">
              <Sparkles size={14} className="text-[#D97706] shrink-0" />
              <span className="truncate">{siteSettings.announcementBanner}</span>
            </div>
          )}
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* 3. MAIN SEARCH CARD ("WHERE DO YOU WANT TO GO?")                 */}
        {/* ---------------------------------------------------------------- */}
        <section
          aria-label={isMr ? 'बस शोध कार्ड' : 'Where do you want to go?'}
          className="rounded-3xl bg-white border border-stone-200/90 shadow-[0_14px_38px_-12px_rgba(17,24,39,0.12)] p-4 sm:p-5 space-y-3.5"
        >
          <h2 className="text-sm font-black text-gray-950 tracking-tight">
            {isMr ? 'तुम्हाला कुठे प्रवास करायचा आहे?' : 'Where do you want to go?'}
          </h2>

          {/* Stacked From & To Inputs with Anchored Swap Pill */}
          <div className="relative space-y-2.5">
            <button
              type="button"
              onClick={handleSwap}
              className="w-full text-left rounded-2xl bg-[#FBF9F3] hover:bg-amber-50/70 border border-stone-200 px-3.5 py-2.5 pr-14 flex items-center gap-3 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <MapPin size={18} className="text-[#D97706] shrink-0" strokeWidth={2.2} />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block leading-none">
                  {isMr ? 'कुठून (From)' : 'From'}
                </span>
                <span className="text-sm font-extrabold text-gray-950 block mt-1 truncate">
                  {cityLabel(fromCity, lang)}
                </span>
              </div>
            </button>

            {/* Right-anchored circular Swap button */}
            <button
              type="button"
              onClick={handleSwap}
              aria-label={isMr ? 'शहरे बदला' : 'Swap departure and destination'}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-[#FFF7D6] hover:bg-[#F8B018] border border-amber-300 text-gray-950 flex items-center justify-center shadow-xs cursor-pointer transition-all active:scale-90"
            >
              <ArrowUpDown size={15} strokeWidth={2.4} />
            </button>

            <button
              type="button"
              onClick={handleSwap}
              className="w-full text-left rounded-2xl bg-[#FBF9F3] hover:bg-amber-50/70 border border-stone-200 px-3.5 py-2.5 pr-14 flex items-center gap-3 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <MapPin size={18} className="text-gray-700 shrink-0" strokeWidth={2.2} />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block leading-none">
                  {isMr ? 'कुठे (To)' : 'To'}
                </span>
                <span className="text-sm font-extrabold text-gray-950 block mt-1 truncate">
                  {cityLabel(toCity, lang)}
                </span>
              </div>
            </button>
          </div>

          {/* Date Selector Row + Quick Today/Tomorrow Chips */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setIsDatePickerOpen(true)}
              className="w-full text-left rounded-2xl bg-[#FBF9F3] hover:bg-amber-50/70 border border-stone-200 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CalendarDays size={18} className="text-[#D97706] shrink-0" strokeWidth={2.2} />
                <span className="text-sm font-bold text-gray-950 truncate">
                  {formatAppCardDate(selectedDate, lang)}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedDate(todayStr)
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                    selectedDate === todayStr
                      ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                      : 'bg-white text-stone-600 border-stone-200'
                  }`}
                >
                  {isMr ? 'आज' : 'Today'}
                </span>
                <span
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedDate(tomorrowStr)
                  }}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold border ${
                    selectedDate === tomorrowStr
                      ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                      : 'bg-white text-stone-600 border-stone-200'
                  }`}
                >
                  {isMr ? 'उद्या' : 'Tomorrow'}
                </span>
              </div>
            </button>

            {/* Passenger Count Row */}
            <div className="w-full rounded-2xl bg-[#FBF9F3] border border-stone-200 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Users size={18} className="text-[#D97706] shrink-0" strokeWidth={2.2} />
                <span className="text-sm font-bold text-gray-950 truncate">
                  {isMr
                    ? `${passengerCount} प्रवासी`
                    : `${passengerCount} ${passengerCount === 1 ? 'Passenger' : 'Passengers'}`}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPassengerCount((p) => Math.max(1, p - 1))}
                  disabled={passengerCount <= 1}
                  aria-label={isMr ? 'प्रवासी संख्या कमी करा' : 'Decrease passengers'}
                  className="w-7 h-7 rounded-lg bg-white border border-stone-200 text-gray-800 disabled:opacity-40 flex items-center justify-center cursor-pointer active:scale-90"
                >
                  <Minus size={13} strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setPassengerCount((p) => Math.min(6, p + 1))}
                  disabled={passengerCount >= 6}
                  aria-label={isMr ? 'प्रवासी संख्या वाढवा' : 'Increase passengers'}
                  className="w-7 h-7 rounded-lg bg-white border border-stone-200 text-gray-800 disabled:opacity-40 flex items-center justify-center cursor-pointer active:scale-90"
                >
                  <Plus size={13} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          </div>

          {/* Primary Search Buses CTA */}
          <button
            type="button"
            onClick={handleSearchBuses}
            disabled={searching}
            className="w-full h-12 rounded-2xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-[0.99] text-gray-950 font-black text-sm flex items-center justify-center gap-2 shadow-md shadow-[#F8B018]/25 cursor-pointer transition-all"
          >
            <Search size={16} strokeWidth={2.5} />
            <span>{isMr ? 'बस शोधा' : 'Search Buses'}</span>
            <ArrowRight size={16} strokeWidth={2.5} />
          </button>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* 4. UPCOMING BOARDING PASS SHORTCUT (IF CONFIRMED TICKET EXISTS)   */}
        {/* ---------------------------------------------------------------- */}
        {upcomingTicket && (
          <section className="rounded-3xl bg-white border border-amber-300/80 shadow-sm p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#B45309]">
                <QrCode size={13} />
                <span>{isMr ? 'तुमचा पुढचा प्रवास' : 'Upcoming Trip'}</span>
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                {upcomingTicket.ticketNo}
              </span>
            </div>

            <div className="min-w-0">
              <div className="text-sm font-black text-gray-950 truncate">
                {upcomingTicket.fromCity && upcomingTicket.toCity
                  ? `${cityLabel(upcomingTicket.fromCity, lang)} → ${cityLabel(upcomingTicket.toCity, lang)}`
                  : upcomingTicket.routeId === 'PUN_AHM'
                  ? `${cityLabel('Pune', lang)} → ${cityLabel('Ahilyanagar', lang)}`
                  : `${cityLabel('Ahilyanagar', lang)} → ${cityLabel('Pune', lang)}`}
              </div>
              <div className="text-xs text-stone-600 font-medium mt-0.5 flex flex-wrap items-center gap-2">
                <span>{dateLabel(upcomingTicket.travelDate, lang)}</span>
                {upcomingTicket.departureTime && (
                  <>
                    <span>•</span>
                    <span className="text-gray-950 font-bold">{upcomingTicket.departureTime}</span>
                  </>
                )}
                {upcomingSeats.length > 0 && (
                  <>
                    <span>•</span>
                    <span>
                      {isMr ? 'सीट' : 'Seats'}: {upcomingSeats.join(', ')}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Link
                href={`/ticket/${encodeURIComponent(upcomingTicket.ticketNo)}`}
                className="h-10 rounded-xl bg-[#F8B018] text-gray-950 font-black text-xs flex items-center justify-center gap-1.5 no-underline active:scale-95"
              >
                <QrCode size={14} strokeWidth={2.3} />
                <span>{isMr ? 'ई-तिकीट पहा' : 'View E-Ticket'}</span>
              </Link>
              <Link
                href={`/track?ticketNo=${encodeURIComponent(upcomingTicket.ticketNo)}`}
                className="h-10 rounded-xl bg-[#FBF9F3] border border-stone-200 text-gray-900 font-bold text-xs flex items-center justify-center gap-1.5 no-underline active:scale-95"
              >
                <MapPin size={14} className="text-[#D97706]" />
                <span>{isMr ? 'ट्रॅक करा' : 'Track Bus'}</span>
              </Link>
            </div>
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* 5. QUICK UTILITIES (NO ADDED BUSES — CLEAN APP SHORTCUTS)        */}
        {/* ---------------------------------------------------------------- */}
        <section className="grid grid-cols-3 gap-2.5">
          {[
            { href: '/track', label: isMr ? 'बस ट्रॅक' : 'Track Bus', icon: MapPin },
            { href: '/wallet', label: isMr ? 'वॉलेट' : 'Wallet', icon: Wallet },
            { href: '/hire', label: isMr ? 'बस भाडे' : 'Bus Hire', icon: Bus },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-2xl bg-white border border-stone-200/90 shadow-2xs py-3 px-2 flex flex-col items-center justify-center gap-1.5 no-underline text-gray-900 hover:border-amber-300 active:scale-95 transition-all"
              >
                <span className="w-9 h-9 rounded-xl bg-[#FFF6D6] text-[#B45309] flex items-center justify-center">
                  <Icon size={17} strokeWidth={2.2} />
                </span>
                <span className="text-xs font-extrabold text-center leading-tight">{item.label}</span>
              </Link>
            )
          })}
        </section>

        {/* Compact Sign In prompt if guest */}
        {(!currentUser || currentUser.isAnonymous) && (
          <Link
            href="/account"
            className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-stone-200 px-4 py-3 no-underline shadow-2xs active:scale-[0.99]"
          >
            <div className="min-w-0">
              <div className="text-xs font-black text-gray-950">
                {isMr ? 'लॉगिन करा आणि तिकिटे व्यवस्थापित करा' : 'Sign in to manage bookings & wallet'}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5 truncate">
                {isMr ? 'जलद प्रवासी तपशील व त्वरित परतावा मिळवा.' : 'Save passenger details and track refunds easily.'}
              </div>
            </div>
            <ChevronRight size={16} className="text-[#D97706] shrink-0" />
          </Link>
        )}
      </div>

      {/* DATE PICKER MODAL */}
      <ThemedDatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={(newDate) => {
          setSelectedDate(newDate)
          setIsDatePickerOpen(false)
        }}
        minDate={todayStr}
        title={isMr ? 'प्रवासाची तारीख निवडा' : 'Select Date of Journey'}
        routeContext={`${cityLabel(fromCity, lang)} → ${cityLabel(toCity, lang)}`}
      />
    </div>
  )
}
