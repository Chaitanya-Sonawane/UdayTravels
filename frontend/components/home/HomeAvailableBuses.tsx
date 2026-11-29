'use client'

import React, { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  BusFront,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Clock,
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
  isSearched?: boolean
  onClose?: () => void
}

export function HomeAvailableBuses({
  route,
  date,
  passengerCount,
  fromCity,
  toCity,
}: HomeAvailableBusesProps) {
  const router = useRouter()
  const [buses, setBuses] = useState<TripAvailabilityItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [selectingTripId, setSelectingTripId] = useState<string | null>(null)

  // Carousel ref and scroll navigation state
  const carouselRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)

  const checkScroll = useCallback(() => {
    if (!carouselRef.current) return
    const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current
    setCanScrollLeft(scrollLeft > 10)
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10)
  }, [])

  useEffect(() => {
    const el = carouselRef.current
    if (!el) return
    checkScroll()
    el.addEventListener('scroll', checkScroll, { passive: true })
    window.addEventListener('resize', checkScroll)
    return () => {
      el.removeEventListener('scroll', checkScroll)
      window.removeEventListener('resize', checkScroll)
    }
  }, [buses, checkScroll])

  const scrollLeft = () => {
    if (carouselRef.current) {
      carouselRef.current.scrollBy({ left: -480, behavior: 'smooth' })
    }
  }

  const scrollRight = () => {
    if (carouselRef.current) {
      carouselRef.current.scrollBy({ left: 480, behavior: 'smooth' })
    }
  }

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
                    busType: '2+2 AC Seater',
                    busNumber: t.busNumber || 'MH 16 DV 1003',
                    coachLabel: t.coachLabel || '2+2 AC Seater',
                    departureTime: t.departureTime || '05:30',
                    arrivalTime: t.arrivalTime || '08:45',
                    duration: '03h 15m',
                    seatsLeft: typeof t.availableSeats === 'number' ? t.availableSeats : 18,
                    totalCapacity: t.totalSeats || 44,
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

  const fromLabel = fromCity === 'AHILYANAGAR' ? 'Nagar' : 'Pune'
  const toLabel = toCity === 'PUNE' ? 'Pune' : 'Nagar'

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
      from: fromCity === 'AHILYANAGAR' ? 'Ahilyanagar' : 'Pune',
      to: toCity === 'PUNE' ? 'Pune' : 'Ahilyanagar',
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

  return (
    <div
      id="available-buses-section"
      className="w-full max-w-[1440px] mx-auto px-2 sm:px-6 lg:px-10 pt-2 pb-6 sm:pb-8 relative z-30 font-sans"
    >
      {/* LOADING STATE - Skeleton Carousel Cards */}
      {loading && (
        <div className="flex items-center gap-4 sm:gap-5 overflow-x-hidden px-2 py-2">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="w-[330px] sm:w-[440px] md:w-[480px] shrink-0 bg-white/95 backdrop-blur-md rounded-3xl border border-white/40 p-5 sm:p-6 animate-pulse space-y-4 shadow-2xl"
            >
              <div className="flex justify-between items-center">
                <div className="h-6 w-36 bg-slate-200 rounded-lg" />
                <div className="h-6 w-20 bg-slate-200 rounded-lg" />
              </div>
              <div className="h-14 w-full bg-slate-100 rounded-xl" />
              <div className="flex justify-between items-center pt-2">
                <div className="h-5 w-40 bg-slate-200 rounded-lg" />
                <div className="h-10 w-32 bg-slate-300 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ERROR STATE */}
      {!loading && error && (
        <div className="max-w-md mx-auto bg-white/95 backdrop-blur-md rounded-3xl border border-rose-200 p-6 text-center space-y-3 shadow-2xl">
          <AlertCircle className="mx-auto text-rose-500" size={32} />
          <h4 className="font-extrabold text-base text-slate-900">
            Unable to load real-time bus schedules
          </h4>
          <p className="text-xs text-slate-500">
            Please check your connection and try refreshing the search.
          </p>
        </div>
      )}

      {/* NO BUSES FOUND */}
      {!loading && !error && buses.length === 0 && (
        <div className="max-w-md mx-auto bg-white/95 backdrop-blur-md rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-2xl">
          <BusFront className="mx-auto text-slate-400" size={36} />
          <h4 className="font-extrabold text-base text-slate-900">
            No direct departures scheduled
          </h4>
          <p className="text-xs text-slate-500">
            Scheduled daily services operate every day between Ahilyanagar and Pune. Please select
            another date from the search bar.
          </p>
        </div>
      )}

      {/* HORIZONTAL CAROUSEL OF AVAILABLE BUS CARDS */}
      {!loading && !error && buses.length > 0 && (
        <div className="relative group/carousel">
          {/* Left Arrow Button */}
          <button
            type="button"
            onClick={scrollLeft}
            disabled={!canScrollLeft}
            className="absolute -left-2 sm:-left-3 md:-left-4 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/85 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-2xl transition-all hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-20 disabled:pointer-events-none"
            aria-label="Previous bus departures"
          >
            <ChevronLeft size={22} strokeWidth={2.5} />
          </button>

          {/* Scrollable Row */}
          <div
            ref={carouselRef}
            className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto scrollbar-none scroll-smooth py-2 px-1 sm:px-2 snap-x snap-mandatory"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {buses.map((bus, idx) => {
              const busNumberDisplay =
                bus.busNumber ||
                (idx === 0
                  ? 'MH 16 DV 1003'
                  : idx === 1
                    ? 'MH 16 CD 4512'
                    : 'MH 16 DP 4951')
              const formattedTitle =
                bus.busName || (idx === 1 ? 'Uday Express' : 'Uday Bus')
              const durationStr = bus.duration || '03h 15m'
              const coachType = bus.coachLabel?.includes('2+2') ? '2+2 AC Seater' : '3+2 Pushback'
              const disabled =
                bus.status === 'closed' || bus.status === 'sold-out' || bus.seatsLeft <= 0
              const isAvailable = !disabled && bus.seatsLeft > 0
              const isCurrentSelecting = selectingTripId === bus.tripId

              return (
                <article
                  key={bus.tripId}
                  className="w-[330px] sm:w-[440px] md:w-[480px] lg:w-[500px] shrink-0 snap-start bg-white rounded-3xl border border-white/90 hover:border-[#F8B018] p-5 sm:p-6 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.35)] hover:shadow-2xl transition-all duration-200 font-jakarta flex flex-col justify-between group"
                >
                  {/* Top Row: Reg Plate Badge + Bus Title + AVAILABLE Pill on Left, Fare on Right */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                      <span className="text-xs sm:text-[13px] font-black font-mono tracking-wider text-slate-900 bg-amber-100/90 border border-amber-300 px-2.5 py-0.5 rounded-lg shadow-2xs">
                        {busNumberDisplay}
                      </span>
                      <h4 className="font-extrabold text-sm sm:text-base text-slate-900 tracking-tight">
                        {formattedTitle}
                      </h4>
                      {isAvailable ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F8B018] text-[#0B0F19] text-[10px] font-black tracking-wider uppercase inline-flex items-center shadow-xs">
                          AVAILABLE
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-extrabold tracking-wider uppercase inline-flex items-center">
                          {bus.status === 'closed' ? 'CLOSED' : 'SOLD OUT'}
                        </span>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                        ₹{bus.fare || 200}
                      </div>
                      <span className="text-[10px] sm:text-[11px] text-slate-400 font-medium mt-1 block">
                        per seat
                      </span>
                    </div>
                  </div>

                  {/* Middle Row: Departure Time, Dashed Timeline with Transit Pill, Arrival Time */}
                  <div className="flex items-center justify-between my-4 sm:my-5">
                    {/* Departure */}
                    <div className="min-w-[65px] sm:min-w-[75px]">
                      <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                        {bus.departureTime}
                      </div>
                      <div className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                        {fromLabel}
                      </div>
                    </div>

                    {/* Dashed Timeline with Transit Pill */}
                    <div className="flex-1 flex items-center justify-center relative mx-3 sm:mx-6">
                      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 border-t border-dashed border-slate-300" />
                      <div className="relative z-10 px-3 py-1 rounded-full bg-amber-50/90 border border-amber-200/90 text-slate-700 text-[11px] font-semibold flex items-center gap-1.5 shadow-2xs">
                        <Clock size={12} className="text-[#F8B018] stroke-[2.4] shrink-0" />
                        <span>{durationStr}</span>
                      </div>
                    </div>

                    {/* Arrival */}
                    <div className="min-w-[65px] sm:min-w-[75px] text-right">
                      <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                        {bus.arrivalTime}
                      </div>
                      <div className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                        {toLabel}
                      </div>
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="border-t border-slate-100 my-3.5" />

                  {/* Bottom Row: Seat Count + Select Seats Button */}
                  <div className="flex items-center justify-between gap-3 pt-0.5">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                      <BusFront size={14} className="text-slate-400 shrink-0 stroke-[2.2]" />
                      <span>{coachType}</span>
                      <span className="text-slate-300 text-xs leading-none">•</span>
                      <span className="font-bold text-slate-900">
                        {bus.seatsLeft <= 0 ? 'Sold out' : `${bus.seatsLeft} seats left`}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectSeat(bus)}
                      disabled={disabled || isCurrentSelecting || bus.seatsLeft < passengerCount}
                      className="bg-[#F8B018] hover:bg-[#E5A010] active:scale-95 text-[#0B0F19] font-black text-xs sm:text-[13px] px-5 sm:px-6 py-2.5 rounded-xl shadow-xs hover:shadow transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isCurrentSelecting ? (
                        <>
                          <Loader2 size={14} className="animate-spin text-[#0B0F19]" />
                          <span>Selecting...</span>
                        </>
                      ) : disabled ? (
                        <span>{bus.status === 'closed' ? 'Booking Closed' : 'Sold Out'}</span>
                      ) : (
                        <>
                          <span>Select seats</span>
                          <span className="text-sm font-bold">›</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>

          {/* Right Arrow Button */}
          <button
            type="button"
            onClick={scrollRight}
            disabled={!canScrollRight}
            className="absolute -right-2 sm:-right-3 md:-right-4 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-black/55 hover:bg-black/85 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-2xl transition-all hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-20 disabled:pointer-events-none"
            aria-label="Next bus departures"
          >
            <ChevronRight size={22} strokeWidth={2.5} />
          </button>
        </div>
      )}
    </div>
  )
}

export default HomeAvailableBuses
