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
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]
    const day = dayNames[dateObj.getDay()] ?? 'Mon'
    const month = monthNames[dateObj.getMonth()] ?? 'Nov'
    return `${day}, ${d} ${month}`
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

  // Date state (defaults to tomorrow or today)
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
    <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8">
      {/* ------------------------------------------------------------- */}
      {/* FLOATING WHITE SEARCH BAR CONTAINER                           */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl sm:rounded-[2rem] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.22)] p-2.5 sm:p-3.5 md:p-4 border border-slate-100 relative z-30 font-sans">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 sm:gap-2.5">
          {/* FIELD 1: FROM */}
          <div ref={fromRef} className="relative flex-1 min-w-[125px] sm:min-w-[145px]">
            <div
              onClick={() => {
                setShowFromDropdown((v) => !v)
                setShowToDropdown(false)
                setShowPaxDropdown(false)
              }}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors h-[54px] sm:h-[58px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="text-[#F8B018] shrink-0" size={20} strokeWidth={2.5} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    FROM
                  </span>
                  <span className="text-xs sm:text-[13px] md:text-sm font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                    {fromCity}
                  </span>
                </div>
              </div>
              <ChevronDown size={15} className="text-slate-400 shrink-0" strokeWidth={2.5} />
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
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-90 text-[#0B0F19] flex items-center justify-center font-black shadow-xs shrink-0 cursor-pointer transition-transform duration-300 ${
                isRotated ? 'rotate-180' : 'rotate-0'
              }`}
            >
              <ArrowLeftRight size={17} strokeWidth={2.8} />
            </button>
          </div>

          {/* FIELD 2: TO */}
          <div ref={toRef} className="relative flex-1 min-w-[125px] sm:min-w-[145px]">
            <div
              onClick={() => {
                setShowToDropdown((v) => !v)
                setShowFromDropdown(false)
                setShowPaxDropdown(false)
              }}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors h-[54px] sm:h-[58px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MapPin className="text-[#F8B018] shrink-0" size={20} strokeWidth={2.5} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    TO
                  </span>
                  <span className="text-xs sm:text-[13px] md:text-sm font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                    {toCity}
                  </span>
                </div>
              </div>
              <ChevronDown size={15} className="text-slate-400 shrink-0" strokeWidth={2.5} />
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
          <div className="relative flex-1 min-w-[125px] sm:min-w-[145px]">
            <div
              onClick={() => setIsDatePickerOpen(true)}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors h-[54px] sm:h-[58px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarDays className="text-[#F8B018] shrink-0" size={20} strokeWidth={2.4} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    TRAVEL DATE
                  </span>
                  <span className="text-xs sm:text-[13px] md:text-sm font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                    {formattedDate}
                  </span>
                </div>
              </div>
              <ChevronDown size={15} className="text-slate-400 shrink-0" strokeWidth={2.5} />
            </div>
          </div>

          {/* FIELD 4: PASSENGERS */}
          <div ref={paxRef} className="relative flex-1 min-w-[125px] sm:min-w-[145px]">
            <div
              onClick={() => {
                setShowPaxDropdown((v) => !v)
                setShowFromDropdown(false)
                setShowToDropdown(false)
              }}
              className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors h-[54px] sm:h-[58px]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Users className="text-[#F8B018] shrink-0" size={20} strokeWidth={2.4} />
                <div className="text-left min-w-0">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                    PASSENGERS
                  </span>
                  <span className="text-xs sm:text-[13px] md:text-sm font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                    {passengerCount} {passengerCount === 1 ? 'Passenger' : 'Passengers'}
                  </span>
                </div>
              </div>
              <ChevronDown size={15} className="text-slate-400 shrink-0" strokeWidth={2.5} />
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
            className="w-full lg:w-auto px-6 sm:px-7 h-[54px] sm:h-[58px] rounded-2xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-[0.98] text-[#0B0F19] font-black text-xs sm:text-sm tracking-wider uppercase flex items-center justify-center gap-2 shadow-md shadow-amber-500/20 shrink-0 cursor-pointer transition-all"
          >
            {isPending ? (
              <>
                <Loader2 size={18} className="animate-spin text-[#0B0F19]" />
                <span>SEARCHING...</span>
              </>
            ) : (
              <>
                <Search size={18} strokeWidth={3} className="text-[#0B0F19]" />
                <span className="whitespace-nowrap">SEARCH BUSES</span>
              </>
            )}
          </button>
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
