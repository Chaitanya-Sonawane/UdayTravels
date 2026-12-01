'use client'

import React, { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  BusFront,
  Clock,
  ChevronLeft,
  ChevronRight,
  Armchair,
  ArrowUpRight,
  Loader2,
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
  layoutType?: string
}

interface HomeAvailableBusesProps {
  route?: 'AHM_PUN' | 'PUN_AHM'
  date?: string
  passengerCount?: number
  fromCity?: 'AHILYANAGAR' | 'PUNE'
  toCity?: 'AHILYANAGAR' | 'PUNE'
  searchTrigger?: number
  isSearched?: boolean
  onClose?: () => void
}

function format12Hour(timeStr?: string): string {
  if (!timeStr) return '06:40 AM'
  if (timeStr.includes('AM') || timeStr.includes('PM')) return timeStr
  const parts = timeStr.split(':')
  let hh = parseInt(parts[0] ?? '0', 10)
  const mm = parts[1] || '00'
  if (isNaN(hh)) return timeStr
  const period = hh >= 12 ? 'PM' : 'AM'
  hh = hh % 12 || 12
  const hhPadded = hh < 10 ? `0${hh}` : `${hh}`
  return `${hhPadded}:${mm} ${period}`
}

// Default 2 daily departures per corridor
const MOCKUP_TRIPS_BY_ROUTE: Record<'AHM_PUN' | 'PUN_AHM', TripAvailabilityItem[]> = {
  AHM_PUN: [
    {
      tripId: 'AHM_PUN_0530',
      busName: 'Uday Bus',
      busType: '2+2 Coach (44 Seats)',
      busNumber: 'MH 16 DV 1003',
      coachLabel: '44-Seater Coach',
      departureTime: '05:30 AM',
      arrivalTime: '08:45 AM',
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
      busType: '2+3 Coach (55 Seats)',
      busNumber: 'MH 16 DP 4951',
      coachLabel: '55-Seater Coach',
      departureTime: '06:30 AM',
      arrivalTime: '09:45 AM',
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
      busType: '2+2 Coach (44 Seats)',
      busNumber: 'MH 16 DV 1003',
      coachLabel: '44-Seater Coach',
      departureTime: '04:30 PM',
      arrivalTime: '07:45 PM',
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
      busType: '2+3 Coach (55 Seats)',
      busNumber: 'MH 16 DP 4951',
      coachLabel: '55-Seater Coach',
      departureTime: '06:30 PM',
      arrivalTime: '09:45 PM',
      duration: '3h 15m',
      seatsLeft: 55,
      totalCapacity: 55,
      booked: 0,
      status: 'available',
      fare: 200,
    },
  ],
}

const MOCKUP_DEFAULT_TRIPS: TripAvailabilityItem[] = MOCKUP_TRIPS_BY_ROUTE.AHM_PUN

export function HomeAvailableBuses({
  route = 'AHM_PUN',
  date = '2026-12-01',
  passengerCount = 1,
  fromCity = 'AHILYANAGAR',
  toCity = 'PUNE',
  searchTrigger = 0,
}: HomeAvailableBusesProps) {
  const router = useRouter()
  const [buses, setBuses] = useState<TripAvailabilityItem[]>(MOCKUP_DEFAULT_TRIPS)
  const [loading, setLoading] = useState(false)
  const [selectingTripId, setSelectingTripId] = useState<string | null>(null)
  const [activeDot, setActiveDot] = useState(0)

  // Carousel ref and scroll navigation state
  const carouselRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)

  const checkScroll = useCallback(() => {
    if (!carouselRef.current) return
    const { scrollLeft, scrollWidth, clientWidth } = carouselRef.current
    setCanScrollLeft(scrollLeft > 10)
    setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10)
    // Estimate active dot (0 to 4)
    const maxScroll = scrollWidth - clientWidth
    if (maxScroll > 0) {
      const dotIndex = Math.min(4, Math.round((scrollLeft / maxScroll) * 4))
      setActiveDot(dotIndex)
    }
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
      carouselRef.current.scrollBy({ left: -380, behavior: 'smooth' })
    }
  }

  const scrollRight = () => {
    if (carouselRef.current) {
      carouselRef.current.scrollBy({ left: 380, behavior: 'smooth' })
    }
  }

  // Fetch real-time buses from /api/availability whenever route, date, or searchTrigger changes
  useEffect(() => {
    let active = true

    async function loadBuses() {
      setBuses(MOCKUP_TRIPS_BY_ROUTE[route] || MOCKUP_DEFAULT_TRIPS)
      setLoading(true)
      try {
        const res = await fetch(`/api/availability?route=${route}&date=${date}&t=${Date.now()}`)
        if (res.ok) {
          const data = await res.json()
          if (active && Array.isArray(data.trips) && data.trips.length > 0) {
            setBuses(
              data.trips.map((t: any) => ({
                tripId: t.tripId || t.id,
                busName: t.busName || 'Uday Bus',
                busType: t.busType || (t.layoutType === '2+2' ? '2+2 Coach (44 Seats)' : '3+2 Seater Coach'),
                busNumber: t.busNumber || 'MH 16 DV 1003',
                coachLabel: t.coachLabel || (t.layoutType === '2+2' ? '2+2 Coach' : '3+2 Seater Coach'),
                departureTime: format12Hour(t.departureTime),
                arrivalTime: format12Hour(t.arrivalTime),
                duration: t.duration ? t.duration.replace(/^0(\d)h/, '$1h') : '2h 45m',
                seatsLeft: typeof t.availableSeats === 'number' ? t.availableSeats : (typeof t.seatsLeft === 'number' ? t.seatsLeft : 32),
                totalCapacity: t.totalSeats || 50,
                booked: (t.bookedSeats || []).length,
                status: t.status || 'available',
                fare: t.fare || 200,
                layoutType: t.layoutType || '3+2',
              }))
            )
          }
        }
      } catch {
        // Fallback buses already preloaded cleanly without noisy browser console errors
      } finally {
        if (active) setLoading(false)
      }
    }

    loadBuses()

    return () => {
      active = false
    }
  }, [route, date, searchTrigger])

  const fromTitle = fromCity === 'AHILYANAGAR' ? 'Ahilyanagar' : 'Pune'
  const toTitle = toCity === 'PUNE' ? 'Pune' : 'Ahilyanagar'

  const handleBookNow = (bus: TripAvailabilityItem) => {
    setSelectingTripId(bus.tripId)
    const formattedTitle = bus.busName || 'Uday Bus'
    const busNumberDisplay = bus.busNumber || 'MH 16 DV 1003'

    useBookingStore.getState().setJourney({
      from: fromTitle,
      to: toTitle,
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
      `/seats?busId=${bus.tripId}&tripId=${bus.tripId}&date=${date}&route=${route}&busName=${encodeURIComponent(
        formattedTitle
      )}&busNumber=${encodeURIComponent(busNumberDisplay)}&departure=${encodeURIComponent(
        bus.departureTime
      )}&arrival=${encodeURIComponent(
        bus.arrivalTime
      )}&fare=${bus.fare || 200}&count=${passengerCount}`
    )
  }

  return (
    <div
      id="available-buses-section"
      className="w-full max-w-[1360px] mx-auto px-2 sm:px-6 lg:px-8 relative z-30 font-sans"
    >
      <div className="relative group/carousel">
        {/* LEFT SCROLL ARROW (DARK FROSTED CIRCLE) */}
        <button
          type="button"
          onClick={scrollLeft}
          disabled={!canScrollLeft}
          aria-label="Previous departures"
          className="absolute -left-2 sm:-left-3 lg:-left-5 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-black/45 hover:bg-black/75 text-white border border-white/20 backdrop-blur-md flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-20 disabled:pointer-events-none"
        >
          <ChevronLeft size={20} strokeWidth={2.8} />
        </button>

        {/* RIGHT SCROLL ARROW (GOLDEN YELLOW CIRCLE) */}
        <button
          type="button"
          onClick={scrollRight}
          disabled={!canScrollRight}
          aria-label="Next departures"
          className="absolute -right-2 sm:-right-3 lg:-right-5 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-black flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
        >
          <ChevronRight size={22} strokeWidth={3} />
        </button>

        {/* SCROLLABLE ROW OF CARDS */}
        <div
          ref={carouselRef}
          className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto scrollbar-none scroll-smooth py-2 px-1 sm:px-2 snap-x snap-mandatory"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {buses.map((bus) => {
            const isSelecting = selectingTripId === bus.tripId

            return (
              <article
                key={bus.tripId}
                className="w-[300px] sm:w-[350px] md:w-[380px] lg:w-[400px] shrink-0 snap-start bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl border border-white/80 p-4 sm:p-5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.35)] flex flex-col justify-between transition-all duration-200 hover:shadow-2xl"
              >
                {/* TOP SECTION: BUS ICON + CORRIDOR + TIME + DURATION ON LEFT; FARE ON RIGHT */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Bus Icon in Soft Amber Square */}
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-100/90 text-[#F8B018] flex items-center justify-center shrink-0 shadow-2xs">
                      <BusFront size={22} strokeWidth={2.4} />
                    </div>

                    <div className="min-w-0">
                      {/* Corridor: Ahilyanagar → Pune */}
                      <h4 className="font-bold text-slate-900 text-sm sm:text-[15px] tracking-tight truncate">
                        {fromTitle} → {toTitle}
                      </h4>

                      {/* Departure Time & Duration */}
                      <div className="flex items-center gap-2 mt-1">
                        <span className="font-black text-lg sm:text-xl text-slate-900 tracking-tight leading-none">
                          {bus.departureTime}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold flex items-center gap-1">
                          <Clock size={12} className="text-slate-400 stroke-[2.2]" />
                          {bus.duration || '2h 45m'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Fare */}
                  <div className="text-right shrink-0">
                    <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-none">
                      ₹{bus.fare || 200}
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                      per seat
                    </span>
                  </div>
                </div>

                {/* BOTTOM ROW: SEATS LEFT + LAYOUT + BOOK NOW BUTTON */}
                <div className="flex items-center justify-between gap-2 pt-4 mt-3 border-t border-slate-100">
                  <div className="flex items-center gap-3 text-xs font-bold text-slate-700">
                    {/* Seats Left */}
                    <div className="flex items-center gap-1.5">
                      <Armchair size={14} className="text-[#F8B018] stroke-[2.4]" />
                      <span>{bus.seatsLeft} Seats Left</span>
                    </div>

                    {/* Seating Layout */}
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Armchair size={14} className="text-[#F8B018] stroke-[2.4]" />
                      <span>{bus.layoutType === '2+2' ? '2 + 2' : '3 + 2'}</span>
                    </div>
                  </div>

                  {/* Book Now Button */}
                  <button
                    type="button"
                    onClick={() => handleBookNow(bus)}
                    disabled={isSelecting}
                    className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-95 text-[#0B0F19] font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow-sm shrink-0 cursor-pointer transition-all"
                  >
                    {isSelecting ? (
                      <>
                        <Loader2 size={13} className="animate-spin text-[#0B0F19]" />
                        <span>OPENING...</span>
                      </>
                    ) : (
                      <>
                        <span>BOOK NOW</span>
                        <ArrowUpRight size={14} strokeWidth={3} />
                      </>
                    )}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {/* 5 PAGINATION INDICATOR DOTS (FIRST ACTIVE YELLOW, OTHERS WHITE) */}
      <div className="flex justify-center items-center gap-2 pt-3 sm:pt-4">
        {[0, 1, 2, 3, 4].map((idx) => (
          <span
            key={idx}
            className={`h-2 sm:h-2.5 rounded-full transition-all duration-200 ${
              activeDot === idx ? 'w-4 sm:w-5 bg-[#F8B018]' : 'w-2 sm:w-2.5 bg-white/80'
            }`}
          />
        ))}
      </div>
    </div>
  )
}

export default HomeAvailableBuses
