'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Armchair,
  ArrowRight,
  Bus,
  Calendar,
  CheckCircle2,
  Download,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  Sparkles,
  Ticket as TicketIcon,
  Users,
} from 'lucide-react'
import { ROUTES, type RouteId } from '@/lib/config/routes'
import { BASE_FARE_INR } from '@/lib/config/rules'
import { getBusTemplate, type BusTemplateId } from '@/lib/domain/seats/bus-templates'
import {
  suggestAdminOfficeSeats,
  type AdminPreferenceMode,
  type AdminSeatGenderInput,
} from '@/lib/domain/seats/admin-preferences'
import { normalizeSeats, type SeatState } from '@/lib/domain/seats/rules'
import { subscribeToTripSeats, type RtdbSeatState } from '@/lib/firebase/rtdb-client'
import { formatTitleCaseWhileTyping } from '@/lib/format/text'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import { todayIST } from '@/lib/time/ist'
import { shareTicketPdfToWhatsApp } from '@/lib/client/whatsapp-share'

interface ScheduledTripCard {
  tripId: string
  busId?: string
  busName: string
  busNumber: string
  templateId: BusTemplateId
  departureTime: string
  arrivalTime: string
  fare: number
  booked: number
  totalSeats: number
  seatsLeft: number
  bookedSeats?: string[]
  status?: string
}

interface OfficePassengerRow {
  seat: string
  name: string
  age: string
  gender: 'male' | 'female' | 'optional'
}

interface PointOption {
  name: string
  time?: string
  label: string
}

function getNextDateStr(base: string, days = 1): string {
  const d = new Date(`${base}T12:00:00+05:30`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function buildFallbackTrips(routeId: RouteId): ScheduledTripCard[] {
  const cfg = ROUTES[routeId]
  return cfg.departures.map((dep, idx) => {
    const hhmm = dep.replace(':', '')
    const templateId: BusTemplateId = idx === 0 ? 'BUS_55' : 'BUS_44'
    const totalSeats = templateId === 'BUS_44' ? 44 : 55
    const busNumber = templateId === 'BUS_44' ? 'MH 16 DV 1003' : 'MH 16 DP 4951'
    return {
      tripId: `${routeId}_${hhmm}`,
      busName: 'Uday Bus',
      busNumber,
      templateId,
      departureTime: dep,
      arrivalTime: routeId === 'AHM_PUN' ? '09:45' : '21:45',
      fare: BASE_FARE_INR,
      booked: 0,
      totalSeats,
      seatsLeft: totalSeats,
    }
  })
}

function buildDefaultPoints(routeId: RouteId): {
  pickups: PointOption[]
  drops: PointOption[]
} {
  const cfg = ROUTES[routeId]
  return {
    pickups: cfg.boardingPoints.map((raw) => {
      const [namePart, timePart] = raw.split('·').map((s) => s.trim())
      return {
        name: namePart || raw,
        time: timePart,
        label: raw,
      }
    }),
    drops: cfg.dropPoints.map((d) => ({ name: d, label: d })),
  }
}

function makeEmptyPassenger(isFamilyDefault: boolean): OfficePassengerRow {
  return {
    seat: '',
    name: '',
    age: '',
    gender: isFamilyDefault ? 'optional' : 'male',
  }
}

export function OfficeManualBookingConsole({
  embedded = false,
}: {
  embedded?: boolean
} = {}) {
  const today = useMemo(() => todayIST(), [])
  const tomorrow = useMemo(() => getNextDateStr(today, 1), [today])

  // Core Form Controls: From/To, Date, Count
  const [routeId, setRouteId] = useState<RouteId>('AHM_PUN')
  const [travelDate, setTravelDate] = useState<string>(today)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [seatCount, setSeatCount] = useState<number>(1)

  // Fleet status for BOTH routes on selected date (Real-time filling view)
  const [fleetByRoute, setFleetByRoute] = useState<Record<RouteId, ScheduledTripCard[]>>({
    AHM_PUN: buildFallbackTrips('AHM_PUN'),
    PUN_AHM: buildFallbackTrips('PUN_AHM'),
  })
  const [loadingFleet, setLoadingFleet] = useState<boolean>(false)
  const [selectedTripId, setSelectedTripId] = useState<string>('AHM_PUN_0530')

  // Starting & Ending point dropdowns per route
  const [pickupOptions, setPickupOptions] = useState<PointOption[]>(
    () => buildDefaultPoints('AHM_PUN').pickups
  )
  const [dropOptions, setDropOptions] = useState<PointOption[]>(
    () => buildDefaultPoints('AHM_PUN').drops
  )
  const [pickupPoint, setPickupPoint] = useState<string>(
    () => buildDefaultPoints('AHM_PUN').pickups[0]?.name || ''
  )
  const [dropPoint, setDropPoint] = useState<string>(
    () => buildDefaultPoints('AHM_PUN').drops[0]?.name || ''
  )

  // Real-time Seat States for active selected trip (Firestore + RTDB merged)
  const [firestoreSeats, setFirestoreSeats] = useState<Record<string, SeatState>>({})
  const [rtdbSeats, setRtdbSeats] = useState<Record<string, RtdbSeatState>>({})
  const [loadingSeats, setLoadingSeats] = useState<boolean>(false)

  // Family & Passenger Controls
  const [isFamily, setIsFamily] = useState<boolean>(false)
  const [passengers, setPassengers] = useState<OfficePassengerRow[]>([makeEmptyPassenger(false)])

  // Contact & Payment
  const [contactMobile, setContactMobile] = useState<string>('')
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'COUNTER_UPI' | 'COMPLIMENTARY'>('CASH')
  const [fareOverride, setFareOverride] = useState<number>(BASE_FARE_INR)

  // Submission & Feedback
  const [submitting, setSubmitting] = useState<boolean>(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [sharingWhatsApp, setSharingWhatsApp] = useState<boolean>(false)
  const [whatsappNotice, setWhatsappNotice] = useState<string | null>(null)
  const [confirmedTicket, setConfirmedTicket] = useState<{
    ticketNo: string
    seats: string[]
    total: number
    qrToken?: string
    contactMobile?: string
    routeName?: string
    travelDate?: string
    departureTime?: string
    pickupStop?: string
    dropStop?: string
    passengerNames?: string[]
  } | null>(null)

  const activeRouteTrips = fleetByRoute[routeId] || []
  const activeTrip = useMemo(() => {
    return (
      activeRouteTrips.find((t) => t.tripId === selectedTripId) ||
      activeRouteTrips[0] ||
      buildFallbackTrips(routeId)[0]!
    )
  }, [activeRouteTrips, selectedTripId, routeId])

  const activeTemplate = useMemo(
    () => getBusTemplate(activeTrip?.templateId || 'BUS_55'),
    [activeTrip?.templateId]
  )

  // Sync default fare from trip
  useEffect(() => {
    if (activeTrip?.fare && activeTrip.fare > 0) {
      setFareOverride(activeTrip.fare)
    }
  }, [activeTrip?.tripId, activeTrip?.fare])

  // Fetch route-specific Pickup & Drop points whenever route changes
  useEffect(() => {
    let active = true
    const fallback = buildDefaultPoints(routeId)
    setPickupOptions(fallback.pickups)
    setDropOptions(fallback.drops)
    setPickupPoint(fallback.pickups[0]?.name || '')
    setDropPoint(fallback.drops[0]?.name || '')

    const canonical = routeId === 'AHM_PUN' ? 'ahilyanagar_to_pune' : 'pune_to_ahilyanagar'
    fetch(`/api/routes/${canonical}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.route) return
        const pList = Array.isArray(data.route.pickupPoints)
          ? data.route.pickupPoints.map((p: any) => ({
              name: p.name,
              time: p.pickupTime || '',
              label: p.pickupTime ? `${p.name} · ${p.pickupTime}` : p.name,
            }))
          : []
        const dList = Array.isArray(data.route.dropPoints)
          ? data.route.dropPoints.map((d: any) => ({
              name: d.name,
              label: d.name,
            }))
          : []
        if (pList.length > 0) {
          setPickupOptions(pList)
          setPickupPoint(pList[0].name)
        }
        if (dList.length > 0) {
          setDropOptions(dList)
          setDropPoint(dList[0].name)
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [routeId])

  // Fetch live schedule & filling percentages for BOTH routes for the selected date
  const fetchFleetFilling = useCallback(async (targetDate: string) => {
    setLoadingFleet(true)
    try {
      const [resAhm, resPun] = await Promise.all([
        fetch(`/api/admin/schedule?route=AHM_PUN&date=${encodeURIComponent(targetDate)}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch(`/api/admin/schedule?route=PUN_AHM&date=${encodeURIComponent(targetDate)}`, {
          credentials: 'include',
          cache: 'no-store',
        }),
      ])

      const parseTrips = async (res: Response, rId: RouteId): Promise<ScheduledTripCard[]> => {
        if (!res.ok) return buildFallbackTrips(rId)
        const json = await res.json().catch(() => null)
        const trips = Array.isArray(json?.trips) && json.trips.length > 0 ? json.trips : null
        if (!trips) return buildFallbackTrips(rId)
        return trips.map((t: any) => {
          const totalSeats = Number(t.totalSeats || 55)
          const booked = Number(
            t.booked ?? (Array.isArray(t.bookedSeats) ? t.bookedSeats.length : 0)
          )
          return {
            tripId: t.tripId,
            busId: t.busId,
            busName: t.busName || 'Uday Bus',
            busNumber: t.busNumber || 'MH 16 DP 4951',
            templateId: (t.templateId as BusTemplateId) || (totalSeats === 44 ? 'BUS_44' : totalSeats === 33 ? 'BUS_33' : 'BUS_55'),
            departureTime: t.departureTime || '05:30',
            arrivalTime: t.arrivalTime || '09:45',
            fare: Number(t.fare || BASE_FARE_INR),
            booked,
            totalSeats,
            seatsLeft: Math.max(0, totalSeats - booked),
            bookedSeats: t.bookedSeats,
            status: t.status,
          }
        })
      }

      const [ahmTrips, punTrips] = await Promise.all([
        parseTrips(resAhm, 'AHM_PUN'),
        parseTrips(resPun, 'PUN_AHM'),
      ])
      setFleetByRoute({ AHM_PUN: ahmTrips, PUN_AHM: punTrips })
    } catch {
      // keep existing fallback cleanly
    } finally {
      setLoadingFleet(false)
    }
  }, [])

  useEffect(() => {
    fetchFleetFilling(travelDate)
  }, [travelDate, fetchFleetFilling])

  // Keep selectedTripId aligned when route changes
  useEffect(() => {
    const trips = fleetByRoute[routeId]
    if (trips && trips.length > 0 && !trips.some((t) => t.tripId === selectedTripId)) {
      setSelectedTripId(trips[0]!.tripId)
    }
  }, [routeId, fleetByRoute, selectedTripId])

  // Fetch authoritative seats for the selected trip + date & subscribe to RTDB live updates
  const fetchActiveTripSeats = useCallback(async () => {
    if (!activeTrip?.tripId) return
    setLoadingSeats(true)
    try {
      const res = await fetch(
        `/api/seats?route=${routeId}&date=${encodeURIComponent(travelDate)}&tripId=${encodeURIComponent(activeTrip.tripId)}`,
        { cache: 'no-store' }
      )
      if (res.ok) {
        const data = await res.json()
        const normalized = normalizeSeats({
          taken: data.taken || {},
          held: data.held || {},
          blocked: data.blocked || [],
        })
        setFirestoreSeats(normalized)
      }
    } catch {
      // safe fallback
    } finally {
      setLoadingSeats(false)
    }
  }, [routeId, travelDate, activeTrip?.tripId])

  useEffect(() => {
    fetchActiveTripSeats()
    if (!activeTrip?.tripId) return
    const unsub = subscribeToTripSeats(activeTrip.tripId, (liveMap) => {
      setRtdbSeats(liveMap || {})
    })
    return () => unsub()
  }, [fetchActiveTripSeats, activeTrip?.tripId])

  // Periodic background refresh (15s) to stay live even if RTDB is unavailable
  useEffect(() => {
    const timer = setInterval(() => {
      fetchFleetFilling(travelDate)
      fetchActiveTripSeats()
    }, 15000)
    return () => clearInterval(timer)
  }, [fetchFleetFilling, fetchActiveTripSeats, travelDate])

  // Merge Firestore seats + live RTDB states into authoritative seat map
  const mergedSeatStates = useMemo(() => {
    const result: Record<string, SeatState> = { ...firestoreSeats }
    const now = Date.now()
    Object.entries(rtdbSeats).forEach(([seatId, entry]) => {
      if (!entry || typeof entry !== 'object') return
      const mappedGender: 'M' | 'F' | undefined =
        entry.gender === 'Female' || entry.gender === 'woman'
          ? 'F'
          : entry.gender === 'Male' || entry.gender === 'man'
            ? 'M'
            : undefined
      if (entry.status === 'booked') {
        result[seatId] = { state: 'CONFIRMED', gender: mappedGender || result[seatId]?.gender || 'M' }
      } else if (entry.status === 'held' && (!entry.holdUntil || entry.holdUntil > now)) {
        if (result[seatId]?.state !== 'CONFIRMED') {
          result[seatId] = {
            state: 'HELD',
            gender: mappedGender,
            holdExpiresAt: entry.holdUntil || now + 60_000,
          }
        }
      } else if (entry.status === 'blocked') {
        result[seatId] = { state: 'BLOCKED' }
      }
    })
    return result
  }, [firestoreSeats, rtdbSeats])

  // Live count of taken seats on current trip
  const activeTripBookedCount = useMemo(() => {
    const takenCount = Object.values(mergedSeatStates).filter(
      (s) => s.state === 'CONFIRMED' || s.state === 'BLOCKED'
    ).length
    return Math.max(takenCount, activeTrip?.booked || 0)
  }, [mergedSeatStates, activeTrip?.booked])

  // Compute smart seat preference recommendations reactively
  const seatSuggestions = useMemo(() => {
    const gendersInput: AdminSeatGenderInput[] = passengers.map((p) =>
      p.gender === 'female' ? 'F' : p.gender === 'male' ? 'M' : 'optional'
    )
    const effectivePref: AdminPreferenceMode =
      seatCount === 3
        ? 'family_nearby'
        : seatCount === 4 || seatCount === 5
          ? 'one_column'
          : 'auto'

    return suggestAdminOfficeSeats({
      templateId: activeTemplate.id,
      seatStates: mergedSeatStates,
      count: seatCount,
      genders: gendersInput,
      isFamily: isFamily || seatCount >= 3,
      preference: effectivePref,
    })
  }, [activeTemplate.id, mergedSeatStates, seatCount, passengers, isFamily])

  // Sync passenger list array length & auto-enable family mode cleanly when 3+ seats requested
  const updateSeatCount = (nextRaw: number) => {
    const next = Math.max(1, Math.min(10, nextRaw))
    setSeatCount(next)
    const autoFamily = next >= 3
    if (autoFamily && !isFamily) {
      setIsFamily(true)
    }
    setPassengers((prev) => {
      const updated = Array.from({ length: next }, (_, i) => {
        if (prev[i]) return prev[i]!
        return makeEmptyPassenger(autoFamily || isFamily)
      })
      return updated
    })
  }

  const handleUsePreference = (overrideSeatIds?: string[]) => {
    setSubmitError(null)
    const chosenSeats = overrideSeatIds || seatSuggestions[0]?.seatIds || []
    if (chosenSeats.length === 0) {
      setSubmitError('No matching contiguous seat block available on this bus.')
      return
    }
    setPassengers((prev) =>
      prev.map((row, idx) => ({
        ...row,
        seat: chosenSeats[idx] || row.seat,
      }))
    )
  }

  const handleToggleBusSeat = (seatId: string) => {
    setSubmitError(null)
    const st = mergedSeatStates[seatId]
    if (st && (st.state === 'CONFIRMED' || st.state === 'BLOCKED')) {
      return
    }

    const existingIdx = passengers.findIndex((p) => p.seat === seatId)
    if (existingIdx !== -1) {
      setPassengers((prev) =>
        prev.map((row, i) => (i === existingIdx ? { ...row, seat: '' } : row))
      )
      return
    }

    // Fill first empty slot, or replace last slot if all full
    const emptyIdx = passengers.findIndex((p) => !p.seat)
    if (emptyIdx !== -1) {
      setPassengers((prev) =>
        prev.map((row, i) => (i === emptyIdx ? { ...row, seat: seatId } : row))
      )
    } else if (passengers.length > 0) {
      setPassengers((prev) =>
        prev.map((row, i) => (i === prev.length - 1 ? { ...row, seat: seatId } : row))
      )
    }
  }

  const handleSelectTripCard = (rId: RouteId, tId: string) => {
    setRouteId(rId)
    setSelectedTripId(tId)
    setSubmitError(null)
    setConfirmedTicket(null)
    // Clear seat selections since different bus may have different taken seats
    setPassengers((prev) => prev.map((row) => ({ ...row, seat: '' })))
  }

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)
    setConfirmedTicket(null)

    const unassigned = passengers.filter((p) => !p.seat.trim())
    if (unassigned.length > 0) {
      setSubmitError(
        `Please select seats for all ${seatCount} passenger(s) or click "Use Preference".`
      )
      return
    }

    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i]!
      if (!p.name.trim()) {
        setSubmitError(`Enter full name for Passenger ${i + 1} (Seat ${p.seat}).`)
        return
      }
      const ageNum = Number(p.age)
      if (!Number.isFinite(ageNum) || ageNum < 1 || ageNum > 120) {
        setSubmitError(`Enter valid age (1-120) for Passenger ${i + 1} (Seat ${p.seat}).`)
        return
      }
    }

    if (!/^\d{10}$/.test(contactMobile.trim())) {
      setSubmitError('Enter a valid 10-digit customer mobile number.')
      return
    }

    if (!pickupPoint.trim() || !dropPoint.trim()) {
      setSubmitError('Select both Starting Point and Ending Point.')
      return
    }

    setSubmitting(true)
    try {
      const selectedPickupObj = pickupOptions.find((p) => p.name === pickupPoint)
      const res = await fetch('/api/admin/manual-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          routeId,
          travelDate,
          tripId: activeTrip.tripId,
          busName: activeTrip.busName || 'Uday Bus',
          busNumber: activeTrip.busNumber || 'MH 16 DP 4951',
          seatLayout: activeTemplate.layoutType === '2+2' ? '2+2 Seater' : '3+2 Seater',
          isFamily: isFamily || seatCount >= 3,
          pickup: {
            name: pickupPoint,
            pickupTime: selectedPickupObj?.time || activeTrip.departureTime,
          },
          drop: {
            name: dropPoint,
          },
          passengers: passengers.map((p) => ({
            seat: p.seat,
            name: p.name.trim(),
            age: Number(p.age),
            gender: p.gender,
          })),
          contactMobile: contactMobile.trim(),
          paymentMethod,
          farePerSeat: fareOverride,
        }),
      })

      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setSubmitError(data?.error?.message || 'Unable to confirm booking. Check seat rules.')
        return
      }

      const ticketQrToken = data.qrToken || data.ticket?.qrToken
      const bookedCustomerMobile = contactMobile.trim()
      const bookedPassengerNames = passengers.map((p) => p.name.trim()).filter(Boolean)
      setWhatsappNotice(null)
      setConfirmedTicket({
        ticketNo: data.ticketNo,
        seats: passengers.map((p) => p.seat),
        total: fareOverride * passengers.length,
        qrToken: ticketQrToken,
        contactMobile: bookedCustomerMobile,
        routeName: `${ROUTES[routeId].origin} → ${ROUTES[routeId].destination}`,
        travelDate,
        departureTime: selectedPickupObj?.time || activeTrip.departureTime,
        pickupStop: pickupPoint,
        dropStop: dropPoint,
        passengerNames: bookedPassengerNames,
      })

      if (data.ticket && typeof window !== 'undefined') {
        try {
          localStorage.setItem(`uday_ticket_${data.ticketNo}`, JSON.stringify(data.ticket))
        } catch {}
      }

      // Reset customer fields and refresh real-time bus filling immediately
      setPassengers(
        Array.from({ length: seatCount }, () => makeEmptyPassenger(isFamily || seatCount >= 3))
      )
      setContactMobile('')
      await Promise.all([fetchFleetFilling(travelDate), fetchActiveTripSeats()])
    } catch {
      setSubmitError('Network error while confirming manual office booking.')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedSeatsSet = useMemo(
    () => new Set(passengers.map((p) => p.seat).filter(Boolean)),
    [passengers]
  )

  const renderSeatButton = (seatId: string) => {
    const entry = mergedSeatStates[seatId]
    const isSelected = selectedSeatsSet.has(seatId)
    const pIdx = passengers.findIndex((p) => p.seat === seatId)
    const state = entry?.state || 'AVAILABLE'
    const isTaken = state === 'CONFIRMED' || state === 'BLOCKED'
    const isHeld = state === 'HELD'

    let styleClasses =
      'bg-white border-gray-300 text-gray-900 hover:border-[#F8B018] hover:bg-amber-50/70 cursor-pointer'
    let subTag = ''

    if (isSelected) {
      styleClasses =
        'bg-[#F8B018] border-[#B45309] text-gray-950 font-black ring-2 ring-[#F8B018]/40 cursor-pointer shadow-xs'
      subTag = `P${pIdx + 1}`
    } else if (state === 'CONFIRMED') {
      if (entry?.gender === 'F') {
        styleClasses = 'bg-rose-100 border-rose-300 text-rose-800 cursor-not-allowed opacity-90'
        subTag = 'F'
      } else {
        styleClasses = 'bg-sky-100 border-sky-300 text-sky-900 cursor-not-allowed opacity-90'
        subTag = 'M'
      }
    } else if (state === 'BLOCKED') {
      styleClasses = 'bg-slate-200 border-slate-300 text-slate-500 cursor-not-allowed'
      subTag = 'BLK'
    } else if (isHeld) {
      styleClasses =
        'bg-amber-100 border-amber-400 border-dashed text-amber-900 cursor-pointer'
      subTag = 'HOLD'
    }

    return (
      <button
        key={seatId}
        type="button"
        disabled={isTaken}
        onClick={() => handleToggleBusSeat(seatId)}
        aria-label={`Seat ${seatId} ${isSelected ? 'Selected' : state}`}
        className={`relative h-10 sm:h-11 rounded-xl border text-[11px] font-bold transition-all flex flex-col items-center justify-center leading-none ${styleClasses}`}
      >
        <span>{seatId}</span>
        {subTag && <span className="text-[8px] font-black uppercase mt-0.5">{subTag}</span>}
      </button>
    )
  }

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-gray-950 font-jakarta pb-16">
      {!embedded && (
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-4 sm:px-6 lg:px-8 py-3 shadow-2xs">
          <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Link href="/" className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#F8B018] text-gray-950 font-black text-sm flex items-center justify-center shadow-xs">
                  UT
                </span>
                <div>
                  <div className="font-black text-sm sm:text-base tracking-wide text-gray-950 leading-tight">
                    UDAY TRAVELS <span className="text-amber-700">OFFICE DESK</span>
                  </div>
                  <p className="text-[11px] text-gray-500 font-medium m-0">
                    Manual Counter Entry &amp; Real-Time Route Bus Filling
                  </p>
                </div>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/availability"
                target="_blank"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-extrabold hover:bg-amber-100 transition-colors"
              >
                <span>Public Portal</span>
                <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        </header>
      )}

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* SECTION 1: Live Bus Filling Overview */}
        <section
          aria-label="Real-Time Route Bus Filling Overview"
          className="bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-base sm:text-lg font-black text-gray-950 m-0">
                  Live Bus Filling by Route
                </h1>
                <p className="text-xs text-gray-500 m-0">
                  Pick a date and click any departure bus below to view seats and create a counter ticket
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setTravelDate(today)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    travelDate === today
                      ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-950'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setTravelDate(tomorrow)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    travelDate === tomorrow
                      ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-950'
                  }`}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarOpen(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5 cursor-pointer"
                  aria-label="Choose upcoming travel date"
                >
                  <Calendar size={13} />
                  <span className="font-mono">{travelDate}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  fetchFleetFilling(travelDate)
                  fetchActiveTripSeats()
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 cursor-pointer transition-colors"
              >
                <RefreshCw size={13} className={loadingFleet || loadingSeats ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Sync
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(['AHM_PUN', 'PUN_AHM'] as RouteId[]).map((rId) => {
              const rConfig = ROUTES[rId]
              const trips = fleetByRoute[rId] || []
              const totalCap = trips.reduce((sum, t) => sum + t.totalSeats, 0)
              const totalBooked = trips.reduce((sum, t) => {
                if (rId === routeId && t.tripId === activeTrip?.tripId) {
                  return sum + activeTripBookedCount
                }
                return sum + t.booked
              }, 0)
              const routePct = totalCap > 0 ? Math.round((totalBooked / totalCap) * 100) : 0

              return (
                <div
                  key={rId}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    routeId === rId
                      ? 'bg-amber-50/40 border-amber-300'
                      : 'bg-gray-50/60 border-gray-200/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-gray-950 m-0 flex items-center gap-2">
                      <span>{`${rConfig.origin} → ${rConfig.destination}`}</span>
                      <span className="text-[11px] font-bold text-gray-500">
                        ({trips.length} bus{trips.length === 1 ? '' : 'es'})
                      </span>
                    </h2>
                    <span className="text-xs font-extrabold font-mono text-gray-700">
                      {`${totalBooked}/${totalCap} Seats (${routePct}%)`}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {trips.map((trip) => {
                      const isCurrent = rId === routeId && trip.tripId === activeTrip?.tripId
                      const filled = isCurrent ? activeTripBookedCount : trip.booked
                      const left = Math.max(0, trip.totalSeats - filled)
                      const pct = trip.totalSeats > 0 ? Math.round((filled / trip.totalSeats) * 100) : 0
                      const barColor =
                        pct >= 85 ? 'bg-rose-500' : pct >= 50 ? 'bg-[#F8B018]' : 'bg-emerald-500'

                      return (
                        <button
                          key={trip.tripId}
                          type="button"
                          onClick={() => handleSelectTripCard(rId, trip.tripId)}
                          className={`text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer ${
                            isCurrent
                              ? 'bg-amber-50/40 border-[#F8B018] ring-2 ring-[#F8B018]/40 shadow-xs'
                              : 'bg-white border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-black text-gray-950">
                              {trip.departureTime}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                left === 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-50 text-emerald-800'
                              }`}
                            >
                              {`${left} left`}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono font-semibold text-gray-500 mt-1 flex items-center justify-between">
                            <span>{trip.busNumber}</span>
                            <span>{`${filled}/${trip.totalSeats}`}</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden mt-2">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* SECTION 2: Balanced 2-Column Workspace (Booking Form + Sticky Live Seat Chart) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (6/12): Calm 3-Step Counter Entry Form */}
          <form
            onSubmit={handleConfirmBooking}
            className="lg:col-span-6 bg-white border border-gray-200 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6"
          >
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <TicketIcon size={17} />
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-gray-950 m-0">
                    Manual Office Seat Entry
                  </h2>
                  <p className="text-xs text-gray-500 m-0">
                    Step-by-step walk-in counter booking
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-black text-gray-900 bg-gray-100 px-3 py-1.5 rounded-xl">
                {activeTrip.departureTime} · {activeTrip.busNumber}
              </span>
            </div>

            {/* STEP 1. JOURNEY & STOPS */}
            <div className="space-y-4">
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-700">
                Step 1 · Route, Date, Seat Count &amp; Stops
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  From → To Route
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['AHM_PUN', 'PUN_AHM'] as RouteId[]).map((rId) => (
                    <button
                      key={rId}
                      type="button"
                      onClick={() => {
                        setRouteId(rId)
                        const firstTrip = fleetByRoute[rId]?.[0]?.tripId
                        if (firstTrip) setSelectedTripId(firstTrip)
                        setPassengers((prev) => prev.map((r) => ({ ...r, seat: '' })))
                      }}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                        routeId === rId
                          ? 'bg-[#F8B018] border-[#F8B018] text-gray-950 shadow-xs'
                          : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {`${ROUTES[rId].origin} → ${ROUTES[rId].destination}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="office-travel-date"
                    className="block text-xs font-bold text-gray-700 mb-1.5"
                  >
                    Travel Date
                  </label>
                  <input
                    id="office-travel-date"
                    type="date"
                    value={travelDate}
                    min={today}
                    onChange={(e) => setTravelDate(e.target.value || today)}
                    className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-mono font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Seat Count ({seatCount})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease seat count"
                      onClick={() => updateSeatCount(seatCount - 1)}
                      className="w-10 h-11 rounded-xl border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <div className="flex-1 flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => updateSeatCount(n)}
                          className={`flex-1 h-11 rounded-xl text-xs font-black border cursor-pointer transition-all ${
                            seatCount === n
                              ? 'bg-[#F8B018] text-gray-950 border-[#F8B018]'
                              : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Increase seat count"
                      onClick={() => updateSeatCount(seatCount + 1)}
                      className="w-10 h-11 rounded-xl border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="office-pickup-point"
                    className="flex items-center gap-1.5 text-xs font-bold text-gray-700 mb-1.5"
                  >
                    <MapPin size={13} className="text-emerald-600" />
                    <span>Starting Point</span>
                  </label>
                  <select
                    id="office-pickup-point"
                    value={pickupPoint}
                    onChange={(e) => setPickupPoint(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                  >
                    {pickupOptions.map((pt) => (
                      <option key={pt.name} value={pt.name}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="office-drop-point"
                    className="flex items-center gap-1.5 text-xs font-bold text-gray-700 mb-1.5"
                  >
                    <MapPin size={13} className="text-amber-600" />
                    <span>Ending Point</span>
                  </label>
                  <select
                    id="office-drop-point"
                    value={dropPoint}
                    onChange={(e) => setDropPoint(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                  >
                    {dropOptions.map((pt) => (
                      <option key={pt.name} value={pt.name}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* STEP 2. PASSENGERS & REAL-TIME PREFERENCE */}
            <div className="space-y-3.5 pt-4 border-t border-gray-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-700">
                    Step 2 · Passenger Details ({seatCount})
                  </div>
                  <p className="text-xs font-medium text-gray-500 m-0 mt-0.5">
                    {seatSuggestions[0] ? (
                      <>
                        Real-time pref:{' '}
                        <span className="font-bold text-gray-900">
                          {seatSuggestions[0].label}
                        </span>
                      </>
                    ) : (
                      'Click seats on the live bus chart to assign'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isFamily}
                      onChange={(e) => {
                        const nextFam = e.target.checked
                        setIsFamily(nextFam)
                        if (nextFam) {
                          setPassengers((prev) =>
                            prev.map((row) => ({
                              ...row,
                              gender: row.gender || 'optional',
                            }))
                          )
                        }
                      }}
                      className="w-3.5 h-3.5 accent-[#F8B018] rounded"
                    />
                    <span className="text-xs font-bold text-gray-800">Family Booking</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => handleUsePreference()}
                    className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 text-xs font-extrabold cursor-pointer transition-colors shadow-2xs"
                  >
                    <Sparkles size={13} />
                    <span>Use Preference</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {passengers.map((pax, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl border border-gray-200 bg-gray-50/50 grid grid-cols-12 gap-2.5 items-center"
                  >
                    {/* Seat Badge */}
                    <div className="col-span-3 sm:col-span-2">
                      <div
                        className={`h-10 rounded-xl border flex flex-col items-center justify-center text-center ${
                          pax.seat
                            ? 'bg-[#F8B018] border-[#B45309] text-gray-950 font-black'
                            : 'bg-white border-dashed border-gray-300 text-gray-400'
                        }`}
                      >
                        <span className="text-[8px] font-bold uppercase leading-none">Seat</span>
                        <span className="text-xs font-mono leading-tight mt-0.5">
                          {pax.seat || '—'}
                        </span>
                      </div>
                    </div>

                    {/* Name */}
                    <div className="col-span-9 sm:col-span-4">
                      <input
                        type="text"
                        placeholder={`Name #${idx + 1}`}
                        value={pax.name}
                        onChange={(e) => {
                          const val = formatTitleCaseWhileTyping(e.target.value)
                          setPassengers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, name: val } : row))
                          )
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                      />
                    </div>

                    {/* Normal Age */}
                    <div className="col-span-5 sm:col-span-3">
                      <input
                        type="number"
                        min={1}
                        max={120}
                        placeholder="Age"
                        value={pax.age}
                        onChange={(e) => {
                          const val = e.target.value
                          setPassengers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, age: val } : row))
                          )
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                      />
                    </div>

                    {/* Gender (Includes Optional when 3+ seats or Family mode active) */}
                    <div className="col-span-7 sm:col-span-3">
                      <select
                        aria-label={`Gender for Passenger ${idx + 1}`}
                        value={pax.gender}
                        onChange={(e) => {
                          const val = e.target.value as 'male' | 'female' | 'optional'
                          setPassengers((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, gender: val } : row))
                          )
                        }}
                        className="w-full h-10 px-2.5 rounded-xl border border-gray-300 bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                      >
                        {(isFamily || seatCount >= 3) && (
                          <option value="optional">Optional (Family)</option>
                        )}
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* STEP 3. CONTACT & PAYMENT */}
            <div className="space-y-3 pt-4 border-t border-gray-100">
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-700">
                Step 3 · Customer Contact &amp; Payment
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="office-contact-mobile"
                    className="flex items-center gap-1 text-xs font-bold text-gray-700 mb-1.5"
                  >
                    <Phone size={12} className="text-amber-700" />
                    <span>Customer Mobile</span>
                  </label>
                  <input
                    id="office-contact-mobile"
                    type="tel"
                    maxLength={10}
                    placeholder="10-digit mobile"
                    value={contactMobile}
                    onChange={(e) =>
                      setContactMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-mono font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="office-payment-method"
                    className="block text-xs font-bold text-gray-700 mb-1.5"
                  >
                    Payment Mode
                  </label>
                  <select
                    id="office-payment-method"
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(e.target.value as 'CASH' | 'COUNTER_UPI' | 'COMPLIMENTARY')
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-gray-300 bg-gray-50/70 text-xs font-bold text-gray-900 focus:outline-none focus:border-[#F8B018]"
                  >
                    <option value="CASH">Cash at Office</option>
                    <option value="COUNTER_UPI">Counter UPI QR</option>
                    <option value="COMPLIMENTARY">Admin Pass</option>
                  </select>
                </div>
              </div>
            </div>

            {submitError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                {submitError}
              </div>
            )}

            {confirmedTicket && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                  <CheckCircle2 size={18} />
                  <span>{`Ticket Booked: ${confirmedTicket.ticketNo}`}</span>
                </div>
                <p className="text-xs text-emerald-700 m-0">
                  {`Seats: ${confirmedTicket.seats.join(', ')} · Collected ₹${confirmedTicket.total}`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={
                      confirmedTicket.qrToken
                        ? `/ticket/${encodeURIComponent(confirmedTicket.ticketNo)}?token=${encodeURIComponent(confirmedTicket.qrToken)}`
                        : `/ticket/${encodeURIComponent(confirmedTicket.ticketNo)}`
                    }
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                  >
                    <TicketIcon size={13} />
                    <span>Open Ticket</span>
                  </Link>
                  <a
                    href={
                      confirmedTicket.qrToken
                        ? `/api/tickets/${encodeURIComponent(confirmedTicket.ticketNo)}/pdf?token=${encodeURIComponent(confirmedTicket.qrToken)}`
                        : `/api/tickets/${encodeURIComponent(confirmedTicket.ticketNo)}/pdf`
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 text-xs font-bold hover:bg-emerald-100/60"
                  >
                    <Download size={13} />
                    <span>Download PDF</span>
                  </a>
                  <button
                    type="button"
                    disabled={sharingWhatsApp}
                    onClick={async () => {
                      setSharingWhatsApp(true)
                      setWhatsappNotice(null)
                      try {
                        const outcome = await shareTicketPdfToWhatsApp({
                          ticketNo: confirmedTicket.ticketNo,
                          qrToken: confirmedTicket.qrToken,
                          contactMobile: confirmedTicket.contactMobile,
                          routeName: confirmedTicket.routeName,
                          travelDate: confirmedTicket.travelDate,
                          departureTime: confirmedTicket.departureTime,
                          pickupStop: confirmedTicket.pickupStop,
                          dropStop: confirmedTicket.dropStop,
                          seats: confirmedTicket.seats,
                          passengerNames: confirmedTicket.passengerNames,
                          totalInr: confirmedTicket.total,
                        })
                        if (outcome.mode !== 'cancelled') {
                          setWhatsappNotice(outcome.message)
                        }
                      } finally {
                        setSharingWhatsApp(false)
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-60"
                  >
                    {sharingWhatsApp ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <MessageCircle size={13} />
                    )}
                    <span>{sharingWhatsApp ? 'Preparing PDF...' : 'Share PDF on WhatsApp'}</span>
                  </button>
                </div>
                {whatsappNotice && (
                  <p className="text-[11px] font-semibold text-emerald-800 m-0 pt-0.5">
                    {whatsappNotice}
                  </p>
                )}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between gap-4">
              <div>
                <span className="block text-[11px] font-bold text-gray-500">
                  {`${seatCount} seat(s) × ₹${fareOverride}`}
                </span>
                <strong className="text-2xl font-black font-mono text-gray-950">
                  {`₹${seatCount * fareOverride}`}
                </strong>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 h-12 rounded-2xl bg-[#F8B018] hover:bg-[#e5a010] text-[#0B0F19] font-black text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all disabled:opacity-60"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                <span>Confirm &amp; Generate Ticket</span>
              </button>
            </div>
          </form>

          {/* RIGHT COLUMN (6/12): Sticky Interactive Live Seat Map */}
          <section
            aria-label="Live Bus Filling Seat Chart"
            className="lg:col-span-6 lg:sticky lg:top-32 bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
                  <Bus size={18} />
                </span>
                <div>
                  <h2 className="text-base font-black text-gray-950 m-0 flex items-center gap-2">
                    <span>{`${ROUTES[routeId].origin} → ${ROUTES[routeId].destination}`}</span>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-gray-100 text-gray-800">
                      {activeTrip.departureTime}
                    </span>
                  </h2>
                  <p className="text-xs text-gray-500 m-0">
                    {`${activeTrip.busNumber} · ${activeTemplate.capacity} Seats (${activeTemplate.layoutType} Layout)`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-sm font-black font-mono text-gray-950">
                    {`${activeTripBookedCount} / ${activeTemplate.capacity} Booked`}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700">
                    {`${Math.max(0, activeTemplate.capacity - activeTripBookedCount)} Available Seats`}
                  </div>
                </div>
                <Armchair size={20} className="text-amber-600" />
              </div>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-gray-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-gray-300 bg-white inline-block" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-[#B45309] bg-[#F8B018] inline-block" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-sky-300 bg-sky-100 inline-block" />
                Male (M)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-rose-300 bg-rose-100 inline-block" />
                Female (F)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-amber-400 border-dashed bg-amber-100 inline-block" />
                Held
              </span>
            </div>

            {/* Physical Coach Grid matching BUS_55 / BUS_44 / BUS_33 */}
            <div className="rounded-3xl bg-[#F8FAFC] border border-gray-200 p-4 sm:p-5 space-y-3 overflow-x-auto">
              <div className="min-w-[300px] max-w-[480px] mx-auto space-y-2.5">
                {/* Front Cab & Entrance */}
                <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-gray-500 pb-2 border-b border-dashed border-gray-300">
                  <span className="px-2.5 py-1 rounded-lg bg-gray-200/80 text-gray-700">
                    Entrance
                  </span>
                  <span>FRONT OF BUS</span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-950">
                    Driver
                  </span>
                </div>

                {/* Front Row (if present on BUS_55 / BUS_44) */}
                {activeTemplate.frontRow && (
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5 grid grid-cols-2 gap-1.5">
                      {activeTemplate.frontRow.leftSeats.map((s) => renderSeatButton(s))}
                    </div>
                    <div className="col-span-1 text-center text-[9px] font-bold text-gray-400">
                      F
                    </div>
                    <div className="col-span-6 grid grid-cols-3 gap-1.5">
                      {activeTemplate.frontRow.rightSeats.map((s) => renderSeatButton(s))}
                    </div>
                  </div>
                )}

                {/* Main Rows A..I / R1..R7 */}
                <div className="space-y-1.5">
                  {activeTemplate.rows.map((row) => (
                    <div key={row.rowLabel} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-5 grid grid-cols-2 gap-1.5">
                        {row.leftSeats.map((s) => renderSeatButton(s))}
                      </div>
                      <div className="col-span-1 text-center text-[10px] font-mono font-bold text-gray-400">
                        {row.rowLabel}
                      </div>
                      <div
                        className={`col-span-6 grid gap-1.5 ${
                          row.rightSeats.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
                        }`}
                      >
                        {row.rightSeats.map((s) => renderSeatButton(s))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Rear Bench (J1..J6 / J1..J5 / 33..29) */}
                {activeTemplate.rearBench.length > 0 && (
                  <div className="pt-2 border-t border-dashed border-gray-300 space-y-1.5">
                    <div className="text-center text-[9px] font-black uppercase tracking-widest text-gray-400">
                      Rear Bench · Back of Bus
                    </div>
                    <div
                      className={`grid gap-1.5 ${
                        activeTemplate.rearBench.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
                      }`}
                    >
                      {activeTemplate.rearBench.map((s) => renderSeatButton(s))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      <ThemedDatePickerModal
        isOpen={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        selectedDate={travelDate}
        onSelectDate={(date) => {
          setTravelDate(date)
          setCalendarOpen(false)
        }}
        title="Select Office Counter Travel Date"
      />
    </div>
  )
}
