'use client'

import React, { useState, useTransition, useMemo, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  MapPin,
  ArrowLeftRight,
  CalendarDays,
  Users,
  Search,
  ChevronDown,
  Check,
  Loader2,
} from 'lucide-react'
import { todayIST, getNextDate } from '@/lib/time/ist'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import { useBookingStore } from '@/lib/booking-store'

function formatMockupDate(dateStr: string): string {
  try {
    const parts = dateStr.split('-').map(Number)
    const y = parts[0] ?? 2026
    const m = parts[1] ?? 11
    const d = parts[2] ?? 30
    const dateObj = new Date(y, m - 1, d)
    const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
    const monthNames = [
      'JAN',
      'FEB',
      'MAR',
      'APR',
      'MAY',
      'JUN',
      'JUL',
      'AUG',
      'SEP',
      'OCT',
      'NOV',
      'DEC',
    ]
    const day = dayNames[dateObj.getDay()] ?? 'MON'
    const month = monthNames[dateObj.getMonth()] ?? 'NOV'
    return `${day}, ${d} ${month} ${y}`
  } catch {
    return dateStr
  }
}

export function UdayHeroSearchBar() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const { setJourney, setPassengerCount: setStorePaxCount } = useBookingStore()

  // Origin & Destination state
  const [fromCity, setFromCity] = useState<'AHILYANAGAR' | 'PUNE'>('AHILYANAGAR')
  const [toCity, setToCity] = useState<'AHILYANAGAR' | 'PUNE'>('PUNE')
  const [isRotated, setIsRotated] = useState(false)
  const [showFromDropdown, setShowFromDropdown] = useState(false)
  const [showToDropdown, setShowToDropdown] = useState(false)
  const [showPaxDropdown, setShowPaxDropdown] = useState(false)

  // Date state (defaults to tomorrow or today, matching mockup MON, 30 NOV 2026)
  const todayStr = useMemo(() => todayIST(), [])
  const tomorrowStr = useMemo(() => getNextDate(todayStr, 1), [todayStr])
  const [selectedDate, setSelectedDate] = useState<string>(tomorrowStr)
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false)

  // Passenger state
  const [passengerCount, setPassengerCount] = useState<number>(1)

  // Close dropdowns on outside click
  const fromRef = useRef<HTMLDivElement>(null)
  const toRef = useRef<HTMLDivElement>(null)
  const paxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (fromRef.current && !fromRef.current.contains(event.target as Node)) {
        setShowFromDropdown(false)
      }
      if (toRef.current && !toRef.current.contains(event.target as Node)) {
        setShowToDropdown(false)
      }
      if (paxRef.current && !paxRef.current.contains(event.target as Node)) {
        setShowPaxDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Swap From & To
  const handleSwap = () => {
    setIsRotated((prev) => !prev)
    setFromCity((prev) => (prev === 'AHILYANAGAR' ? 'PUNE' : 'AHILYANAGAR'))
    setToCity((prev) => (prev === 'PUNE' ? 'AHILYANAGAR' : 'PUNE'))
  }

  // Handle Search Submission
  const handleSearch = () => {
    const route = fromCity === 'AHILYANAGAR' ? 'AHM_PUN' : 'PUN_AHM'
    const fromTitle = fromCity === 'AHILYANAGAR' ? 'Ahilyanagar' : 'Pune'
    const toTitle = toCity === 'PUNE' ? 'Pune' : 'Ahilyanagar'

    setJourney({
      from: fromTitle,
      to: toTitle,
      date: selectedDate,
      routeId: route,
      fare: 200,
    })
    setStorePaxCount(passengerCount)

    const targetUrl = `/availability?route=${route}&date=${selectedDate}&pax=${passengerCount}`

    startTransition(() => {
      router.push(targetUrl)
    })
  }

  const formattedDate = formatMockupDate(selectedDate)

  return (
    <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
      {/* ------------------------------------------------------------- */}
      {/* FLOATING WHITE SEARCH BAR CONTAINER                           */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl sm:rounded-[2rem] shadow-[0_20px_60px_-15px_rgba(0,0,0,0.18)] p-3 sm:p-4 md:p-5 border border-slate-100 relative z-30 font-sans">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 sm:gap-3">
          {/* FIELD 1: FROM */}
          <div ref={fromRef} className="relative flex-1 min-w-0">
            <div
              onClick={() => {
                setShowFromDropdown((v) => !v)
                setShowToDropdown(false)
                setShowPaxDropdown(false)
              }}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MapPin className="text-[#F8B018] shrink-0" size={22} strokeWidth={2.5} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    FROM
                  </span>
                  <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight block truncate mt-0.5">
                    {fromCity}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0" strokeWidth={2.5} />
            </div>

            {/* From Dropdown */}
            {showFromDropdown && (
              <div className="absolute left-0 top-full mt-2 w-60 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-3 py-1">
                  Select Departure City
                </div>
                {(['AHILYANAGAR', 'PUNE'] as const).map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      setFromCity(city)
                      setToCity(city === 'AHILYANAGAR' ? 'PUNE' : 'AHILYANAGAR')
                      setShowFromDropdown(false)
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center justify-between cursor-pointer transition-colors ${
                      fromCity === city
                        ? 'bg-amber-50 text-amber-900 font-extrabold'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span>{city}</span>
                    {fromCity === city && <Check size={15} className="text-[#F8B018]" strokeWidth={3} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* SWAP BUTTON (YELLOW ROUNDED SQUARE) */}
          <div className="flex justify-center -my-1 lg:my-0">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap departure and destination"
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-90 text-[#0B0F19] flex items-center justify-center font-black shadow-sm shrink-0 cursor-pointer transition-transform duration-300 ${
                isRotated ? 'rotate-180' : 'rotate-0'
              }`}
            >
              <ArrowLeftRight size={18} strokeWidth={2.8} />
            </button>
          </div>

          {/* FIELD 2: TO */}
          <div ref={toRef} className="relative flex-1 min-w-0">
            <div
              onClick={() => {
                setShowToDropdown((v) => !v)
                setShowFromDropdown(false)
                setShowPaxDropdown(false)
              }}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MapPin className="text-[#F8B018] shrink-0" size={22} strokeWidth={2.5} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    TO
                  </span>
                  <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight block truncate mt-0.5">
                    {toCity}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0" strokeWidth={2.5} />
            </div>

            {/* To Dropdown */}
            {showToDropdown && (
              <div className="absolute left-0 top-full mt-2 w-60 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-3 py-1">
                  Select Destination City
                </div>
                {(['PUNE', 'AHILYANAGAR'] as const).map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      setToCity(city)
                      setFromCity(city === 'PUNE' ? 'AHILYANAGAR' : 'PUNE')
                      setShowToDropdown(false)
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center justify-between cursor-pointer transition-colors ${
                      toCity === city
                        ? 'bg-amber-50 text-amber-900 font-extrabold'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span>{city}</span>
                    {toCity === city && <Check size={15} className="text-[#F8B018]" strokeWidth={3} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* FIELD 3: TRAVEL DATE */}
          <div className="relative flex-1 min-w-0">
            <div
              onClick={() => setIsDatePickerOpen(true)}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CalendarDays className="text-[#F8B018] shrink-0" size={22} strokeWidth={2.4} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    TRAVEL DATE
                  </span>
                  <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight block truncate mt-0.5 uppercase">
                    {formattedDate}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0" strokeWidth={2.5} />
            </div>
          </div>

          {/* FIELD 4: PASSENGERS */}
          <div ref={paxRef} className="relative flex-1 min-w-0">
            <div
              onClick={() => {
                setShowPaxDropdown((v) => !v)
                setShowFromDropdown(false)
                setShowToDropdown(false)
              }}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Users className="text-[#F8B018] shrink-0" size={22} strokeWidth={2.4} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    PASSENGERS
                  </span>
                  <span className="text-sm sm:text-base font-black text-slate-900 tracking-tight block truncate mt-0.5 uppercase">
                    {passengerCount} {passengerCount === 1 ? 'PASSENGER' : 'PASSENGERS'}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0" strokeWidth={2.5} />
            </div>

            {/* Passenger Dropdown */}
            {showPaxDropdown && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-3 py-1">
                  Select Passengers
                </div>
                {[1, 2, 3, 4, 5, 6].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      setPassengerCount(num)
                      setShowPaxDropdown(false)
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-black flex items-center justify-between cursor-pointer transition-colors ${
                      passengerCount === num
                        ? 'bg-amber-50 text-amber-900 font-extrabold'
                        : 'hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <span>
                      {num} {num === 1 ? 'Passenger' : 'Passengers'}
                    </span>
                    {passengerCount === num && (
                      <Check size={15} className="text-[#F8B018]" strokeWidth={3} />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ACTION BUTTON: SEARCH BUSES */}
          <button
            type="button"
            onClick={handleSearch}
            disabled={isPending}
            className="w-full lg:w-auto px-7 sm:px-8 py-4 sm:py-4.5 rounded-2xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-[0.98] text-[#0B0F19] font-black text-sm sm:text-base tracking-wider uppercase flex items-center justify-center gap-2.5 shadow-md shadow-amber-500/20 shrink-0 cursor-pointer transition-all"
          >
            {isPending ? (
              <>
                <Loader2 size={19} className="animate-spin text-[#0B0F19]" />
                <span>SEARCHING...</span>
              </>
            ) : (
              <>
                <Search size={19} strokeWidth={3} className="text-[#0B0F19]" />
                <span className="whitespace-nowrap">SEARCH BUSES</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 5 PASTEL VALUE FEATURE CARDS                                  */}
      {/* ------------------------------------------------------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5 mt-4 sm:mt-5 font-sans">
        {/* CARD 1: 20+ Pickup Points */}
        <div className="bg-[#E8F8F0] border border-[#BDE8D6] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="shrink-0">
            <svg className="w-10 h-10" viewBox="0 0 40 40" fill="none">
              <path
                d="M6 12L15 8L25 12L34 8V28L25 32L15 28L6 32V12Z"
                fill="#A7F3D0"
                stroke="#059669"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path d="M15 8V28M25 12V32" stroke="#059669" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="20" cy="15" r="4.5" fill="#EF4444" stroke="#DC2626" strokeWidth="1.5" />
              <circle cx="20" cy="15" r="1.5" fill="#FFFFFF" />
              <path d="M20 19.5L20 22" stroke="#DC2626" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 text-left">
            <span className="text-xs sm:text-sm font-black text-slate-900 block leading-tight truncate">
              20+ Pickup Points
            </span>
            <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
              Across Ahilyanagar for your convenience
            </span>
          </div>
        </div>

        {/* CARD 2: Daily Bus Service */}
        <div className="bg-[#EAF5FC] border border-[#CCE4F7] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="shrink-0">
            <svg className="w-10 h-10" viewBox="0 0 40 40" fill="none">
              <rect x="7" y="9" width="26" height="23" rx="5" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
              <rect x="10" y="12" width="20" height="9" rx="2" fill="#0C4A6E" />
              <circle cx="12" cy="26" r="2.5" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1" />
              <circle cx="28" cy="26" r="2.5" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1" />
              <line x1="17" y1="26" x2="23" y2="26" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
              <rect x="9" y="32" width="4" height="2" rx="1" fill="#1E293B" />
              <rect x="27" y="32" width="4" height="2" rx="1" fill="#1E293B" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 text-left">
            <span className="text-xs sm:text-sm font-black text-slate-900 block leading-tight truncate">
              Daily Bus Service
            </span>
            <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
              Ahilyanagar ⇄ Pune with multiple departures
            </span>
          </div>
        </div>

        {/* CARD 3: 3+2 Pushback Seats */}
        <div className="bg-[#FDF6E9] border border-[#FBE0B3] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="shrink-0">
            <svg className="w-10 h-10" viewBox="0 0 40 40" fill="none">
              <rect
                x="10"
                y="8"
                width="8"
                height="19"
                rx="3"
                transform="rotate(-10 10 8)"
                fill="#DC2626"
                stroke="#B91C1C"
                strokeWidth="1.5"
              />
              <circle cx="16" cy="9" r="4" fill="#EF4444" stroke="#B91C1C" strokeWidth="1.5" />
              <rect x="11" y="23" width="18" height="6" rx="2.5" fill="#EAB308" stroke="#CA8A04" strokeWidth="1.5" />
              <path d="M15 29V34M25 29V34" stroke="#78716C" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <div className="min-w-0 flex-1 text-left">
            <span className="text-xs sm:text-sm font-black text-slate-900 block leading-tight truncate">
              3+2 Pushback Seats
            </span>
            <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
              Spacious, comfortable and travel-friendly
            </span>
          </div>
        </div>

        {/* CARD 4: Safe & Verified */}
        <div className="bg-[#F5EDFC] border border-[#E3CAF8] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="shrink-0">
            <svg className="w-10 h-10" viewBox="0 0 40 40" fill="none">
              <defs>
                <linearGradient id="shieldGrad" x1="5" y1="5" x2="35" y2="35" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#9333EA" />
                  <stop offset="1" stopColor="#3B82F6" />
                </linearGradient>
              </defs>
              <path
                d="M20 5L7 11V19C7 27.5 12.5 35 20 37C27.5 35 33 27.5 33 19V11L20 5Z"
                fill="url(#shieldGrad)"
              />
              <path
                d="M14 20L18 24L26 16"
                stroke="#FFFFFF"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div className="min-w-0 flex-1 text-left">
            <span className="text-xs sm:text-sm font-black text-slate-900 block leading-tight truncate">
              Safe & Verified
            </span>
            <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
              Trusted service with secured bookings
            </span>
          </div>
        </div>

        {/* CARD 5: Flat Fare */}
        <div className="bg-[#FDF8EB] border border-[#F9EABF] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 shadow-2xs hover:shadow-xs transition-shadow">
          <div className="shrink-0">
            <svg className="w-10 h-10" viewBox="0 0 40 40" fill="none">
              <circle cx="20" cy="20" r="16" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2" strokeDasharray="3 2" />
              <circle cx="20" cy="20" r="12" fill="#FBBF24" />
              <text
                x="20"
                y="25"
                textAnchor="middle"
                fill="#78350F"
                fontSize="15"
                fontWeight="900"
                fontFamily="sans-serif"
              >
                ₹
              </text>
            </svg>
          </div>
          <div className="min-w-0 flex-1 text-left">
            <span className="text-xs sm:text-sm font-black text-slate-900 block leading-tight truncate">
              Flat Fare
            </span>
            <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
              ₹200 per Seat (No hidden charges)
            </span>
          </div>
        </div>
      </div>

      {/* THEMED DATE PICKER MODAL */}
      <ThemedDatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={(newDate) => {
          setSelectedDate(newDate)
          setIsDatePickerOpen(false)
        }}
        minDate={todayStr}
        title="Select Date of Journey"
        routeContext={`${fromCity} → ${toCity}`}
      />
    </div>
  )
}

export default UdayHeroSearchBar
