'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  BusFront,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Sparkles,
  AlertCircle,
  Loader2,
  CalendarDays,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react'
import { useBookingStore } from '@/lib/booking-store'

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
}

interface HomeAvailableBusesProps {
  route: 'AHM_PUN' | 'PUN_AHM'
  date: string
  passengerCount: number
  fromCity: 'AHILYANAGAR' | 'PUNE'
  toCity: 'AHILYANAGAR' | 'PUNE'
  isSearched: boolean
  onClose?: () => void
}

function formatDateDisplay(dateStr: string): string {
  try {
    const parts = dateStr.split('-').map(Number)
    const y = parts[0] ?? 2026
    const m = parts[1] ?? 11
    const d = parts[2] ?? 30
    const dateObj = new Date(y, m - 1, d)
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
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
    const day = dayNames[dateObj.getDay()] ?? 'Monday'
    const month = monthNames[dateObj.getMonth()] ?? 'Nov'
    return `${day}, ${d} ${month} ${y}`
  } catch {
    return dateStr
  }
}

export function HomeAvailableBuses({
  route,
  date,
  passengerCount,
  fromCity,
  toCity,
  isSearched,
  onClose,
}: HomeAvailableBusesProps) {
  const router = useRouter()
  const [buses, setBuses] = useState<TripAvailabilityItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [isOpen, setIsOpen] = useState(true)
  const [selectingTripId, setSelectingTripId] = useState<string | null>(null)

  // Fetch buses whenever route or date changes
  useEffect(() => {
    let active = true
    setLoading(true)
    setError(false)

    async function loadBuses() {
      try {
        let res = await fetch(`/api/availability?route=${route}&date=${date}`)
        if (!res.ok) {
          // Fallback to /api/trips
          try {
            const fallbackRes = await fetch(`/api/trips?date=${date}&routeId=${route}`)
            if (fallbackRes.ok) {
              const fallbackData = await fallbackRes.json()
              if (active && Array.isArray(fallbackData.trips) && fallbackData.trips.length > 0) {
                setBuses(
                  fallbackData.trips.map((t: any) => ({
                    tripId: t.tripId || t.id,
                    busName: t.busName || 'Uday Bus',
                    busType: '3+2 Seater Coach',
                    busNumber: t.busNumber || 'MH 16 DV 1003',
                    coachLabel: t.coachLabel || '3+2 Seater Coach',
                    departureTime: t.departureTime || '06:00',
                    arrivalTime: t.arrivalTime || '08:45',
                    duration: '02h 45m',
                    seatsLeft: typeof t.availableSeats === 'number' ? t.availableSeats : 30,
                    totalCapacity: t.totalSeats || 50,
                    booked: (t.bookedSeats || []).length,
                    status: 'available',
                    fare: t.fare || 200,
                  }))
                )
                setLoading(false)
                return
              }
            }
          } catch {}
          throw new Error(`Failed to load departures: ${res.status}`)
        }

        const data = await res.json()
        if (active) {
          setBuses(data.trips || [])
          setLoading(false)
        }
      } catch {
        if (active) {
          setError(true)
          setLoading(false)
        }
      }
    }

    loadBuses()

    return () => {
      active = false
    }
  }, [route, date])

  const fromLabel = fromCity === 'AHILYANAGAR' ? 'Ahilyanagar' : 'Pune'
  const toLabel = toCity === 'PUNE' ? 'Pune' : 'Ahilyanagar'
  const formattedFullDate = formatDateDisplay(date)

  const handleSelectSeat = (bus: TripAvailabilityItem) => {
    setSelectingTripId(bus.tripId)
    const busNumberDisplay =
      bus.busNumber ||
      (bus.totalCapacity === 44
        ? 'MH 16 DV 1003'
        : bus.totalCapacity === 33
          ? 'MH 16 DP 3951'
          : 'MH 16 DP 4951')
    const formattedTitle = bus.busName || 'Uday Bus'

    useBookingStore.getState().setJourney({
      from: fromLabel,
      to: toLabel,
      routeId: route,
      tripId: bus.tripId,
      busId: bus.tripId,
      busName: formattedTitle,
      date,
      departure: bus.departureTime,
      arrival: bus.arrivalTime,
      fare: bus.fare || 200,
    })
    useBookingStore.getState().setPassengerCount(passengerCount)

    router.push(
      `/passengers?busId=${bus.tripId}&tripId=${bus.tripId}&date=${date}&route=${route}&busName=${encodeURIComponent(
        formattedTitle
      )}&busNumber=${encodeURIComponent(busNumberDisplay)}&departure=${encodeURIComponent(
        bus.departureTime
      )}&arrival=${encodeURIComponent(
        bus.arrivalTime
      )}&fare=${bus.fare || 200}&count=${passengerCount}&step=details`
    )
  }

  // If user hasn't clicked search yet, we don't display the results dropdown
  if (!isSearched) {
    return null
  }

  return (
    <section
      id="available-buses-section"
      className="w-full max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 mb-12 sm:mb-16 animate-in fade-in slide-in-from-top-4 duration-300 font-sans"
    >
      {/* ------------------------------------------------------------- */}
      {/* DROPDOWN CONTAINER WITH GOLD & OBSIDIAN ACCENTS                */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-slate-50/90 border border-slate-200/90 rounded-3xl p-4 sm:p-6 md:p-8 shadow-lg shadow-black/5">
        {/* TOP CONTROLS & SUMMARY BAR */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8B018] text-[#0B0F19] text-xs font-black tracking-wider uppercase shadow-xs">
                <BusFront size={14} className="stroke-[2.5]" />
                AVAILABLE BUSES
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Real-time Inventory
              </span>
              <span className="text-xs font-bold text-slate-500">
                {buses.length > 0 ? `${buses.length} departures found` : 'Searching...'}
              </span>
            </div>

            <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2 pt-1">
              <span>{fromLabel}</span>
              <span className="text-[#F8B018]">→</span>
              <span>{toLabel}</span>
              <span className="text-sm font-semibold text-slate-500 hidden sm:inline ml-2">
                ({formattedFullDate})
              </span>
            </h3>
            <p className="text-xs text-slate-500 sm:hidden">{formattedFullDate}</p>
          </div>

          {/* Right Action buttons: Toggle Dropdown & Full Availability Link */}
          <div className="flex items-center gap-2.5 w-full md:w-auto justify-between md:justify-end">
            <Link
              href={`/availability?route=${route}&date=${date}&pax=${passengerCount}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-black hover:underline px-3 py-2 rounded-xl bg-white border border-slate-200 shadow-2xs transition-all"
            >
              <span>Full Screen Page</span>
              <ArrowRight size={13} />
            </Link>

            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-800 text-xs font-black tracking-wide uppercase transition-colors cursor-pointer"
              aria-label={isOpen ? 'Collapse bus departures' : 'Expand bus departures'}
            >
              <span>{isOpen ? 'Collapse List' : 'Expand List'}</span>
              {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </div>

        {/* EXPANDABLE BODY */}
        {isOpen && (
          <div className="pt-6 space-y-4 sm:space-y-5 animate-in fade-in duration-200">
            {/* LOADING STATE */}
            {loading && (
              <div className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 animate-pulse space-y-4"
                  >
                    <div className="flex justify-between items-center">
                      <div className="h-6 w-36 bg-slate-200 rounded-lg" />
                      <div className="h-6 w-20 bg-slate-200 rounded-lg" />
                    </div>
                    <div className="h-10 w-full bg-slate-100 rounded-xl" />
                    <div className="flex justify-between items-center pt-2">
                      <div className="h-5 w-40 bg-slate-200 rounded-lg" />
                      <div className="h-9 w-32 bg-slate-300 rounded-none" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ERROR STATE */}
            {!loading && error && (
              <div className="bg-white rounded-3xl border border-rose-200 p-6 text-center space-y-3 shadow-xs">
                <AlertCircle className="mx-auto text-rose-500" size={32} />
                <h4 className="font-extrabold text-base text-slate-900">
                  Unable to load real-time bus schedules
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Please verify your internet connection or check the availability page.
                </p>
                <Link
                  href={`/availability?route=${route}&date=${date}&pax=${passengerCount}`}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-none bg-[#F8B018] text-black font-black text-xs uppercase tracking-wider shadow-xs hover:bg-[#e5a010] cursor-pointer"
                >
                  Go to Availability Page
                </Link>
              </div>
            )}

            {/* NO BUSES FOUND */}
            {!loading && !error && buses.length === 0 && (
              <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-xs">
                <BusFront className="mx-auto text-slate-400" size={36} />
                <h4 className="font-extrabold text-base text-slate-900">
                  No direct bus departures found for this date
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Scheduled daily services operate every day between Ahilyanagar and Pune. Please select
                  another date from the search bar above.
                </p>
              </div>
            )}

            {/* BUS CARDS LIST (Exact horizontal box cards matching availability page) */}
            {!loading && !error && buses.length > 0 && (
              <div className="space-y-4">
                {buses.map((bus) => {
                  const busNumberDisplay =
                    bus.busNumber ||
                    (bus.totalCapacity === 44
                      ? 'MH 16 DV 1003'
                      : bus.totalCapacity === 33
                        ? 'MH 16 DP 3951'
                        : 'MH 16 DP 4951')
                  const formattedTitle = bus.busName || 'Uday Bus'
                  const durationStr = bus.duration || '02h 45m'
                  const coachType = bus.coachLabel?.includes('2+2') ? '2+2 seater' : '3+2 seater'
                  const disabled =
                    bus.status === 'closed' || bus.status === 'sold-out' || bus.seatsLeft <= 0
                  const isAvailable = !disabled && bus.seatsLeft > 0
                  const isCurrentSelecting = selectingTripId === bus.tripId

                  return (
                    <article
                      key={bus.tripId}
                      className="bg-white rounded-3xl border border-slate-200/90 hover:border-[#F8B018]/60 p-5 sm:p-6 shadow-xs hover:shadow-md transition-all duration-200 font-jakarta group"
                    >
                      {/* Top Row: Bus Number in Big Font + Title + AVAILABLE Pill on Left, Price + 'per seat' on Right */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="text-sm sm:text-base font-black font-mono tracking-wider text-slate-900 bg-amber-100/80 border border-amber-300 px-2.5 py-0.5 rounded-lg shadow-2xs">
                              {busNumberDisplay}
                            </span>
                            <h4 className="font-extrabold text-base sm:text-lg text-slate-900 tracking-tight">
                              {formattedTitle}
                            </h4>
                          </div>

                          {isAvailable ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#F8B018] text-[#0B0F19] text-[10px] sm:text-[11px] font-black tracking-wider uppercase inline-flex items-center shadow-xs">
                              AVAILABLE
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] sm:text-[11px] font-extrabold tracking-wider uppercase inline-flex items-center">
                              {bus.status === 'closed' ? 'CLOSED' : 'SOLD OUT'}
                            </span>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                            ₹{bus.fare || 200}
                          </div>
                          <span className="text-[11px] sm:text-xs text-slate-400 font-medium mt-1 block">
                            per seat
                          </span>
                        </div>
                      </div>

                      {/* Middle Row: Departure, Dashed Line with Transit Pill, Arrival */}
                      <div className="flex items-center justify-between my-4 sm:my-5">
                        {/* Departure */}
                        <div className="min-w-[65px] sm:min-w-[75px]">
                          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                            {bus.departureTime}
                          </div>
                          <div className="text-xs sm:text-sm text-slate-400 font-medium mt-1.5">
                            {fromCity === 'AHILYANAGAR' ? 'Nagar' : 'Pune'}
                          </div>
                        </div>

                        {/* Dashed Timeline with Transit Pill */}
                        <div className="flex-1 flex items-center justify-center relative mx-3 sm:mx-6">
                          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t border-dashed border-slate-300" />
                          <div className="relative z-10 px-3 py-1 rounded-full bg-slate-50/95 border border-slate-200 text-slate-700 text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 shadow-2xs">
                            <BusFront size={13} className="text-[#F8B018] stroke-[2.2] shrink-0" />
                            <span>{durationStr}</span>
                          </div>
                        </div>

                        {/* Arrival */}
                        <div className="min-w-[65px] sm:min-w-[75px] text-right">
                          <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                            {bus.arrivalTime}
                          </div>
                          <div className="text-xs sm:text-sm text-slate-400 font-medium mt-1.5">
                            {toCity === 'PUNE' ? 'Pune' : 'Nagar'}
                          </div>
                        </div>
                      </div>

                      {/* Divider */}
                      <div className="border-t border-slate-100 my-4" />

                      {/* Bottom Row: Seat Count vs Person Counter & 'Select seats →' Button */}
                      <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap pt-1">
                        <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 font-medium">
                          <svg
                            className="w-4 h-4 text-slate-400 shrink-0"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3" />
                            <path d="M3 11v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Z" />
                            <path d="M5 18v2" />
                            <path d="M19 18v2" />
                          </svg>
                          <span>{coachType}</span>
                          <span className="text-slate-300 text-xs leading-none">•</span>
                          <span className="font-bold text-slate-900">
                            {bus.seatsLeft <= 0 ? 'Sold out' : `${bus.seatsLeft} seats left`}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => handleSelectSeat(bus)}
                            disabled={disabled || isCurrentSelecting || bus.seatsLeft < passengerCount}
                            className="bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-black text-xs sm:text-sm px-5 sm:px-6 py-2.5 rounded-none shadow-xs hover:shadow active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isCurrentSelecting ? (
                              <>
                                <Loader2 size={14} className="animate-spin text-[#0B0F19]" />
                                <span>Selecting...</span>
                              </>
                            ) : disabled ? (
                              <span>{bus.status === 'closed' ? 'Booking Closed' : 'Sold Out'}</span>
                            ) : bus.seatsLeft < passengerCount ? (
                              <span>
                                Only {bus.seatsLeft} seat{bus.seatsLeft === 1 ? '' : 's'} left
                              </span>
                            ) : (
                              <>
                                <span>
                                  Select {passengerCount > 1 ? `${passengerCount} seats` : 'seats'}
                                </span>
                                <span className="text-sm font-semibold">→</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

export default HomeAvailableBuses
