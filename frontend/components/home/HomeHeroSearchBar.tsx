'use client'

import React, { useState, useTransition, useMemo, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  MapPin,
  ArrowLeftRight,
  Calendar,
  Users,
  Search,
  ChevronDown,
  Check,
  Loader2,
  ShieldCheck,
  Bus,
} from 'lucide-react'
import { todayIST } from '@/lib/time/ist'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import { useBookingStore } from '@/lib/booking-store'

function formatMockupDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number)
    if (!y || !m || !d) return dateStr
    const dateObj = new Date(y, m - 1, d)
    const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
    const dayName = days[dateObj.getDay()] || 'MON'
    const monthName = months[dateObj.getMonth()] || 'NOV'
    return `${dayName}, ${d < 10 ? `0${d}` : d} ${monthName} ${y}`
  } catch {
    return dateStr
  }
}

export function HomeHeroSearchBar() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  // Origin & Destination state
  const [fromCity, setFromCity] = useState<'AHILYANAGAR' | 'PUNE'>('AHILYANAGAR')
  const [toCity, setToCity] = useState<'AHILYANAGAR' | 'PUNE'>('PUNE')
  const [showFromDropdown, setShowFromDropdown] = useState(false)
  const [showToDropdown, setShowToDropdown] = useState(false)

  // Date state
  const todayStr = useMemo(() => todayIST(), [])
  const [selectedDate, setSelectedDate] = useState<string>(todayStr)
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false)

  // Passengers state
  const [passengerCount, setPassengerCount] = useState<number>(1)
  const [showPaxDropdown, setShowPaxDropdown] = useState(false)

  // Click outside listener for dropdowns
  const fromRef = useRef<HTMLDivElement>(null)
  const toRef = useRef<HTMLDivElement>(null)
  const paxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (fromRef.current && !fromRef.current.contains(e.target as Node)) {
        setShowFromDropdown(false)
      }
      if (toRef.current && !toRef.current.contains(e.target as Node)) {
        setShowToDropdown(false)
      }
      if (paxRef.current && !paxRef.current.contains(e.target as Node)) {
        setShowPaxDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Swap From & To
  const handleSwap = () => {
    setFromCity((prev) => (prev === 'AHILYANAGAR' ? 'PUNE' : 'AHILYANAGAR'))
    setToCity((prev) => (prev === 'PUNE' ? 'AHILYANAGAR' : 'PUNE'))
  }

  // Handle Search Submission
  const handleSearch = () => {
    const route = fromCity === 'AHILYANAGAR' ? 'AHM_PUN' : 'PUN_AHM'
    const targetUrl = `/availability?route=${route}&date=${selectedDate}`

    // Update global store immediately
    try {
      const { setJourney, setPassengerCount: setStorePax } = useBookingStore.getState()
      setJourney({
        from: fromCity === 'AHILYANAGAR' ? 'Ahilyanagar' : 'Pune',
        to: toCity === 'PUNE' ? 'Pune' : 'Ahilyanagar',
        routeId: route,
        date: selectedDate,
      })
      setStorePax(passengerCount)
    } catch {}

    startTransition(() => {
      router.push(targetUrl)
    })
  }

  const formattedDate = formatMockupDate(selectedDate)

  return (
    <div className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
      {/* ============================================================= */}
      {/* MAIN WHITE FLOATING SEARCH CARD MATCHING USER MOCKUP          */}
      {/* ============================================================= */}
      <div className="bg-white rounded-3xl sm:rounded-[32px] border border-slate-200/90 shadow-[0_24px_64px_rgba(15,23,42,0.18)] p-3 sm:p-4.5 transition-all">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 items-center gap-2.5 sm:gap-3">
          
          {/* 1. FROM (AHILYANAGAR) + SWAP BUTTON */}
          <div className="lg:col-span-5 flex items-center gap-2">
            {/* FROM FIELD */}
            <div
              ref={fromRef}
              onClick={() => setShowFromDropdown((v) => !v)}
              className="flex-1 bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200/80 rounded-2xl p-3 sm:p-3.5 relative flex items-center justify-between cursor-pointer transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MapPin size={22} className="text-[#F8B018] fill-[#F8B018]/20 shrink-0 stroke-[2.2]" />
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block leading-tight">
                    FROM
                  </span>
                  <span className="font-black text-sm sm:text-base text-slate-900 tracking-tight block truncate mt-0.5">
                    {fromCity}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0 group-hover:text-slate-600 transition-colors" />

              {/* FROM Dropdown */}
              {showFromDropdown && (
                <div
                  className="absolute left-0 top-full mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-3 py-1.5">
                    Select Departure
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
                        fromCity === city ? 'bg-amber-50 text-amber-950 font-black' : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span>{city}</span>
                      {fromCity === city && <Check size={14} className="text-amber-600 stroke-[3]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* SWAP BUTTON (YELLOW SQUARE MATCHING MOCKUP) */}
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap From and To destinations"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#F8B018] hover:bg-[#FFAE00] active:scale-90 text-[#0B0F19] font-black flex items-center justify-center shrink-0 shadow-sm transition-all cursor-pointer"
              title="Click to swap cities"
            >
              <ArrowLeftRight size={17} className="stroke-[2.5]" />
            </button>

            {/* TO FIELD */}
            <div
              ref={toRef}
              onClick={() => setShowToDropdown((v) => !v)}
              className="flex-1 bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200/80 rounded-2xl p-3 sm:p-3.5 relative flex items-center justify-between cursor-pointer transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MapPin size={22} className="text-[#F8B018] fill-[#F8B018]/20 shrink-0 stroke-[2.2]" />
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block leading-tight">
                    TO
                  </span>
                  <span className="font-black text-sm sm:text-base text-slate-900 tracking-tight block truncate mt-0.5">
                    {toCity}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0 group-hover:text-slate-600 transition-colors" />

              {/* TO Dropdown */}
              {showToDropdown && (
                <div
                  className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl p-2 z-50 animate-in fade-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 px-3 py-1.5">
                    Select Destination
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
                        toCity === city ? 'bg-amber-50 text-amber-950 font-black' : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span>{city}</span>
                      {toCity === city && <Check size={14} className="text-amber-600 stroke-[3]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 2. TRAVEL DATE */}
          <div className="lg:col-span-3">
            <div
              onClick={() => setIsDatePickerOpen(true)}
              className="bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200/80 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between cursor-pointer transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Calendar size={22} className="text-[#F8B018] shrink-0 stroke-[2.2]" />
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block leading-tight">
                    TRAVEL DATE
                  </span>
                  <span className="font-black text-xs sm:text-sm text-slate-900 tracking-tight block truncate mt-0.5">
                    {formattedDate}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0 group-hover:text-slate-600 transition-colors" />
            </div>
          </div>

          {/* 3. PASSENGERS */}
          <div className="lg:col-span-2">
            <div
              ref={paxRef}
              onClick={() => setShowPaxDropdown((v) => !v)}
              className="bg-slate-50/70 hover:bg-slate-100/70 border border-slate-200/80 rounded-2xl p-3 sm:p-3.5 relative flex items-center justify-between cursor-pointer transition-colors group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Users size={22} className="text-[#F8B018] shrink-0 stroke-[2.2]" />
                <div className="min-w-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block leading-tight">
                    PASSENGERS
                  </span>
                  <span className="font-black text-xs sm:text-sm text-slate-900 tracking-tight block truncate mt-0.5">
                    {passengerCount} {passengerCount === 1 ? 'PASSENGER' : 'PASSENGERS'}
                  </span>
                </div>
              </div>
              <ChevronDown size={16} className="text-slate-400 shrink-0 group-hover:text-slate-600 transition-colors" />

              {/* Passenger Selector Dropdown */}
              {showPaxDropdown && (
                <div
                  className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 z-50 animate-in fade-in zoom-in-95 duration-150"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
                    Select Travellers (Max 6)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setPassengerCount(num)
                          setShowPaxDropdown(false)
                        }}
                        className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          passengerCount === num
                            ? 'bg-[#F8B018] text-black shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 4. SEARCH BUSES BUTTON */}
          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={handleSearch}
              disabled={isPending}
              className="w-full h-full min-h-[50px] sm:min-h-[52px] rounded-2xl bg-[#F8B018] hover:bg-[#FFAE00] active:scale-[0.98] text-[#0B0F19] font-black text-xs sm:text-sm uppercase tracking-wider shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {isPending ? (
                <>
                  <Loader2 size={18} className="animate-spin text-[#0B0F19]" />
                  <span>SEARCHING...</span>
                </>
              ) : (
                <>
                  <Search size={18} className="stroke-[3]" />
                  <span>SEARCH BUSES</span>
                </>
              )}
            </button>
          </div>

        </div>
      </div>

      {/* ============================================================= */}
      {/* 5 FEATURE BADGES DIRECTLY BELOW SEARCH BAR MATCHING MOCKUP    */}
      {/* ============================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-3.5 mt-5 sm:mt-6">
        
        {/* Card 1: 20+ Pickup Points (Mint Green) */}
        <div className="bg-[#E8F8F0] border border-[#C6EEDB] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 shadow-xs hover:shadow-sm transition-all">
          <div className="w-10 h-10 rounded-xl bg-[#D2F3E3] flex items-center justify-center shrink-0">
            {/* Folded Map Pin Icon */}
            <div className="relative">
              <span className="text-xl select-none" role="img" aria-label="Map Pin">
                🗺️
              </span>
            </div>
          </div>
          <div className="min-w-0">
            <h4 className="font-extrabold text-[13px] sm:text-sm text-slate-900 leading-tight">
              20+ Pickup Points
            </h4>
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2">
              Across Ahilyanagar for your convenience
            </p>
          </div>
        </div>

        {/* Card 2: Daily Bus Service (Sky Blue) */}
        <div className="bg-[#EAF5FC] border border-[#CDE5F7] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 shadow-xs hover:shadow-sm transition-all">
          <div className="w-10 h-10 rounded-xl bg-[#D6ECF9] flex items-center justify-center text-[#0284C7] shrink-0">
            <Bus size={22} className="stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h4 className="font-extrabold text-[13px] sm:text-sm text-slate-900 leading-tight">
              Daily Bus Service
            </h4>
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2">
              Ahilyanagar ⇄ Pune with multiple departures
            </p>
          </div>
        </div>

        {/* Card 3: 3+2 Pushback Seats (Cream / Amber) */}
        <div className="bg-[#FEF6E8] border border-[#FCE6BE] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 shadow-xs hover:shadow-sm transition-all">
          <div className="w-10 h-10 rounded-xl bg-[#FDECCB] flex items-center justify-center shrink-0">
            <span className="text-xl select-none" role="img" aria-label="Recliner Seat">
              💺
            </span>
          </div>
          <div className="min-w-0">
            <h4 className="font-extrabold text-[13px] sm:text-sm text-slate-900 leading-tight">
              3+2 Pushback Seats
            </h4>
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2">
              Spacious, comfortable and travel-friendly
            </p>
          </div>
        </div>

        {/* Card 4: Safe & Verified (Lavender / Purple) */}
        <div className="bg-[#F3EDFC] border border-[#DFCEF7] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 shadow-xs hover:shadow-sm transition-all">
          <div className="w-10 h-10 rounded-xl bg-[#E6D8FA] flex items-center justify-center text-[#7C3AED] shrink-0">
            <ShieldCheck size={22} className="stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <h4 className="font-extrabold text-[13px] sm:text-sm text-slate-900 leading-tight">
              Safe &amp; Verified
            </h4>
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2">
              Trusted service with secured bookings
            </p>
          </div>
        </div>

        {/* Card 5: Flat Fare (Soft Peach / Gold) */}
        <div className="bg-[#FFF2E8] border border-[#FCDDC6] rounded-2xl p-3.5 sm:p-4 flex items-center gap-3.5 shadow-xs hover:shadow-sm transition-all">
          <div className="w-10 h-10 rounded-xl bg-[#FDE2CD] flex items-center justify-center text-[#EA580C] shrink-0">
            <div className="w-7 h-7 rounded-full border-2 border-[#EA580C] flex items-center justify-center font-mono font-black text-xs text-[#EA580C]">
              ₹
            </div>
          </div>
          <div className="min-w-0">
            <h4 className="font-extrabold text-[13px] sm:text-sm text-slate-900 leading-tight">
              Flat Fare
            </h4>
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2">
              ₹200 per Seat (No hidden charges)
            </p>
          </div>
        </div>

      </div>

      {/* Date Picker Modal */}
      <ThemedDatePickerModal
        isOpen={isDatePickerOpen}
        onClose={() => setIsDatePickerOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={(newDate) => {
          setSelectedDate(newDate)
          setIsDatePickerOpen(false)
        }}
      />
    </div>
  )
}

export default HomeHeroSearchBar
