'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { User } from 'firebase/auth'
import {
  ArrowRight,
  ArrowUpDown,
  Bus,
  CalendarDays,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { todayIST, getNextDate } from '@/lib/time/ist'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import { useBookingStore } from '@/lib/booking-store'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import { NativeAppHeader } from '@/components/native/NativeAppHeader'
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

  const profileInitial =
    currentUser && !currentUser.isAnonymous
      ? (firstName || currentUser.phoneNumber || 'U').charAt(0).toUpperCase()
      : null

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
      className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F7F7F5] text-gray-950 pb-24 font-sans"
    >
      {/* 1. UNIFIED 58dp APP HEADER */}
      <NativeAppHeader showNotification showProfile profileInitial={profileInitial} />

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-4">
        {siteSettings.announcementBanner?.trim() && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs font-medium">
            <Sparkles size={14} className="text-[#D97706] shrink-0" />
            <span className="truncate">{siteSettings.announcementBanner}</span>
          </div>
        )}

        {/* 2. BOOKING COMPONENT DIRECTLY BELOW HEADER (COMPACT UBER LAYOUT) */}
        <section
          data-tour="find-bus"
          aria-label={isMr ? 'बस शोध फॉर्म' : 'Bus search'}
          className="rounded-2xl bg-white border border-stone-200 p-3.5 space-y-2.5"
        >
          {/* Compact From & To Containers with Swap Button centered on the seam */}
          <div className="relative space-y-2">
            <button
              type="button"
              onClick={handleSwap}
              className="w-full min-h-[50px] h-[50px] text-left rounded-[10px] bg-[#F9FAFB] hover:bg-stone-100 border border-stone-200 px-3 pr-12 flex items-center gap-2.5 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <MapPin size={17} className="text-[#D97706] shrink-0" strokeWidth={2} />
              <span className="text-[13px] font-medium text-stone-500 shrink-0">
                {isMr ? 'कुठून' : 'From'}
              </span>
              <span className="text-[15px] font-semibold text-gray-950 truncate">
                {cityLabel(fromCity, lang)}
              </span>
            </button>

            {/* Swap Button centered cleanly between From and To */}
            <button
              type="button"
              onClick={handleSwap}
              aria-label={isMr ? 'शहरे बदला' : 'Swap cities'}
              className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-white hover:bg-amber-50 border border-stone-300 text-gray-900 flex items-center justify-center cursor-pointer transition-colors active:scale-95"
            >
              <ArrowUpDown size={15} strokeWidth={2} />
            </button>

            <button
              type="button"
              onClick={handleSwap}
              className="w-full min-h-[50px] h-[50px] text-left rounded-[10px] bg-[#F9FAFB] hover:bg-stone-100 border border-stone-200 px-3 pr-12 flex items-center gap-2.5 transition-colors cursor-pointer active:scale-[0.99]"
            >
              <MapPin size={17} className="text-gray-800 shrink-0" strokeWidth={2} />
              <span className="text-[13px] font-medium text-stone-500 shrink-0">
                {isMr ? 'कुठे' : 'To'}
              </span>
              <span className="text-[15px] font-semibold text-gray-950 truncate">
                {cityLabel(toCity, lang)}
              </span>
            </button>
          </div>

          {/* Compact Date Selector Row */}
          <div className="min-h-[48px] rounded-[10px] bg-[#F9FAFB] border border-stone-200 px-3 py-1.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setIsDatePickerOpen(true)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 min-h-[36px] cursor-pointer"
            >
              <CalendarDays size={17} className="text-[#D97706] shrink-0" strokeWidth={2} />
              <span className="text-[14px] font-medium text-gray-950 truncate">
                {formatAppCardDate(selectedDate, lang)}
              </span>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedDate(todayStr)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  selectedDate === todayStr
                    ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                    : 'bg-white text-stone-700 border-stone-200'
                }`}
              >
                {isMr ? 'आज' : 'Today'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowStr)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                  selectedDate === tomorrowStr
                    ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                    : 'bg-white text-stone-700 border-stone-200'
                }`}
              >
                {isMr ? 'उद्या' : 'Tomorrow'}
              </button>
            </div>
          </div>

          {/* Compact Passenger Stepper Row */}
          <div className="min-h-[48px] h-[48px] rounded-[10px] bg-[#F9FAFB] border border-stone-200 px-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Users size={17} className="text-[#D97706] shrink-0" strokeWidth={2} />
              <span className="text-[14px] font-medium text-gray-950 truncate">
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
                aria-label={isMr ? 'प्रवासी कमी करा' : 'Decrease passengers'}
                className="w-8 h-8 rounded-lg bg-white border border-stone-200 text-gray-900 disabled:opacity-40 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Minus size={14} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => setPassengerCount((p) => Math.min(6, p + 1))}
                disabled={passengerCount >= 6}
                aria-label={isMr ? 'प्रवासी वाढवा' : 'Increase passengers'}
                className="w-8 h-8 rounded-lg bg-white border border-stone-200 text-gray-900 disabled:opacity-40 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Plus size={14} strokeWidth={2.2} />
              </button>
            </div>
          </div>

          {/* Prominent Yellow Search Buses CTA */}
          <button
            type="button"
            onClick={handleSearchBuses}
            disabled={searching}
            className="w-full min-h-[50px] h-[50px] rounded-xl bg-[#F8B018] hover:bg-[#e5a010] active:scale-[0.99] text-gray-950 font-semibold text-[15px] flex items-center justify-center gap-2 cursor-pointer transition-colors border-0"
          >
            <Search size={17} strokeWidth={2.2} />
            <span>{isMr ? 'बस शोधा' : 'Search Buses'}</span>
            <ArrowRight size={17} strokeWidth={2.2} />
          </button>
        </section>

        {/* 3. COMPACT QUICK ACTIONS (TIGHT 8px GRID, ZERO EXCESSIVE SPACE/SHADOWS) */}
        <section className="grid grid-cols-3 gap-2">
          <Link
            href="/track"
            className="min-h-[72px] rounded-2xl bg-white border border-stone-200 py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 no-underline text-gray-900 hover:border-[#F8B018] active:scale-95 transition-colors"
          >
            <span className="w-8 h-8 rounded-lg bg-[#FFF6D6] text-gray-900 flex items-center justify-center">
              <MapPin size={17} strokeWidth={2} />
            </span>
            <span className="text-[12px] font-medium text-center leading-tight">
              {isMr ? 'बस ट्रॅक' : 'Track Bus'}
            </span>
          </Link>

          <Link
            href="/wallet"
            className="min-h-[72px] rounded-2xl bg-white border border-stone-200 py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 no-underline text-gray-900 hover:border-[#F8B018] active:scale-95 transition-colors"
          >
            <span className="w-8 h-8 rounded-lg bg-[#FFF6D6] text-gray-900 flex items-center justify-center">
              <Wallet size={17} strokeWidth={2} />
            </span>
            <span className="text-[12px] font-medium text-center leading-tight">
              {walletDisplay ? walletDisplay : isMr ? 'वॉलेट' : 'Wallet'}
            </span>
          </Link>

          <Link
            href="/hire"
            className="min-h-[72px] rounded-2xl bg-white border border-stone-200 py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 no-underline text-gray-900 hover:border-[#F8B018] active:scale-95 transition-colors"
          >
            <span className="w-8 h-8 rounded-lg bg-[#FFF6D6] text-gray-900 flex items-center justify-center">
              <Bus size={17} strokeWidth={2} />
            </span>
            <span className="text-[12px] font-medium text-center leading-tight">
              {isMr ? 'बस भाडे' : 'Bus Hire'}
            </span>
          </Link>
        </section>

        {/* 4. UPCOMING TRIP SHORTCUT (SHOWN ONLY IF CONFIRMED TICKET EXISTS) */}
        {upcomingTicket && (
          <section className="rounded-2xl bg-white border border-stone-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-gray-950">
                {isMr ? 'आगामी प्रवास' : 'Upcoming Trip'}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#FFF6D6] text-gray-900 text-[11px] font-semibold">
                {upcomingTicket.ticketNo}
              </span>
            </div>

            <div className="text-[14px] font-semibold text-gray-950 truncate">
              {upcomingTicket.fromCity && upcomingTicket.toCity
                ? `${cityLabel(upcomingTicket.fromCity, lang)} → ${cityLabel(upcomingTicket.toCity, lang)}`
                : upcomingTicket.routeId === 'PUN_AHM'
                ? `${cityLabel('Pune', lang)} → ${cityLabel('Ahilyanagar', lang)}`
                : `${cityLabel('Ahilyanagar', lang)} → ${cityLabel('Pune', lang)}`}
              {upcomingTicket.departureTime ? ` • ${upcomingTicket.departureTime}` : ''}
              {upcomingSeats.length > 0 ? ` • ${upcomingSeats.join(', ')}` : ''}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Link
                href={`/ticket/${encodeURIComponent(upcomingTicket.ticketNo)}`}
                className="min-h-[44px] rounded-xl bg-[#F8B018] text-gray-950 font-semibold text-[13px] flex items-center justify-center gap-1.5 no-underline active:scale-95"
              >
                <QrCode size={15} strokeWidth={2} />
                <span>{isMr ? 'ई-तिकीट' : 'E-Ticket'}</span>
              </Link>
              <Link
                href={`/track?ticketNo=${encodeURIComponent(upcomingTicket.ticketNo)}`}
                className="min-h-[44px] rounded-xl bg-[#F9FAFB] border border-stone-200 text-gray-900 font-medium text-[13px] flex items-center justify-center gap-1.5 no-underline active:scale-95"
              >
                <MapPin size={15} className="text-[#D97706]" />
                <span>{isMr ? 'ट्रॅक करा' : 'Track Bus'}</span>
              </Link>
            </div>
          </section>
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
