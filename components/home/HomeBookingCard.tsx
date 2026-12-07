'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  MapPin,
  ArrowLeftRight,
  CalendarDays,
  Search,
  ChevronDown,
  Check,
  Clock,
  BusFront,
  ArrowRight,
  Loader2,
} from 'lucide-react'
import { todayIST, getNextDate } from '@/lib/time/ist'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import { useBookingStore } from '@/lib/booking-store'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'

export interface TripAvailabilityItem {
  tripId: string
  busName: string
  busType?: string
  busNumber?: string
  coachLabel?: string
  departureTime: string
  arrivalTime: string
  duration?: string
  seatsLeft: number
  totalCapacity: number
  booked: number
  status: string
  fare: number
  layoutType?: string
}

function format12Hour(timeStr?: string): string {
  if (!timeStr) return '06:00'
  if (timeStr.includes('AM') || timeStr.includes('PM')) {
    return timeStr.replace(/\s*[AP]M/, '')
  }
  const parts = timeStr.split(':')
  let hh = parseInt(parts[0] ?? '0', 10)
  const mm = parts[1] || '00'
  if (isNaN(hh)) return timeStr
  const hhPadded = hh < 10 ? `0${hh}` : `${hh}`
  return `${hhPadded}:${mm}`
}

function formatDateDisplay(dateStr: string): string {
  try {
    const parts = dateStr.split('-').map(Number)
    const y = parts[0] ?? 2026
    const m = parts[1] ?? 12
    const d = parts[2] ?? 1
    const dStr = d < 10 ? `0${d}` : `${d}`
    const mStr = m < 10 ? `0${m}` : `${m}`
    return `${dStr}/${mStr}/${y}`
  } catch {
    return dateStr
  }
}

// Default 2 daily buses per corridor
const DEFAULT_TRIPS_BY_ROUTE: Record<'AHM_PUN' | 'PUN_AHM', TripAvailabilityItem[]> = {
  AHM_PUN: [
    {
      tripId: 'AHM_PUN_0530',
      busName: 'Uday Bus',
      busType: '44-seater coach',
      busNumber: 'MH 16 DV 1003',
      coachLabel: '44-seater coach',
      departureTime: '05:30',
      arrivalTime: '08:45',
      duration: '3h 15m',
      seatsLeft: 44,
      totalCapacity: 44,
      booked: 0,
      status: 'available',
      fare: 200,
    },
    {
      tripId: 'AHM_PUN_0630',
      busName: 'Uday Bus',
      busType: '55-seater coach',
      busNumber: 'MH 16 DP 4951',
      coachLabel: '55-seater coach',
      departureTime: '06:30',
      arrivalTime: '09:45',
      duration: '3h 15m',
      seatsLeft: 55,
      totalCapacity: 55,
      booked: 0,
      status: 'available',
      fare: 200,
    },
  ],
  PUN_AHM: [
    {
      tripId: 'PUN_AHM_1630',
      busName: 'Uday Bus',
      busType: '44-seater coach',
      busNumber: 'MH 16 DV 1003',
      coachLabel: '44-seater coach',
      departureTime: '16:30',
      arrivalTime: '19:45',
      duration: '3h 15m',
      seatsLeft: 44,
      totalCapacity: 44,
      booked: 0,
      status: 'available',
      fare: 200,
    },
    {
      tripId: 'PUN_AHM_1830',
      busName: 'Uday Bus',
      busType: '55-seater coach',
      busNumber: 'MH 16 DP 4951',
      coachLabel: '55-seater coach',
      departureTime: '18:30',
      arrivalTime: '21:45',
      duration: '3h 15m',
      seatsLeft: 55,
      totalCapacity: 55,
      booked: 0,
      status: 'available',
      fare: 200,
    },
  ],
}

const DEFAULT_TRIPS: TripAvailabilityItem[] = DEFAULT_TRIPS_BY_ROUTE.AHM_PUN

export function HomeBookingCard() {
  const router = useRouter()
  const { lang, isMr } = useUserLanguage()
  const todayStr = useMemo(() => todayIST(), [])
  const tomorrowStr = useMemo(() => getNextDate(todayStr, 1), [todayStr])

  // Form states
  const [fromCity, setFromCity] = useState<'Ahilyanagar' | 'Pune'>('Ahilyanagar')
  const [toCity, setToCity] = useState<'Ahilyanagar' | 'Pune'>('Pune')
  const [selectedDate, setSelectedDate] = useState<string>(tomorrowStr)
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false)
  const [showFromDropdown, setShowFromDropdown] = useState(false)
  const [showToDropdown, setShowToDropdown] = useState(false)
  const [showBusListing, setShowBusListing] = useState(false)

  // API Trips state
  const [buses, setBuses] = useState<TripAvailabilityItem[]>(DEFAULT_TRIPS)
  const [loading, setLoading] = useState(false)
  const [selectingTripId, setSelectingTripId] = useState<string | null>(null)

  const route = fromCity === 'Ahilyanagar' ? 'AHM_PUN' : 'PUN_AHM'

  // Dropdown refs
  const fromRef = useRef<HTMLDivElement>(null)
  const toRef = useRef<HTMLDivElement>(null)
  const listingRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (fromRef.current && !fromRef.current.contains(event.target as Node)) {
        setShowFromDropdown(false)
      }
      if (toRef.current && !toRef.current.contains(event.target as Node)) {
        setShowToDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Swap From & To
  const handleSwap = () => {
    setFromCity((prev) => (prev === 'Ahilyanagar' ? 'Pune' : 'Ahilyanagar'))
    setToCity((prev) => (prev === 'Pune' ? 'Ahilyanagar' : 'Pune'))
  }

  // Fetch trips from /api/availability
  const fetchBuses = async (targetRoute: string, targetDate: string) => {
    setBuses(DEFAULT_TRIPS_BY_ROUTE[targetRoute as 'AHM_PUN' | 'PUN_AHM'] || DEFAULT_TRIPS)
    setLoading(true)
    try {
      const res = await fetch(`/api/availability?route=${targetRoute}&date=${targetDate}&t=${Date.now()}`)
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.trips) && data.trips.length > 0) {
          setBuses(
            data.trips.map((t: any) => ({
              tripId: t.tripId || t.id,
              busName: t.busName || 'Uday Express',
              busType: t.busType || (t.layoutType === '2+2' ? '44-seater coach' : '50-seater coach'),
              busNumber: t.busNumber || 'MH 16 DV 1003',
              coachLabel: t.coachLabel || '44-seater coach',
              departureTime: format12Hour(t.departureTime),
              arrivalTime: format12Hour(t.arrivalTime),
              duration: t.duration ? t.duration.replace(/^0(\d)h/, '$1h') : '3h 30m',
              seatsLeft:
                typeof t.availableSeats === 'number'
                  ? t.availableSeats
                  : typeof t.seatsLeft === 'number'
                  ? t.seatsLeft
                  : 32,
              totalCapacity: t.totalSeats || 44,
              booked: (t.bookedSeats || []).length,
              status: t.status || 'available',
              fare: t.fare || 200,
              layoutType: t.layoutType || '2+2',
            }))
          )
        }
      }
    } catch {
      // Fallback safely when offline or aborted without noisy browser console errors
    } finally {
      setLoading(false)
    }
  }

  // Fetch when route or date changes
  useEffect(() => {
    fetchBuses(route, selectedDate)
  }, [route, selectedDate])

  // Handle Find a bus button click - navigates directly to the availability page
  const handleSearchClick = () => {
    setLoading(true)
    useBookingStore.getState().setJourney({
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
    router.push(`/availability?route=${route}&date=${selectedDate}`)
  }

  // Handle Choose seats click
  const handleChooseSeats = (bus: TripAvailabilityItem) => {
    setSelectingTripId(bus.tripId)
    const formattedTitle = bus.busName || 'Uday Express'
    const busNumberDisplay = bus.busNumber || 'MH 16 DV 1003'

    useBookingStore.getState().setJourney({
      from: fromCity,
      to: toCity,
      routeId: route,
      tripId: bus.tripId,
      busId: bus.tripId,
      busName: formattedTitle,
      date: selectedDate,
      departure: bus.departureTime,
      arrival: bus.arrivalTime,
      fare: bus.fare || 200,
    })
    useBookingStore.getState().setPassengerCount(1)

    router.push(
      `/seats?busId=${bus.tripId}&tripId=${bus.tripId}&date=${selectedDate}&route=${route}&busName=${encodeURIComponent(
        formattedTitle
      )}&busNumber=${encodeURIComponent(busNumberDisplay)}&departure=${encodeURIComponent(
        bus.departureTime
      )}&arrival=${encodeURIComponent(
        bus.arrivalTime
      )}&fare=${bus.fare || 200}&count=1`
    )
  }

  const dateDisplay = lang === 'mr' ? dateLabel(selectedDate, 'mr') : formatDateDisplay(selectedDate)

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto relative z-30 font-sans">
      {/* ------------------------------------------------------------- */}
      {/* CLEAN SEARCH CARD (HEADER REMOVED, BUS DROPDOWN ON CLICK)     */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-[0_20px_50px_-15px_rgba(0,0,0,0.18)] border border-stone-200/90 p-3 sm:p-6 md:p-7">
        {/* SEARCH FORM */}
        <div>
          <div className="flex flex-col lg:flex-row items-stretch lg:items-end gap-2 sm:gap-3.5">
            {/* FROM & TO GROUP */}
            <div className="grid grid-cols-[1fr_auto_1fr] sm:flex sm:flex-row items-center sm:items-end gap-1.5 sm:gap-3 flex-1 lg:flex-[1.8] min-w-0">
              {/* FIELD 1: FROM */}
              <div ref={fromRef} className="flex-1 min-w-0 relative">
                <label className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-0.5 sm:mb-1.5">
                  {isMr ? 'कुठून निघायचे' : 'FROM'}
                </label>
                <div
                  onClick={() => {
                    setShowFromDropdown((v) => !v)
                    setShowToDropdown(false)
                  }}
                  className="w-full bg-white hover:bg-stone-50 border border-stone-200 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2 cursor-pointer transition-colors h-[42px] sm:h-[48px]"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                    <MapPin className="text-[#D97706] shrink-0" size={16} strokeWidth={2.4} />
                    <span className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                      {cityLabel(fromCity, lang)}
                    </span>
                  </div>
                  <ChevronDown size={14} className="text-stone-400 shrink-0" />
                </div>

                {/* From Dropdown */}
                {showFromDropdown && (
                  <div className="absolute left-0 top-full mt-2 w-52 sm:w-56 bg-white rounded-xl border border-stone-200 shadow-xl p-2 z-50">
                    {(['Ahilyanagar', 'Pune'] as const).map((city) => (
                      <button
                        key={city}
                        type="button"
                        onClick={() => {
                          setFromCity(city)
                          setToCity(city === 'Ahilyanagar' ? 'Pune' : 'Ahilyanagar')
                          setShowFromDropdown(false)
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                          fromCity === city
                            ? 'bg-amber-50 text-amber-900 font-extrabold'
                            : 'hover:bg-stone-100 text-stone-800'
                        }`}
                      >
                        <span>{cityLabel(city, lang)}</span>
                        {fromCity === city && <Check size={14} className="text-[#D97706]" strokeWidth={3} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* CIRCULAR SWAP BUTTON */}
              <div className="flex justify-center self-center sm:self-end pb-0 sm:pb-1 shrink-0 pt-3 sm:pt-0">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label={isMr ? 'ठिकाण बदला' : 'Swap departure and destination'}
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-stone-50 border border-stone-200 shadow-xs flex items-center justify-center text-[#D97706] hover:text-[#B45309] transition-transform active:scale-90 cursor-pointer shrink-0"
                >
                  <ArrowLeftRight size={14} strokeWidth={2.2} />
                </button>
              </div>

              {/* FIELD 2: TO */}
              <div ref={toRef} className="flex-1 min-w-0 relative">
                <label className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-0.5 sm:mb-1.5">
                  {isMr ? 'कुठे जायचे' : 'TO'}
                </label>
                <div
                  onClick={() => {
                    setShowToDropdown((v) => !v)
                    setShowFromDropdown(false)
                  }}
                  className="w-full bg-white hover:bg-stone-50 border border-stone-200 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2 cursor-pointer transition-colors h-[42px] sm:h-[48px]"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                    <MapPin className="text-[#D97706] shrink-0" size={16} strokeWidth={2.4} />
                    <span className="text-xs sm:text-sm font-bold text-stone-900 truncate">
                      {cityLabel(toCity, lang)}
                    </span>
                  </div>
                  <ChevronDown size={14} className="text-stone-400 shrink-0" />
                </div>

                {/* To Dropdown */}
                {showToDropdown && (
                  <div className="absolute left-0 top-full mt-2 w-52 sm:w-56 bg-white rounded-xl border border-stone-200 shadow-xl p-2 z-50">
                    {(['Ahilyanagar', 'Pune'] as const).map((city) => (
                      <button
                        key={city}
                        type="button"
                        onClick={() => {
                          setToCity(city)
                          setFromCity(city === 'Pune' ? 'Ahilyanagar' : 'Pune')
                          setShowToDropdown(false)
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-lg text-xs font-bold flex items-center justify-between cursor-pointer transition-colors ${
                          toCity === city
                            ? 'bg-amber-50 text-amber-900 font-extrabold'
                            : 'hover:bg-stone-100 text-stone-800'
                        }`}
                      >
                        <span>{cityLabel(city, lang)}</span>
                        {toCity === city && <Check size={14} className="text-[#D97706]" strokeWidth={3} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* DATE & FIND A BUS GROUP */}
            <div className="grid grid-cols-[1.15fr_1fr] sm:flex sm:flex-row items-end gap-2 sm:gap-3 flex-1 lg:flex-[1.4] min-w-0">
              {/* FIELD 3: TRAVEL DATE */}
              <div className="flex-1 min-w-0 relative">
                <label className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-0.5 sm:mb-1.5">
                  {isMr ? 'प्रवासाची तारीख' : 'TRAVEL DATE'}
                </label>
                <div
                  onClick={() => setIsDatePickerOpen(true)}
                  className="w-full bg-white hover:bg-stone-50 border border-stone-200 rounded-xl px-2.5 sm:px-3.5 py-1.5 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2 cursor-pointer transition-colors h-[42px] sm:h-[48px]"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                    <CalendarDays className="text-stone-400 shrink-0" size={16} strokeWidth={2} />
                    <span className="text-xs sm:text-sm font-medium text-stone-700 truncate">
                      {dateDisplay}
                    </span>
                  </div>
                  <CalendarDays size={14} className="text-stone-400 shrink-0" />
                </div>
              </div>

              {/* FIND A BUS BUTTON */}
              <div className="w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={handleSearchClick}
                  disabled={loading}
                  className="w-full sm:w-auto h-[42px] sm:h-[48px] px-3.5 sm:px-7 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-[0.98] text-stone-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 sm:gap-2 shadow-xs cursor-pointer transition-all whitespace-nowrap"
                >
                  {loading ? (
                    <Loader2 size={15} className="animate-spin text-stone-950" />
                  ) : (
                    <Search size={15} strokeWidth={2.6} className="text-stone-950" />
                  )}
                  <span>{isMr ? 'बस शोधा' : 'Find a bus'}</span>
                  <ArrowRight size={15} strokeWidth={2.6} className="text-stone-950" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* LIVE RESULTS DROPDOWN (SMOOTH ACCORDION TRANSITION) */}
        <div
          ref={listingRef}
          className={`grid transition-all duration-500 ease-in-out ${
            showBusListing
              ? 'grid-rows-[1fr] opacity-100 mt-6 pt-6 border-t border-stone-100'
              : 'grid-rows-[0fr] opacity-0 mt-0 pt-0 border-t-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <div className="space-y-3.5 pb-1">
              {buses.map((bus) => {
                const isSelecting = selectingTripId === bus.tripId

                return (
                  <div
                    key={bus.tripId}
                    className="rounded-2xl border border-stone-200/90 hover:border-[#F8B018]/60 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all shadow-xs hover:shadow-md"
                  >
                    {/* Left side: Bus Icon + Route + Timing Specs */}
                    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-amber-50 text-[#D97706] border border-amber-100/80 flex items-center justify-center shrink-0">
                        <BusFront size={22} strokeWidth={2.2} />
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-base sm:text-lg font-extrabold text-stone-900 tracking-tight truncate">
                          {cityLabel(fromCity, lang)} → {cityLabel(toCity, lang)}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 font-medium mt-1">
                          <span className="flex items-center gap-1 text-stone-700 font-semibold">
                            <Clock size={13} className="text-stone-400 stroke-[2.2]" />
                            {isMr ? `सुटण्याची वेळ ${bus.departureTime}` : `Departs ${bus.departureTime}`}
                          </span>
                          <span>•</span>
                          <span>{isMr ? `पोहोचण्याची वेळ ${bus.arrivalTime}` : `Arrives ${bus.arrivalTime}`}</span>
                          {bus.seatsLeft !== undefined && (
                            <>
                              <span>•</span>
                              <span className="font-bold text-amber-700">
                                {isMr ? `${bus.seatsLeft} सीट शिल्लक` : `${bus.seatsLeft} seats left`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right side: From Price + Choose seats Button */}
                    <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-3 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                      <div className="text-left sm:text-right">
                        <span className="text-[9px] uppercase font-bold tracking-wider text-stone-400 block leading-tight">
                          {isMr ? 'तिकीट दर' : 'FROM'}
                        </span>
                        <span className="text-xl sm:text-2xl font-black text-stone-900 tracking-tight leading-none">
                          ₹{bus.fare || 200}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleChooseSeats(bus)}
                        disabled={isSelecting}
                        className="px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-95 text-stone-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-xs cursor-pointer transition-all"
                      >
                        {isSelecting ? (
                          <>
                            <Loader2 size={15} className="animate-spin text-stone-950" />
                            <span>{isMr ? 'उघडत आहे...' : 'Opening...'}</span>
                          </>
                        ) : (
                          <>
                            <span>{isMr ? 'सीट निवडा' : 'Choose seats'}</span>
                            <ArrowRight size={15} strokeWidth={2.8} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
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

export default HomeBookingCard
