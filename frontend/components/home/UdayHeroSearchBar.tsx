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
  ChevronUp,
  Check,
  Loader2,
} from 'lucide-react'
import { todayIST, getNextDate } from '@/lib/time/ist'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import { useBookingStore } from '@/lib/booking-store'

export interface UdayHeroSearchBarProps {
  onSearch?: (params: {
    route: 'AHM_PUN' | 'PUN_AHM'
    fromCity: 'AHILYANAGAR' | 'PUNE'
    toCity: 'AHILYANAGAR' | 'PUNE'
    date: string
    passengerCount: number
    isToggleAction?: boolean
  }) => void
  initialFrom?: 'AHILYANAGAR' | 'PUNE'
  initialTo?: 'AHILYANAGAR' | 'PUNE'
  initialDate?: string
  initialPax?: number
  isOpen?: boolean
}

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

export function UdayHeroSearchBar({
  onSearch,
  initialFrom = 'AHILYANAGAR',
  initialTo = 'PUNE',
  initialDate,
  initialPax = 1,
  isOpen = false,
}: UdayHeroSearchBarProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const { setJourney, setPassengerCount: setStorePaxCount } = useBookingStore()

  // Origin & Destination state
  const [fromCity, setFromCity] = useState<'AHILYANAGAR' | 'PUNE'>(initialFrom)
  const [toCity, setToCity] = useState<'AHILYANAGAR' | 'PUNE'>(initialTo)
  const [isRotated, setIsRotated] = useState(false)
  const [showFromDropdown, setShowFromDropdown] = useState(false)
  const [showToDropdown, setShowToDropdown] = useState(false)
  const [showPaxDropdown, setShowPaxDropdown] = useState(false)

  // Date state (defaults to tomorrow or today)
  const todayStr = useMemo(() => todayIST(), [])
  const tomorrowStr = useMemo(() => getNextDate(todayStr, 1), [todayStr])
  const [selectedDate, setSelectedDate] = useState<string>(initialDate || tomorrowStr)
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false)

  // Passenger state
  const [passengerCount, setPassengerCount] = useState<number>(initialPax)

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
    const nextFrom = fromCity === 'AHILYANAGAR' ? 'PUNE' : 'AHILYANAGAR'
    const nextTo = toCity === 'PUNE' ? 'AHILYANAGAR' : 'PUNE'
    setFromCity(nextFrom)
    setToCity(nextTo)

    if (onSearch) {
      const route = nextFrom === 'AHILYANAGAR' ? 'AHM_PUN' : 'PUN_AHM'
      onSearch({
        route,
        fromCity: nextFrom,
        toCity: nextTo,
        date: selectedDate,
        passengerCount,
      })
    }
  }

  // Handle Search Submission (toggles dropdown if already open for same search)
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

    if (onSearch) {
      onSearch({
        route,
        fromCity,
        toCity,
        date: selectedDate,
        passengerCount,
        isToggleAction: true,
      })
    } else {
      const targetUrl = `/availability?route=${route}&date=${selectedDate}&pax=${passengerCount}`
      startTransition(() => {
        router.push(targetUrl)
      })
    }
  }

  const formattedDate = formatMockupDate(selectedDate)

  return (
    <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8">
      {/* ------------------------------------------------------------- */}
      {/* SINGLE UNIFIED HORIZONTAL SEARCH BAR (PILL ON LAPTOP/DESKTOP) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-3xl lg:rounded-full shadow-[0_20px_50px_-12px_rgba(0,0,0,0.25)] p-2 sm:p-2.5 lg:p-2 border border-slate-100 relative z-30 font-sans">
        {/* On lg (1024px+) & xl (1280px+): 1 clean unified horizontal row.
            On sm/mobile (< 1024px): Responsive flow with zero text truncation.
        */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 lg:gap-2">
          {/* GROUP 1: FROM + SWAP + TO */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-1 w-full lg:w-auto">
            {/* FIELD 1: FROM */}
            <div ref={fromRef} className="relative flex-1 min-w-0">
              <div
                onClick={() => {
                  setShowFromDropdown((v) => !v)
                  setShowToDropdown(false)
                  setShowPaxDropdown(false)
                }}
                className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl lg:rounded-full px-3 sm:px-3.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors h-[48px] sm:h-[52px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="text-[#F8B018] shrink-0" size={18} strokeWidth={2.5} />
                  <div className="text-left min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                      FROM
                    </span>
                    <span className="text-xs sm:text-[13px] font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                      {fromCity}
                    </span>
                  </div>
                </div>
                <ChevronDown size={14} className="text-slate-400 shrink-0 ml-1" strokeWidth={2.5} />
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
                        if (onSearch) {
                          const route = city === 'AHILYANAGAR' ? 'AHM_PUN' : 'PUN_AHM'
                          onSearch({
                            route,
                            fromCity: city,
                            toCity: city === 'AHILYANAGAR' ? 'PUNE' : 'AHILYANAGAR',
                            date: selectedDate,
                            passengerCount,
                          })
                        }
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

            {/* SWAP BUTTON (CIRCULAR GOLD ACCENT) */}
            <div className="flex justify-center shrink-0">
              <button
                type="button"
                onClick={handleSwap}
                aria-label="Swap departure and destination"
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#F8B018] hover:bg-[#E5A010] active:scale-90 text-[#0B0F19] flex items-center justify-center font-black shadow-xs shrink-0 cursor-pointer transition-transform duration-300 ${
                  isRotated ? 'rotate-180' : 'rotate-0'
                }`}
              >
                <ArrowLeftRight size={16} strokeWidth={2.8} />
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
                className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl lg:rounded-full px-3 sm:px-3.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors h-[48px] sm:h-[52px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="text-[#F8B018] shrink-0" size={18} strokeWidth={2.5} />
                  <div className="text-left min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                      TO
                    </span>
                    <span className="text-xs sm:text-[13px] font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                      {toCity}
                    </span>
                  </div>
                </div>
                <ChevronDown size={14} className="text-slate-400 shrink-0 ml-1" strokeWidth={2.5} />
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
                        if (onSearch) {
                          const route = city === 'PUNE' ? 'AHM_PUN' : 'PUN_AHM'
                          onSearch({
                            route,
                            fromCity: city === 'PUNE' ? 'AHILYANAGAR' : 'PUNE',
                            toCity: city,
                            date: selectedDate,
                            passengerCount,
                          })
                        }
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
          </div>

          {/* DIVIDER 1 */}
          <span className="hidden lg:block h-7 w-[1.5px] bg-slate-200/90 shrink-0 mx-0.5" />

          {/* GROUP 2: TRAVEL DATE + PASSENGERS + SEARCH BUTTON */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 flex-1 lg:flex-initial w-full lg:w-auto">
            {/* FIELD 3: TRAVEL DATE */}
            <div className="relative flex-1 sm:min-w-[145px] lg:w-44 xl:w-48">
              <div
                onClick={() => setIsDatePickerOpen(true)}
                className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl lg:rounded-full px-3 sm:px-3.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors h-[48px] sm:h-[52px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarDays className="text-[#F8B018] shrink-0" size={18} strokeWidth={2.4} />
                  <div className="text-left min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                      TRAVEL DATE
                    </span>
                    <span className="text-xs sm:text-[13px] font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                      {formattedDate}
                    </span>
                  </div>
                </div>
                <ChevronDown size={14} className="text-slate-400 shrink-0 ml-1" strokeWidth={2.5} />
              </div>
            </div>

            {/* DIVIDER 2 */}
            <span className="hidden lg:block h-7 w-[1.5px] bg-slate-200/90 shrink-0 mx-0.5" />

            {/* FIELD 4: PASSENGERS */}
            <div ref={paxRef} className="relative flex-1 sm:min-w-[135px] lg:w-40 xl:w-44">
              <div
                onClick={() => {
                  setShowPaxDropdown((v) => !v)
                  setShowFromDropdown(false)
                  setShowToDropdown(false)
                }}
                className="w-full bg-[#F8F9FA] hover:bg-[#F1F3F5] border border-slate-200/90 rounded-2xl lg:rounded-full px-3 sm:px-3.5 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors h-[48px] sm:h-[52px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="text-[#F8B018] shrink-0" size={18} strokeWidth={2.4} />
                  <div className="text-left min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block leading-tight">
                      PASSENGERS
                    </span>
                    <span className="text-xs sm:text-[13px] font-black text-slate-900 tracking-tight block whitespace-nowrap mt-0.5">
                      {passengerCount} {passengerCount === 1 ? 'Passenger' : 'Passengers'}
                    </span>
                  </div>
                </div>
                <ChevronDown size={14} className="text-slate-400 shrink-0 ml-1" strokeWidth={2.5} />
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
                        if (onSearch) {
                          const route = fromCity === 'AHILYANAGAR' ? 'AHM_PUN' : 'PUN_AHM'
                          onSearch({
                            route,
                            fromCity,
                            toCity,
                            date: selectedDate,
                            passengerCount: num,
                          })
                        }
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

            {/* ACTION BUTTON: SEARCH BUSES (TOGGLES DROPDOWN) */}
            <button
              type="button"
              onClick={handleSearch}
              disabled={isPending}
              className="w-full sm:w-auto px-5 sm:px-6 lg:px-7 h-[48px] sm:h-[52px] rounded-2xl lg:rounded-full bg-[#F8B018] hover:bg-[#E5A010] active:scale-[0.98] text-[#0B0F19] font-black text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 shrink-0 cursor-pointer transition-all"
            >
              {isPending ? (
                <>
                  <Loader2 size={16} className="animate-spin text-[#0B0F19]" />
                  <span>SEARCHING...</span>
                </>
              ) : isOpen ? (
                <>
                  <Search size={16} strokeWidth={2.8} className="text-[#0B0F19]" />
                  <span className="whitespace-nowrap">SEARCH BUSES</span>
                  <ChevronUp size={15} strokeWidth={3} className="text-[#0B0F19] ml-0.5" />
                </>
              ) : (
                <>
                  <Search size={16} strokeWidth={2.8} className="text-[#0B0F19]" />
                  <span className="whitespace-nowrap">SEARCH BUSES</span>
                  <ChevronDown size={15} strokeWidth={3} className="text-[#0B0F19] ml-0.5" />
                </>
              )}
            </button>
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
          if (onSearch) {
            const route = fromCity === 'AHILYANAGAR' ? 'AHM_PUN' : 'PUN_AHM'
            onSearch({
              route,
              fromCity,
              toCity,
              date: newDate,
              passengerCount,
            })
          }
        }}
        minDate={todayStr}
        title="Select Date of Journey"
        routeContext={`${fromCity} → ${toCity}`}
      />
    </div>
  )
}

export default UdayHeroSearchBar
