'use client'

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleGauge,
  Clock,
  Info,
  Lock,
  Sparkles,
  Loader2,
  X,
  AlertTriangle,
  Menu,
  UserRound,
  ChevronDown,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useMemo, useRef } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { useBookingStore, type Passenger } from '@/lib/booking-store'
import { getClientDb, getApiAuthHeaders, isClientOfflineMode } from '@/lib/firebase/client'
import { subscribeToTripSeats } from '@/lib/firebase/rtdb-client'
import { todayIST } from '@/lib/time/ist'
import { subscribeToAuth, signOutUser, fetchCurrentProfile } from '@/lib/auth/client-auth'
import NavDrawer from '@/components/navigation/NavDrawer'
import { BookingProgress } from '@/components/booking/BookingProgress'
import {
  ALL_SEAT_ROWS,
  ALL_SEAT_COLS,
  Gender,
  zoneOf,
  zoneGender,
  neighbours,
  isThreeSeatSide,
  threeSeatBenchOf,
  getActiveSeatGender,
  levelFor,
  lowestAvailableLevel,
  suggestSeats,
  Suggestion,
  SeatState,
  normalizeSeats,
} from '@/lib/domain/seats/rules'
import { ThemedErrorBanner } from '@/components/ui/ThemedErrorBanner'
import { SeatPublicDoc } from '@/lib/data/seats.repo'
import { HOLD_TTL_MS } from '@/lib/config/seat-rules'
import { BUS_TEMPLATES, BusTemplateId, getTemplateForBus } from '@/lib/domain/seats/bus-templates'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'

function BookingHeader({ onMenu }: { onMenu?: () => void }) {
  const { isMr } = useUserLanguage()
  return (
    <>
      <header className="availability-header account-header sticky top-0 z-50 bg-white border-b border-gray-200 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/passengers" className="account-back" aria-label={isMr ? 'प्रवासी माहितीकडे परत जा' : 'Back to passenger details'}>
            <ArrowLeft size={18} />
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <nav className="hidden items-center gap-5 text-xs uppercase tracking-[0.14em] text-gray-700 md:flex">
            <Link href="/availability" className="font-bold text-[#D97706] hover:text-[#B45309]">
              {isMr ? 'सीट बुक करा' : 'Book a seat'}
            </Link>
            <Link href="/about" className="hover:text-[#D97706] transition-colors">
              {isMr ? 'आमची माहिती' : 'About Us'}
            </Link>
            <Link href="/policies" className="hover:text-[#D97706] transition-colors">
              {isMr ? 'नियम' : 'Policies'}
            </Link>
            <Link href="/contact" className="hover:text-[#D97706] transition-colors">
              {isMr ? 'संपर्क' : 'Contact Us'}
            </Link>
            <Link
              href="/account"
              className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-sm cursor-pointer"
            >
              <UserRound size={14} className="stroke-[2.2]" />
              <span>{isMr ? 'खाते' : 'Account'}</span>
            </Link>
          </nav>
          <LanguageToggle variant="light" compact />
          {onMenu && (
            <button
              type="button"
              onClick={onMenu}
              aria-label={isMr ? 'मेनू उघडा' : 'Open menu'}
              className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
            >
              <Menu size={24} />
            </button>
          )}
        </div>
      </header>
      <BookingProgress currentStep={2} />
    </>
  )
}

function formatHumanSeatDate(dateStr: string) {
  if (!dateStr) return ''
  try {
    const parts = dateStr.split('-').map(Number)
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
      return dt.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    }
  } catch {}
  return dateStr
}

function BusSeatGraphic({
  seatId,
  isSelected,
  isOccupied,
  bookedGender,
  isLadiesOnly,
  isGenderBlocked,
}: {
  seatId?: string
  isSelected?: boolean
  isOccupied?: boolean
  bookedGender?: 'F' | 'M' | null
  isLadiesOnly?: boolean
  isGenderBlocked?: boolean
}) {
  const isLadiesOrFemale =
    !isSelected && ((isLadiesOnly && !isOccupied) || (isOccupied && bookedGender === 'F'))

  let bodyFill = '#FFFFFF'
  let bodyStroke = '#5A6474'
  let bolsterFill: string | null = null
  let bolsterStroke = '#5A6474'
  let armFill = '#FFFFFF'
  let armStroke = '#5A6474'
  let textFill = '#1E293B'
  let svgClass = 'hover:scale-105 transition-transform duration-100'

  if (isSelected) {
    bodyFill = '#F8B018'
    bodyStroke = '#0B0F19'
    bolsterStroke = '#B45309'
    armFill = '#F8B018'
    armStroke = '#0B0F19'
    textFill = '#0B0F19'
    svgClass = 'transition-transform duration-150'
  } else if (isLadiesOrFemale) {
    const isBookedFemale = Boolean(isOccupied && bookedGender === 'F')
    bodyFill = isBookedFemale ? '#FCE7F3' : '#FFFFFF'
    bodyStroke = '#5A6474'
    bolsterFill = '#E879F9'
    bolsterStroke = '#A855F7'
    armFill = '#E879F9'
    armStroke = '#A855F7'
    textFill = '#A855F7'
    svgClass = ''
  } else if (isOccupied) {
    bodyFill = '#D8DAE0'
    bodyStroke = '#5A6474'
    bolsterStroke = '#5A6474'
    armFill = '#D8DAE0'
    armStroke = '#5A6474'
    textFill = '#5A6474'
    svgClass = ''
  } else if (isGenderBlocked) {
    bodyFill = '#F1F5F9'
    bodyStroke = '#94A3B8'
    bolsterStroke = '#94A3B8'
    armFill = '#F1F5F9'
    armStroke = '#94A3B8'
    textFill = '#94A3B8'
    svgClass = 'opacity-40'
  }

  return (
    <svg width="38" height="38" viewBox="0 0 42 42" fill="none" className={svgClass}>
      <g className="flow-seat-chassis">
        {bolsterFill ? (
          <>
            <path
              d="M10 5C10 3.89543 10.8954 3 12 3H30C31.1046 3 32 3.89543 32 5V30H10V5Z"
              fill={bodyFill}
              stroke={bodyStroke}
              strokeWidth="1.6"
            />
            <rect
              x="10"
              y="30"
              width="22"
              height="9"
              fill={bolsterFill}
              stroke={bolsterStroke}
              strokeWidth="1.6"
            />
          </>
        ) : (
          <>
            <path
              d="M10 5C10 3.89543 10.8954 3 12 3H30C31.1046 3 32 3.89543 32 5V37C32 38.1046 31.1046 39 30 39H12C10.8954 39 10 38.1046 10 37V5Z"
              fill={bodyFill}
              stroke={bodyStroke}
              strokeWidth={isSelected ? '1.8' : '1.6'}
            />
            <line
              x1="10"
              y1="30"
              x2="32"
              y2="30"
              stroke={bolsterStroke}
              strokeWidth={isSelected ? '1.8' : '1.6'}
            />
          </>
        )}
        <rect
          x="5"
          y="14"
          width="6"
          height="24"
          rx="2"
          fill={armFill}
          stroke={armStroke}
          strokeWidth={isSelected ? '1.8' : '1.6'}
        />
        <rect
          x="31"
          y="14"
          width="6"
          height="24"
          rx="2"
          fill={armFill}
          stroke={armStroke}
          strokeWidth={isSelected ? '1.8' : '1.6'}
        />
      </g>
      {seatId && (
        <text
          x="21"
          y="17"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="10"
          fontFamily="ui-monospace, monospace"
          fontWeight="900"
          fill={textFill}
          className="flow-seat-label"
        >
          {seatId}
        </text>
      )}
    </svg>
  )
}

export default function SeatsPage() {
  const router = useRouter()
  const { isMr } = useUserLanguage()
  const rawStore = useBookingStore()
  const {
    toggleFamily,
    acceptAdjacent,
    setAcceptAdjacent,
    assignSeat,
    clearSeat,
    startHold,
    setHold,
    setJourney,
  } = rawStore

  const [mounted, setMounted] = useState(false)
  const [hydratedPax, setHydratedPax] = useState<Passenger[]>(rawStore.passengers)
  const [hydratedCount, setHydratedCount] = useState<number>(rawStore.passengerCount)
  const [hydratedFamily, setHydratedFamily] = useState<boolean>(rawStore.family)
  const [hydratedJourney, setHydratedJourney] = useState(rawStore.journey)
  const [hydratedExpiresAt, setHydratedExpiresAt] = useState(rawStore.holdExpiresAt)

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.setAttribute('data-effect-ran', 'true')
    }
    setMounted(true)
    const current = useBookingStore.getState()
    setHydratedPax(current.passengers)
    setHydratedCount(current.passengerCount)
    setHydratedFamily(current.family)
    setHydratedJourney(current.journey)
    setHydratedExpiresAt(current.holdExpiresAt)

    const unsub = useBookingStore.subscribe((state) => {
      setHydratedPax(state.passengers)
      setHydratedCount(state.passengerCount)
      setHydratedFamily(state.family)
      setHydratedJourney(state.journey)
      setHydratedExpiresAt(state.holdExpiresAt)
    })
    return unsub
  }, [])

  const passengers = mounted ? hydratedPax : rawStore.passengers
  const passengerCount = mounted ? hydratedCount : rawStore.passengerCount
  const family = mounted ? hydratedFamily : rawStore.family
  const journey = mounted ? hydratedJourney : rawStore.journey
  const storeHoldExpiresAt = mounted ? hydratedExpiresAt : rawStore.holdExpiresAt

  const [localFamily, setLocalFamily] = useState(family)
  useEffect(() => {
    setLocalFamily(family)
  }, [family])

  const effectiveFamily = family || localFamily

  const [holding, setHolding] = useState(false)
  const [loadingPublicMap, setLoadingPublicMap] = useState(true)
  const [error, setError] = useState('')
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [activePassengerId, setActivePassengerId] = useState<string>(passengers[0]?.id || '')

  // Public seat map from Firestore seat_public collection
  const [publicDoc, setPublicDoc] = useState<SeatPublicDoc>({
    taken: {},
    held: {},
    blocked: [],
    departureAt: 0,
    v: 1,
    updatedAt: '',
  })

  // Suggestion state
  const [dismissedSuggestion, setDismissedSuggestion] = useState(false)
  const prevSuggestedSeatsRef = useRef<string[]>([])

  // Hold Timer state
  const [holdTimerSeconds, setHoldTimerSeconds] = useState<number | null>(null)
  const [myHeldSeatIds, setMyHeldSeatIds] = useState<string[]>(() => {
    const raw = rawStore.selected || []
    const paxSeats = (rawStore.passengers || []).map((p) => p.seatId).filter(Boolean) as string[]
    return Array.from(new Set([...raw, ...paxSeats]))
  })
  const [sheet, setSheet] = useState(false)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [userName, setUserName] = useState('')
  const [userPhone, setUserPhone] = useState('')

  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      setCurrentUser(user)
      if (user && !user.isAnonymous) {
        try {
          const { profile } = await fetchCurrentProfile()
          if (profile?.name) setUserName(profile.name)
          if (profile?.mobile) setUserPhone(profile.mobile)
        } catch {}
      }
    })
    return () => unsub()
  }, [])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setUserPhone('')
    setSheet(false)
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      ;(window as any).__BOOKING_STORE__ = useBookingStore
    }
  }, [])

  const activePassenger =
    passengers.find((p) => p.id === activePassengerId) ??
    passengers.find((p) => !p.seatId) ??
    passengers[0]

  const activeGender: Gender = activePassenger?.gender === 'woman' ? 'F' : 'M'

  const selectedSeats = passengers.flatMap((p) => (p.seatId ? [p.seatId] : []))

  const searchParamsRef = useRef<{ route: string; date: string; tripId: string }>({
    route: 'AHM_PUN',
    date: todayIST(),
    tripId: 'AHM_PUN_0600',
  })

  const [selectedTemplateOverride, setSelectedTemplateOverride] = useState<BusTemplateId | null>(null)

  const busTemplate = useMemo(() => {
    if (selectedTemplateOverride && selectedTemplateOverride in BUS_TEMPLATES) {
      return BUS_TEMPLATES[selectedTemplateOverride]
    }
    let paramTemplate: string | null = null
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search)
      paramTemplate = sp.get('template') || sp.get('templateId') || sp.get('bus')
    }
    if (paramTemplate && paramTemplate in BUS_TEMPLATES) {
      return BUS_TEMPLATES[paramTemplate as BusTemplateId]
    }
    return getTemplateForBus(
      journey.busName || journey.busId || journey.tripId || searchParamsRef.current.tripId
    )
  }, [selectedTemplateOverride, journey.busName, journey.busId, journey.tripId])

  // 1. Initial metadata fetch & Firestore Realtime Subscription (onSnapshot on seat_public)
  const routeProp = journey.routeId || 'AHM_PUN'
  const dateProp = journey.date || todayIST()
  const tripIdProp = journey.tripId || 'AHM_PUN_0600'

  useEffect(() => {
    let route = routeProp
    let date = dateProp
    let tripId = tripIdProp

    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search)
      route = searchParams.get('route') || routeProp || 'AHM_PUN'
      date = searchParams.get('date') || dateProp || todayIST()
      tripId = searchParams.get('tripId') || tripIdProp || 'AHM_PUN_0600'
    }

    searchParamsRef.current = { route, date, tripId }

    let active = true
    let unsubscribeFn: (() => void) | null = null
    let pollInterval: NodeJS.Timeout | null = null

    const fetchFreshSeatsSnapshot = async () => {
      if (!active) return
      try {
        const headers = await getApiAuthHeaders()
        const currentGrp = rawStore.grp ? `&grp=${encodeURIComponent(rawStore.grp)}` : ''
        const res = await fetch(
          `/api/seats?route=${encodeURIComponent(route)}&date=${encodeURIComponent(date)}&tripId=${encodeURIComponent(tripId)}${currentGrp}`,
          { headers, cache: 'no-store' }
        )
        if (!res.ok) return
        const data = await res.json()
        if (active && data?.publicMap) {
          setPublicDoc(data.publicMap)
          if (Array.isArray(data.myHeldSeats)) {
            setMyHeldSeatIds(data.myHeldSeats)
          }
          setLoadingPublicMap(false)
        }
      } catch {
        // ignore transient background poll failure
      }
    }

    // Always keep lightweight background polling active alongside onSnapshot + RTDB
    // so new phone accounts / mobile networks never miss live seat changes
    const startLivePolling = () => {
      if (pollInterval) return
      pollInterval = setInterval(() => {
        void fetchFreshSeatsSnapshot()
      }, 3500)
    }

    // Fetch trip metadata from /api/seats
    async function loadTripMeta() {
      try {
        const headers = await getApiAuthHeaders()
        const currentGrp = rawStore.grp ? `&grp=${encodeURIComponent(rawStore.grp)}` : ''
        const res = await fetch(
          `/api/seats?route=${encodeURIComponent(route)}&date=${encodeURIComponent(date)}&tripId=${encodeURIComponent(tripId)}${currentGrp}`,
          {
            headers,
            cache: 'no-store',
          }
        )
        if (!res.ok) return
        const data = await res.json()
        if (active && data) {
          setJourney({
            routeId: route,
            date,
            tripId,
            busName: data.busName && !data.busName.includes('Uday Express') ? data.busName : 'Uday Bus',
            departure: data.departureTime || '06:00',
            arrival: data.arrivalTime || '08:45',
            fare: data.fare || 200,
          })
          if (data.publicMap) {
            setPublicDoc(data.publicMap)
          }
          if (Array.isArray(data.myHeldSeats)) {
            setMyHeldSeatIds(data.myHeldSeats)
          }
        }
      } catch {
        // Safe catch for trip metadata
      } finally {
        if (active) setLoadingPublicMap(false)
      }
    }

    loadTripMeta()
    startLivePolling()

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void fetchFreshSeatsSnapshot()
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus)
      document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    }

    // Subscribe directly to seat_public/{tripId}_{date} with onSnapshot (cloud or live emulator)
    // If in offline / mock dev mode, rely purely on internal /api/seats polling to avoid browser WebChannel errors
    const isOffline = isClientOfflineMode()
    if (!isOffline && tripId && date) {
      const docId = `${tripId}_${date}`
      try {
        const db = getClientDb()
        const seatPublicRef = doc(db, 'seat_public', docId)

        unsubscribeFn = onSnapshot(
          seatPublicRef,
          { includeMetadataChanges: false },
          (snapshot) => {
            if (active && snapshot.exists()) {
              const data = snapshot.data() as SeatPublicDoc
              setPublicDoc(data)
              setLoadingPublicMap(false)
            }
          },
          (_err) => {
            // Polling is already active as backup
          }
        )
      } catch {
        // Polling is already active as backup
      }
    }

    // 2. Realtime Database High-Frequency Seat Synchronization
    let rtdbUnsub: (() => void) | null = null
    try {
      rtdbUnsub = subscribeToTripSeats(tripId, (rtdbSeats) => {
        if (!active || !rtdbSeats) return
        setPublicDoc((prev) => {
          const updatedTaken = { ...prev.taken }
          const updatedHeld = { ...prev.held }
          const now = Date.now()

          for (const [sId, sData] of Object.entries(rtdbSeats)) {
            if (sData.status === 'booked') {
              const explicitGender = sData.gender
                ? sData.gender.startsWith('F') || sData.gender === 'woman'
                  ? 'F'
                  : 'M'
                : prev.taken?.[sId] || 'M'
              updatedTaken[sId] = prev.taken?.[sId] || explicitGender
              delete updatedHeld[sId]
            } else if (sData.status === 'held' && sData.holdUntil && sData.holdUntil > now) {
              if (!updatedTaken[sId]) {
                updatedHeld[sId] = {
                  gender: sData.gender?.startsWith('F') || sData.gender === 'woman' ? 'F' : 'M',
                  expiresAt: sData.holdUntil,
                }
              }
            } else if (sData.status === 'available') {
              delete updatedHeld[sId]
              delete updatedTaken[sId]
            }
          }

          return {
            ...prev,
            taken: updatedTaken,
            held: updatedHeld,
          }
        })
      })
    } catch {
      // Safe catch for RTDB subscription
    }

    // Suppress unhandled internal Firestore network/assertion errors (e.g. offline code=unavailable, ID: ca9)
    const handleGlobalError = (event: ErrorEvent) => {
      const msg = event?.message || ''
      if (
        msg.includes('Could not reach Cloud Firestore backend') ||
        msg.includes('code=unavailable') ||
        msg.includes('INTERNAL ASSERTION FAILED') ||
        msg.includes('ID: ca9') ||
        msg.includes('WatchChangeAggregator')
      ) {
        event.preventDefault()
        event.stopPropagation()
        startLivePolling()
      }
    }

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event?.reason?.message || String(event?.reason || '')
      if (
        reason.includes('Could not reach Cloud Firestore backend') ||
        reason.includes('code=unavailable') ||
        reason.includes('INTERNAL ASSERTION FAILED') ||
        reason.includes('ID: ca9') ||
        reason.includes('WatchChangeAggregator')
      ) {
        event.preventDefault()
        event.stopPropagation()
        startLivePolling()
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('error', handleGlobalError)
      window.addEventListener('unhandledrejection', handleUnhandledRejection)
    }

    return () => {
      active = false
      if (pollInterval) clearInterval(pollInterval)
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus)
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
        window.removeEventListener('error', handleGlobalError)
        window.removeEventListener('unhandledrejection', handleUnhandledRejection)
      }
      if (unsubscribeFn) {
        try {
          unsubscribeFn()
        } catch {
          // safe catch during fast unmount
        }
      }
      if (rtdbUnsub) {
        try {
          rtdbUnsub()
        } catch {
          // safe catch
        }
      }
    }
  }, [routeProp, dateProp, tripIdProp])

  // Convert publicDoc to normalized map for rules engine
  const normalizedSeatsMap = useMemo(() => {
    return normalizeSeats(publicDoc)
  }, [publicDoc])

  const departureTimestamp = publicDoc.departureAt || Date.now() + 24 * 3600 * 1000

  // 2. Compute dynamic seat suggestions from rules engine
  const suggestions = useMemo(() => {
    if (dismissedSuggestion || passengers.length === 0) return []
    const group = {
      family,
      pax: passengers.map((p) => ({
        gender: (p.gender === 'woman' ? 'F' : 'M') as Gender,
        age: Number(p.age) || 25,
        prefs: p.prefs,
      })),
    }
    return suggestSeats(normalizedSeatsMap, group, Date.now(), departureTimestamp)
  }, [normalizedSeatsMap, family, passengers, departureTimestamp, dismissedSuggestion])

  const topSuggestion: Suggestion | undefined = suggestions[0]

  // Track if a suggested seat gets taken meanwhile -> drop with toast
  useEffect(() => {
    if (topSuggestion && topSuggestion.seatIds.length > 0) {
      const currentIds = topSuggestion.seatIds
      if (prevSuggestedSeatsRef.current.length > 0) {
        const takenRecently = prevSuggestedSeatsRef.current.some(
          (sId) => normalizedSeatsMap[sId]?.state === 'CONFIRMED'
        )
        if (takenRecently) {
          showToast('A previously recommended seat was just taken by another passenger.')
        }
      }
      prevSuggestedSeatsRef.current = currentIds
    }
  }, [topSuggestion, normalizedSeatsMap])

  // 3. Hold countdown timer (5 minutes for seat selection)
  useEffect(() => {
    // If no hold active or hold expired, start a fresh 5-minute countdown for seat selection
    if (!storeHoldExpiresAt || storeHoldExpiresAt <= Date.now()) {
      startHold()
    }
  }, [storeHoldExpiresAt, startHold])

  useEffect(() => {
    const calcRemaining = () => {
      if (!storeHoldExpiresAt) return 300
      return Math.max(0, Math.floor((storeHoldExpiresAt - Date.now()) / 1000))
    }

    setHoldTimerSeconds(calcRemaining())

    const interval = setInterval(() => {
      const remaining = calcRemaining()
      setHoldTimerSeconds(remaining)
      if (remaining <= 0) {
        clearInterval(interval)
        setError('Seat hold expired. Please re-select your seats.')
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [storeHoldExpiresAt])

  const showToast = (msg: string) => {
    setToastMessage(msg)
    setTimeout(() => {
      setToastMessage(null)
    }, 4500)
  }

  // Handle seat click
  const chooseSeat = (seatId: string) => {
    // If seat is already assigned to a passenger in this booking, toggle/unassign it
    const existingAssignee = passengers.find((p) => p.seatId === seatId)
    if (existingAssignee) {
      clearSeat(existingAssignee.id)
      setActivePassengerId(existingAssignee.id)
      setError('')
      return
    }

    if (!activePassenger) return

    const now = Date.now()

    // Build effective map incorporating currently selected seats of other passengers
    const effectiveMap = { ...normalizedSeatsMap }
    for (const p of passengers) {
      if (p.seatId && p.id !== activePassenger.id) {
        effectiveMap[p.seatId] = {
          state: 'HELD',
          gender: (p.gender === 'woman' ? 'F' : 'M') as Gender,
          holdExpiresAt: now + 600000,
        }
      }
    }

    const entry = effectiveMap[seatId]

    // 1. Is seat taken or blocked?
    if (entry && (entry.state === 'CONFIRMED' || entry.state === 'BLOCKED')) {
      showToast(`Seat ${seatId} is already booked or reserved.`)
      return
    }
    if (entry && entry.state === 'HELD' && entry.holdExpiresAt && entry.holdExpiresAt > now) {
      const isMyHold =
        myHeldSeatIds.includes(seatId) ||
        passengers.some((p) => p.seatId === seatId) ||
        (rawStore.selected || []).includes(seatId)
      const otherPax = passengers.find((p) => p.seatId === seatId && p.id !== activePassenger.id)
      if (otherPax) {
        showToast(
          `Seat ${seatId} is already assigned to ${otherPax.name || 'another passenger in your booking'}.`
        )
        return
      }
      if (!isMyHold) {
        showToast(`Seat ${seatId} is currently held by another traveller.`)
        return
      }
    }

    // 2. Gender Neighbour Rule Enforcement: Male and Female must NEVER be neighbours
    const activeGender: Gender = activePassenger.gender === 'woman' ? 'F' : 'M'
    const adjSeats = busTemplate?.adjacentSeatsOf ? busTemplate.adjacentSeatsOf(seatId) : neighbours(seatId)

    for (const adj of adjSeats) {
      // 1. Check other co-passengers in this booking session first
      const coPax = passengers.find((p) => p.seatId === adj && p.id !== activePassenger.id)
      if (coPax) {
        // When travelling with family or consent given, male and female members of the SAME booking CAN sit adjacent
        if (!effectiveFamily && !acceptAdjacent) {
          const coGender: Gender = coPax.gender === 'woman' ? 'F' : 'M'
          if (coGender !== activeGender) {
            showToast(
              `Seat ${seatId} cannot be selected: Adjacent to Seat ${adj} assigned to ${
                coPax.name || 'a passenger'
              } (${coGender === 'F' ? 'Female' : 'Male'}). Male and female travellers cannot sit next to each other.`
            )
            return
          }
        }
        // With Family active or consent given: Co-passengers can flexibly sit together!
        continue
      }

      // 2. Check existing confirmed or held seats of unrelated strangers on the bus
      const strangerAdjGender = getActiveSeatGender(normalizedSeatsMap[adj], now)
      if (strangerAdjGender && strangerAdjGender !== activeGender) {
        showToast(
          `Seat ${seatId} cannot be selected: Adjacent to Seat ${adj} (booked by an unrelated ${
            strangerAdjGender === 'F' ? 'female' : 'male'
          } traveller). Male and female passengers cannot sit next to each other.`
        )
        return
      }
    }

    // 3. Strict 3-Seat Bench Gender Rule: For seats 3, 4, 5 in any row,
    // if one seat is for female/male, all other seats in that 3-seat bench must be the same gender.
    if (isThreeSeatSide(seatId)) {
      const bench = threeSeatBenchOf(seatId)
      for (const bSeat of bench) {
        if (bSeat !== seatId) {
          // Check co-passengers in booking
          const coPax = passengers.find((p) => p.seatId === bSeat && p.id !== activePassenger.id)
          if (coPax && !effectiveFamily && !acceptAdjacent) {
            const coGender: Gender = coPax.gender === 'woman' ? 'F' : 'M'
            if (coGender !== activeGender) {
              showToast(
                `Seat ${seatId} cannot be selected: In the 3-seat row (${bench.join(', ')}), all seats must be reserved for the same gender (${activeGender === 'F' ? 'all female' : 'all male'}).`
              )
              return
            }
          }

          // Check existing passengers on bus
          const strangerBenchGender = getActiveSeatGender(normalizedSeatsMap[bSeat], now)
          if (strangerBenchGender && strangerBenchGender !== activeGender) {
            showToast(
              `Seat ${seatId} cannot be selected: In the 3-seat row (${bench.join(', ')}), Seat ${bSeat} is reserved for a ${strangerBenchGender === 'F' ? 'female' : 'male'} passenger. All seats in this 3-seat row must be the same gender.`
            )
            return
          }
        }
      }
    }

    // Assign seat to active passenger
    assignSeat(activePassenger.id, seatId)
    setError('')

    // Auto-advance to next passenger without seat, or cycle to next passenger if multiple passengers
    const nextPassenger = passengers.find(
      (p) => p.id !== activePassenger.id && !p.seatId
    )
    if (nextPassenger) {
      setActivePassengerId(nextPassenger.id)
    } else if (passengers.length > 1) {
      const curIdx = passengers.findIndex((p) => p.id === activePassenger.id)
      const nextIdx = (curIdx + 1) % passengers.length
      if (passengers[nextIdx]) {
        setActivePassengerId(passengers[nextIdx].id)
      }
    }
  }

  // Apply specific suggestion in one click
  const applySpecificSuggestion = (sug: Suggestion) => {
    if (!sug || sug.seatIds.length !== passengers.length) return
    sug.seatIds.forEach((sId, idx) => {
      const p = passengers[idx]
      if (p) {
        assignSeat(p.id, sId)
      }
    })
    setDismissedSuggestion(true)
    showToast(`Recommended seats (${sug.seatIds.join(', ')}) applied!`)
  }

  // Apply top suggestion in one click
  const applySuggestion = () => {
    if (topSuggestion) {
      applySpecificSuggestion(topSuggestion)
    }
  }

  // Automatically find and assign contiguous neighbour seats for family members (male and female)
  const autoAssignFamilySeats = (
    customPassengers = passengers,
    customMap = normalizedSeatsMap,
    notify = false
  ) => {
    if (customPassengers.length < 2) return false
    const now = Date.now()
    const nPax = customPassengers.length

    // Function to check if a candidate block of seat IDs is completely free and gender safe against strangers
    const isValidFamilyBlock = (candidateSeats: string[]) => {
      if (candidateSeats.length !== nPax) return false
      // 1. All seats must be free or held/selected by this booking
      for (const s of candidateSeats) {
        const state = customMap[s]
        if (state && (state.state === 'CONFIRMED' || state.state === 'BLOCKED')) return false
        if (state && state.state === 'HELD' && state.holdExpiresAt && state.holdExpiresAt > now) {
          if (!myHeldSeatIds.includes(s) && !customPassengers.some((p) => p.seatId === s)) return false
        }
      }

      // 2. Strict gender protection against unrelated passengers on the bus
      for (let i = 0; i < nPax; i++) {
        const sId = candidateSeats[i]
        const p = customPassengers[i]
        if (!p || !sId) continue
        const pGender: Gender = p.gender === 'woman' ? 'F' : 'M'
        const adjSeats = busTemplate?.adjacentSeatsOf ? busTemplate.adjacentSeatsOf(sId) : neighbours(sId)

        for (const adj of adjSeats) {
          // Co-passengers in this candidate group are exempt from stranger gender block!
          if (candidateSeats.includes(adj)) continue

          // Exclude seats previously held by co-passengers in this booking from stranger check
          if (customPassengers.some((cp) => cp.seatId === adj)) continue

          // Unrelated stranger on the bus must NOT be opposite gender
          const strangerGender = getActiveSeatGender(customMap[adj], now)
          if (strangerGender && strangerGender !== pGender) {
            return false // Adjacent to stranger of opposite gender
          }
        }
      }

      return true
    }

    const rows = ['B', 'A', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']
    let chosenBlock: string[] | null = null

    if (nPax === 2) {
      // Priority 1: Left 2-seat window/aisle side-by-side pair (e.g. B1 & B2, A1 & A2)
      for (const r of rows) {
        const pair = [`${r}1`, `${r}2`]
        if (isValidFamilyBlock(pair)) {
          chosenBlock = pair
          break
        }
      }
      // Priority 2: Right side adjacent pairs (e.g. B4 & B5, or B3 & B4)
      if (!chosenBlock) {
        for (const r of rows) {
          const pairRight = [`${r}4`, `${r}5`]
          if (isValidFamilyBlock(pairRight)) {
            chosenBlock = pairRight
            break
          }
          const pairMid = [`${r}3`, `${r}4`]
          if (isValidFamilyBlock(pairMid)) {
            chosenBlock = pairMid
            break
          }
        }
      }
      // Priority 3: Across aisle (e.g. B2 & B3)
      if (!chosenBlock) {
        for (const r of rows) {
          const pairAisle = [`${r}2`, `${r}3`]
          if (isValidFamilyBlock(pairAisle)) {
            chosenBlock = pairAisle
            break
          }
        }
      }
    } else if (nPax === 3) {
      // Priority 1: Right 3-seat block (3, 4, 5 in same row: e.g. B3, B4, B5)
      for (const r of rows) {
        const trio = [`${r}3`, `${r}4`, `${r}5`]
        if (isValidFamilyBlock(trio)) {
          chosenBlock = trio
          break
        }
      }
      // Priority 2: Left pair + aisle (e.g. B1, B2, B3)
      if (!chosenBlock) {
        for (const r of rows) {
          const trio = [`${r}1`, `${r}2`, `${r}3`]
          if (isValidFamilyBlock(trio)) {
            chosenBlock = trio
            break
          }
        }
      }
    } else if (nPax === 4) {
      for (let i = 0; i < rows.length - 1; i++) {
        const r1 = rows[i]
        const r2 = rows[i + 1]
        const quad = [`${r1}1`, `${r1}2`, `${r2}1`, `${r2}2`]
        if (isValidFamilyBlock(quad)) {
          chosenBlock = quad
          break
        }
      }
    } else if (nPax === 5) {
      for (const r of rows) {
        const quint = [`${r}1`, `${r}2`, `${r}3`, `${r}4`, `${r}5`]
        if (isValidFamilyBlock(quint)) {
          chosenBlock = quint
          break
        }
      }
    } else if (nPax === 6) {
      for (let i = 0; i < rows.length - 1; i++) {
        const r1 = rows[i]
        const r2 = rows[i + 1]
        const six = [`${r1}3`, `${r1}4`, `${r1}5`, `${r2}3`, `${r2}4`, `${r2}5`]
        if (isValidFamilyBlock(six)) {
          chosenBlock = six
          break
        }
      }
    }

    // Fallback: topSuggestion from rules engine
    if (!chosenBlock && topSuggestion && topSuggestion.seatIds.length === nPax) {
      if (isValidFamilyBlock(topSuggestion.seatIds)) {
        chosenBlock = topSuggestion.seatIds
      }
    }

    if (chosenBlock && chosenBlock.length === nPax) {
      chosenBlock.forEach((sId, idx) => {
        const p = customPassengers[idx]
        if (p) {
          assignSeat(p.id, sId)
        }
      })
      setActivePassengerId(customPassengers[0]?.id || '')
      setError('')
      if (notify) {
        showToast(
          `Adjacent neighbour seats (${chosenBlock.join(
            ', '
          )}) automatically selected for your group!`
        )
      }
      return true
    }
    return false
  }

  const handleToggleFamily = () => {
    const nextVal = !effectiveFamily
    toggleFamily()
    setLocalFamily(nextVal)

    if (nextVal) {
      const ok = autoAssignFamilySeats(passengers, normalizedSeatsMap, true)
      if (!ok) {
        showToast('With Family active: You can select adjacent neighbour seats together.')
      }
    } else {
      showToast('Family mode turned off.')
    }
  }

  // Auto-assign family neighbour seats on initial mount or when family mode is active and unassigned
  const autoAssignedPaxKeyRef = useRef('')
  useEffect(() => {
    if (effectiveFamily && passengers.length >= 2) {
      const hasUnassigned = passengers.some((p) => !p.seatId)
      const currentPaxKey = passengers.map((p) => p.id).join(',')
      if (hasUnassigned && autoAssignedPaxKeyRef.current !== currentPaxKey) {
        const assigned = autoAssignFamilySeats(passengers, normalizedSeatsMap, false)
        if (assigned) {
          autoAssignedPaxKeyRef.current = currentPaxKey
        }
      }
    }
  }, [effectiveFamily, passengers, normalizedSeatsMap])

  // Continue to Review & Hold seats
  const continueToReview = async () => {
    if (selectedSeats.length !== passengerCount) {
      return setError(
        `Select ${passengerCount} seat${passengerCount === 1 ? '' : 's'} to continue.`
      )
    }

    // Enforce that NO assigned seats in the booking violate the neighbour gender rule
    for (const p of passengers) {
      if (!p.seatId) continue
      const pGender: Gender = p.gender === 'woman' ? 'F' : 'M'
      const adjSeats = busTemplate?.adjacentSeatsOf ? busTemplate.adjacentSeatsOf(p.seatId) : neighbours(p.seatId)
      for (const adj of adjSeats) {
        const busAdjGender = getActiveSeatGender(normalizedSeatsMap[adj], Date.now())
        if (busAdjGender && busAdjGender !== pGender) {
          return setError(
            `Seat ${p.seatId} (${p.name || 'Passenger'}) is adjacent to Seat ${adj} (${
              busAdjGender === 'F' ? 'Female' : 'Male'
            }). Male and female passengers cannot sit next to each other.`
          )
        }
        if (!effectiveFamily && !acceptAdjacent) {
          const coPax = passengers.find((o) => o.seatId === adj && o.id !== p.id)
          if (coPax) {
            const coGender: Gender = coPax.gender === 'woman' ? 'F' : 'M'
            if (coGender !== pGender) {
              return setError(
                `Seats ${p.seatId} and ${adj} are adjacent, but assigned to different genders (${
                  p.name || 'P1'
                } and ${coPax.name || 'P2'}). Opposite genders cannot sit next to each other.`
              )
            }
          }
        }
      }
    }

    const currentRoute = searchParamsRef.current.route || journey.routeId || 'AHM_PUN'
    const currentDate = searchParamsRef.current.date || journey.date || todayIST()
    const currentTripId = searchParamsRef.current.tripId || journey.tripId || 'AHM_PUN_0600'

    try {
      setHolding(true)
      setError('')
      const headers = await getApiAuthHeaders()

      const payload = {
        routeId: currentRoute,
        date: currentDate,
        tripId: currentTripId,
        grp: undefined, // Always initiate a fresh, secure hold group for this seat hold
        family: effectiveFamily,
        acceptAdjacent,
        passengers: passengers.map((p) => ({
          seatId: p.seatId || '',
          gender: p.gender === 'woman' ? 'F' : 'M',
          age: Number(p.age) || 25,
        })),
      }

      const res = await fetch('/api/seats/hold', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      })

      const data = await res.json()

      if (!res.ok) {
        // Handle conflict with fresh map
        if (data.error?.details?.freshMap) {
          setPublicDoc(data.error.details.freshMap)
        }
        throw new Error(data.error?.message || 'Seat just taken, please re-pick.')
      }

      if (Array.isArray(data.seatIds)) {
        setMyHeldSeatIds(data.seatIds)
      }
      setHold(data.grp, data.holdToken, data.holdExpiresAt)
      setJourney({
        routeId: currentRoute,
        date: currentDate,
        tripId: currentTripId,
        busName: data.busName || journey.busName || 'Uday Bus',
        fare: data.perSeatPaise ? Math.round(data.perSeatPaise / 100) : journey.fare || 200,
      })
      startHold()
      router.push(
        `/booking/summary?route=${encodeURIComponent(currentRoute)}&date=${encodeURIComponent(
          currentDate
        )}&tripId=${encodeURIComponent(currentTripId)}`
      )
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to hold seats'
      let msg = rawMsg
      if (
        rawMsg.includes('configuration-not-found') ||
        rawMsg.includes('CONFIGURATION_NOT_FOUND') ||
        rawMsg.includes('auth/')
      ) {
        msg = 'Connection warning: Please try proceeding or refreshing the page.'
      }
      setError(msg)
    } finally {
      setHolding(false)
    }
  }

  // Render individual seat button
  const renderSeatButton = (seatId: string) => {
    const isSelected = selectedSeats.includes(seatId)
    const assignedPassenger = passengers.find((p) => p.seatId === seatId)
    const now = Date.now()

    // Build effective map for active passenger incorporating other chosen seats
    const effectiveMap = { ...normalizedSeatsMap }
    for (const p of passengers) {
      if (p.seatId && p.id !== activePassenger?.id) {
        effectiveMap[p.seatId] = {
          state: 'HELD',
          gender: (p.gender === 'woman' ? 'F' : 'M') as Gender,
          holdExpiresAt: now + 600000,
        }
      }
    }

    const entry = effectiveMap[seatId]
    const isMyHold =
      myHeldSeatIds.includes(seatId) ||
      passengers.some((p) => p.seatId === seatId) ||
      (rawStore.selected || []).includes(seatId)
    const isOccupied =
      entry &&
      (entry.state === 'CONFIRMED' ||
        entry.state === 'BLOCKED' ||
        (entry.state === 'HELD' &&
          entry.holdExpiresAt &&
          entry.holdExpiresAt > now &&
          !isMyHold &&
          !passengers.some((p) => p.seatId === seatId && p.id === activePassenger?.id)))

    // Gender of booked seat if occupied
    let bookedGender: 'F' | 'M' | null = null
    if (isOccupied) {
      const rawG = (entry as any)?.gender || publicDoc.taken?.[seatId] || publicDoc.held?.[seatId]?.gender
      if (rawG) {
        bookedGender = rawG === 'F' || rawG === 'female' || rawG === 'woman' ? 'F' : 'M'
      }
    }

    // Check neighbour genders for active passenger
    // 3-Seat Bench Rule: On columns 3, 4, 5 (the 3-seat bench), if ANY seat on that bench is occupied
    // or selected by male/female, ALL other seats on that bench share that gender restriction.
    const adjSeats = isThreeSeatSide(seatId)
      ? threeSeatBenchOf(seatId).filter((s) => s !== seatId)
      : busTemplate?.adjacentSeatsOf
      ? busTemplate.adjacentSeatsOf(seatId)
      : neighbours(seatId)
    let hasFemaleNeighbour = false
    let hasMaleNeighbour = false

    for (const adj of adjSeats) {
      const pOnSeat = passengers.find((p) => p.seatId === adj)
      if (pOnSeat) {
        // Co-passenger neighbour check: only enforce opposite gender block when NOT travelling with family
        if (!effectiveFamily && !acceptAdjacent) {
          const g = (pOnSeat.gender || '').toLowerCase()
          if (g.startsWith('w') || g.startsWith('f')) hasFemaleNeighbour = true
          if (g.startsWith('m')) hasMaleNeighbour = true
        }
        // If family mode is active or consent given, co-passengers do NOT trigger gender-block for each other!
        continue
      }

      // Unrelated stranger on the bus
      const strangerG = getActiveSeatGender(normalizedSeatsMap[adj], now)
      if (strangerG === 'F') hasFemaleNeighbour = true
      if (strangerG === 'M') hasMaleNeighbour = true
    }

    const activeG = (activePassenger?.gender || '').toLowerCase()
    const activeGender: Gender = activeG.startsWith('w') || activeG.startsWith('f') ? 'F' : 'M'
    const isGenderBlocked =
      !isOccupied &&
      !isSelected &&
      ((activeGender === 'M' && hasFemaleNeighbour) || (activeGender === 'F' && hasMaleNeighbour))

    const isLadiesOnly = !isOccupied && !isSelected && hasFemaleNeighbour && !hasMaleNeighbour

    const isSuggested =
      topSuggestion && !dismissedSuggestion && topSuggestion.seatIds.includes(seatId) && !isGenderBlocked

    // Classes
    const classes = [
      'flow-seat',
      isSelected ? 'is-selected' : '',
      isOccupied ? 'taken booked is-booked' : '',
      isOccupied && bookedGender === 'F' ? 'booked-female' : '',
      isOccupied && bookedGender === 'M' ? 'booked-male' : '',
      !isOccupied && !isSelected && isLadiesOnly ? 'ladies-reserved' : '',
      !isOccupied && !isSelected && isGenderBlocked ? 'gender-blocked' : '',
      !isOccupied && !isSelected && !isGenderBlocked ? 'available' : '',
      isSuggested && !isSelected ? 'suggested' : '',
    ]
      .filter(Boolean)
      .join(' ')

    let titleLabel = `Seat ${seatId}`
    if (isSelected) {
      titleLabel = `Seat ${seatId} - Selected for ${assignedPassenger?.name || 'passenger'}`
    } else if (isOccupied) {
      titleLabel = `Seat ${seatId} - Booked ${
        bookedGender === 'F' ? '(Female)' : bookedGender === 'M' ? '(Male)' : ''
      } [Unavailable]`
    } else if (isGenderBlocked) {
      titleLabel = `Seat ${seatId} - Reserved for ${
        activeGender === 'M' ? 'Female' : 'Male'
      } travellers (Opposite gender sitting adjacent)`
    } else if (isLadiesOnly) {
      titleLabel = `Seat ${seatId} - Ladies Seat (Adjacent to Female traveller)`
    } else {
      titleLabel = `Seat ${seatId} - Available`
    }

    return (
      <button
        key={seatId}
        type="button"
        data-seat-id={seatId}
        disabled={Boolean(isOccupied || isGenderBlocked)}
        className={classes}
        onClick={() => chooseSeat(seatId)}
        aria-label={titleLabel}
        title={titleLabel}
        aria-pressed={isSelected}
      >
        <BusSeatGraphic
          seatId={seatId}
          isSelected={isSelected}
          isOccupied={Boolean(isOccupied)}
          bookedGender={bookedGender}
          isLadiesOnly={Boolean(isLadiesOnly)}
          isGenderBlocked={Boolean(isGenderBlocked)}
        />
      </button>
    )
  }

  return (
    <main className="account-page seats-flow">
      <BookingHeader onMenu={() => setSheet((prev) => !prev)} />

      {/* Cityscape Hero Banner with CHOOSE YOUR JOURNEY matching Availability Page */}
      <section className="seats-hero availability-hero relative" aria-label={isMr ? 'सीट निवड' : 'Seat Selection Hero'}>
        <div className="seats-hero-overlay availability-hero-overlay" />
        <div className="availability-hero-copy">
          {isMr ? (
            <h1>
              तुमची सीट
              <br />
              <span>निवडा.</span>
            </h1>
          ) : (
            <h1>
              CHOOSE YOUR
              <br />
              <span>JOURNEY.</span>
            </h1>
          )}
        </div>

        {/* Hold Timer Pill positioned cleanly in the hero banner without displacing h1 */}
        <div className="absolute right-4 sm:right-6 top-6 sm:top-8 z-10 inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-gray-950 bg-[#F8B018] px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full shadow-[0_2px_12px_rgba(0,0,0,0.45)] border border-yellow-300 shrink-0">
          <Clock size={14} className="text-gray-950 stroke-[2.5]" />
          <span>
            {isMr ? 'सीट राखून ठेवण्याची वेळ: ' : 'Hold expires in '}
            {Math.floor((holdTimerSeconds ?? 300) / 60)}:
            {((holdTimerSeconds ?? 300) % 60).toString().padStart(2, '0')}
          </span>
        </div>
      </section>

      <section className="booking-shell">

        {/* Suggestion Banner — Yellow-Orange (Amber) Theme */}
        {topSuggestion && !dismissedSuggestion && (
          <aside className="mb-4 p-4 sm:p-4.5 bg-gradient-to-br from-amber-50/98 via-amber-50/92 to-orange-50/80 border-2 border-[#F8B018]/60 rounded-2xl shadow-md shadow-amber-950/5 transition-all animate-in fade-in slide-in-from-top-2 duration-300">
            {/* Top Row: Icon + Title + Recommended Badge + Dismiss Button */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#F8B018]/25 border border-[#F8B018]/50 flex items-center justify-center text-amber-950 flex-shrink-0 shadow-2xs">
                  <Sparkles size={17} className="text-[#B45309]" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="text-xs sm:text-sm font-extrabold text-amber-950 block">
                      {isMr ? 'तुमच्यासाठी योग्य सीटची सूचना' : 'Recommended Seating Option'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Close Button at Top-Right with clear space */}
              <button
                type="button"
                onClick={() => setDismissedSuggestion(true)}
                className="p-1.5 -mr-1 -mt-1 text-amber-800/70 hover:text-amber-950 hover:bg-amber-200/50 rounded-lg transition-colors cursor-pointer shrink-0"
                aria-label={isMr ? 'सूचना बंद करा' : 'Dismiss suggestion'}
                title={isMr ? 'सूचना बंद करा' : 'Dismiss suggestion'}
              >
                <X size={16} />
              </button>
            </div>

            {/* Single Top Suggestion Card */}
            <div className="mt-3.5 grid grid-cols-1 gap-2.5">
              {suggestions.slice(0, 1).map((sug) => {
                return (
                  <div
                    key={sug.seatIds.join('-')}
                    className="p-3.5 rounded-xl border bg-amber-100/70 border-amber-400/90 shadow-2xs ring-1 ring-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-amber-950">
                          {isMr ? 'उत्तम निवड' : 'Top Pick'}
                        </span>
                        <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-950 bg-[#F8B018] px-1.5 py-0.5 rounded-full shadow-2xs">
                          {isMr ? 'शिफारस केलेली' : 'Recommended'}
                        </span>
                      </div>
                      <strong className="text-sm sm:text-base font-black text-amber-950 block">
                        {isMr ? `सीट ${sug.seatIds.join(', ')}` : `${sug.seatIds.length > 1 ? 'Seats' : 'Seat'} ${sug.seatIds.join(', ')}`}
                      </strong>
                      <p className="text-[11px] font-medium text-amber-900/85 mt-0.5 leading-snug">
                        {sug.reason === 'NEXT_TO_SAME_GENDER' && (isMr ? 'जवळच्या सीटवर तुमच्याच गटातील प्रवासी आहेत' : 'Seated directly next to same-gender passengers')}
                        {sug.reason === 'FAMILY_BLOCK' && (isMr ? 'कुटुंबासाठी सोयीस्कर आणि सुरक्षित आसन व्यवस्था' : 'Aisle-split / gender-safe bench')}
                        {sug.reason === 'SAME_ZONE' && (isMr ? 'बसमध्ये एकाच रांगेत जवळजवळ सीट' : 'Seated together in coach zone')}
                        {sug.reason === 'FRESH_ZONE' && (isMr ? 'मोकळी आणि पसंतीनुसार आरामदायी सीट' : 'Fresh open zone matching preferences')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => applySpecificSuggestion(sug)}
                      className="py-2.5 px-4 text-xs font-black rounded-lg shadow-2xs transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 border bg-gradient-to-r from-amber-500 via-[#F8B018] to-orange-500 hover:from-amber-600 hover:to-orange-600 text-gray-950 border-amber-300 shrink-0"
                    >
                      <Sparkles size={13} className="text-gray-950" />
                      <span>{isMr ? `ही सीट निवडा (${sug.seatIds.join(', ')})` : `Use suggestion (${sug.seatIds.join(', ')})`}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          </aside>
        )}

        <section className="profile-card flow-seat-card">
          {/* Passenger Chip Bar */}
          <div className="flow-passengers">
            <div className="flow-passengers-title">
              <h2>{isMr ? 'सक्रिय प्रवासी' : 'Active Passenger'}</h2>
              <span>
                {isMr ? `${passengerCount} पैकी ${selectedSeats.length} सीट निवडल्या` : `${selectedSeats.length} of ${passengerCount} seats selected`}
              </span>
            </div>

            <div className="flow-passenger-list">
              {passengers.map((passenger, index) => {
                const isActive = activePassenger?.id === passenger.id
                const isFem =
                  (passenger.gender || '').toLowerCase().startsWith('w') ||
                  (passenger.gender || '').toLowerCase().startsWith('f')
                const genderLabel = isMr ? (isFem ? 'स्त्री' : 'पु.') : (isFem ? 'F' : 'M')
                return (
                  <button
                    key={passenger.id}
                    type="button"
                    className={`flow-passenger-option ${isActive ? 'active' : ''}`}
                    onClick={() => setActivePassengerId(passenger.id)}
                    aria-pressed={isActive}
                  >
                    <span>
                      {passenger.name || (isMr ? `प्रवासी ${index + 1}` : `Passenger ${index + 1}`)}{' '}
                      <span
                        className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                          isFem ? 'bg-pink-100 text-pink-700' : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {genderLabel}
                      </span>
                    </span>
                    <strong>
                      {passenger.seatId
                        ? (isMr ? `सीट ${passenger.seatId}` : `Seat ${passenger.seatId}`)
                        : (isMr ? 'सीट निवडा' : 'Choose seat')}
                    </strong>
                  </button>
                )
              })}
            </div>

            <div className="flow-assignment-hint flex items-center justify-between flex-wrap gap-2 text-xs">
              {activePassenger ? (
                <div className="flex items-center gap-2 flex-wrap w-full justify-between">
                  <span>
                    {isMr ? (
                      <>
                        <b>{activePassenger.name || 'प्रवाशा'}</b> साठी खालील नकाशातून सीट निवडा
                      </>
                    ) : (
                      <>
                        Select seat for <b>{activePassenger.name || 'Passenger'}</b>
                      </>
                    )}
                  </span>
                </div>
              ) : (
                <span>{isMr ? 'सीट देण्यासाठी वरच्या प्रवाशाच्या नावावर क्लिक करा.' : 'Select a passenger chip above to assign their seat.'}</span>
              )}
            </div>
          </div>

          {loadingPublicMap && (
            <div className="flex items-center justify-center gap-1.5 text-xs text-amber-600 font-bold mb-3">
              <Loader2 size={12} className="animate-spin text-amber-600" />
              <span>{isMr ? 'सीट नकाशा अपडेट होत आहे...' : 'Syncing live seat map...'}</span>
            </div>
          )}

          {/* Reference coach: preserve the canonical seat IDs and live seat buttons. */}
          {busTemplate.id === 'BUS_55' ? (
            <div className="w-full overflow-x-auto py-4" role="group" aria-label={isMr ? 'बसची सीट निवडा' : 'Choose bus seats'}>
              <div className="relative mx-auto grid min-w-[920px] max-w-[1500px] gap-2 rounded-[48px] border-[5px] border-purple-800 bg-white px-5 py-4 shadow-lg"
                style={{ gridTemplateColumns: '76px repeat(11, minmax(0, 1fr))', gridTemplateRows: 'repeat(3, 48px) 30px repeat(2, 48px)' }}>
                <div aria-hidden="true" className="absolute -left-2 top-0 bottom-0 w-5 rounded-l-[40px] border-l-[9px] border-slate-800 bg-slate-200" />
                <div aria-hidden="true" className="absolute -left-1 -top-3 h-5 w-9 -rotate-12 rounded-lg border-2 border-slate-800 bg-purple-700" />
                <div aria-hidden="true" className="absolute -left-1 -bottom-3 h-5 w-9 rotate-12 rounded-lg border-2 border-slate-800 bg-purple-700" />
                <div className="flex items-center justify-center text-slate-700" style={{gridColumn: 1, gridRow: '1 / 3'}} title="Driver">
                  <svg width="34" height="34" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="3"/><circle cx="16" cy="16" r="4" fill="currentColor"/><path d="M16 3V16L5 23M16 16L27 23" stroke="currentColor" strokeWidth="3"/></svg>
                </div>
                <div className="flex items-center justify-center text-[10px] font-bold text-purple-950" style={{gridColumn: 1, gridRow: '3 / 5', writingMode: 'vertical-rl', transform: 'rotate(180deg)'}}>{isMr ? 'बसचा पुढचा भाग' : 'FRONT OF BUS'}</div>
                <div className="flex items-center justify-center rounded-bl-3xl rounded-tr-3xl border border-slate-300 bg-slate-50 text-[10px] font-bold text-purple-950" style={{gridColumn: 1, gridRow: '5 / 7'}}>{isMr ? 'प्रवेशद्वार' : 'Entrance'}</div>
                {[
                  ...['4','3','2','1'].map((id, i) => ({id, col: 2, row: [1,2,3,6][i]})),
                  ...busTemplate.rows.flatMap((r, i) => [...r.rightSeats.slice().reverse(), ...r.leftSeats.slice().reverse()].map((id, j) => ({id, col: i+3, row: [1,2,3,5,6][j]}))),
                  ...busTemplate.rearBench.slice().reverse().map((id, i) => ({id, col: 12, row: i+1})),
                ].map(({id,col,row}) => (
                  <div key={id} className="flex items-center justify-center [&_.flow-seat]:!h-[46px] [&_.flow-seat]:!w-[54px] [&_.flow-seat-chassis]:!rotate-[-90deg] [&_.flow-seat-label]:![transform:translate(-4.5px,4px)]" style={{gridColumn:col,gridRow:row}}>
                    {renderSeatButton(id)}
                  </div>
                ))}
                {busTemplate.rows.map((r,i) => <div key={r.rowLabel} className="flex items-center justify-center text-xs font-bold text-purple-950" style={{gridColumn:i+3,gridRow:4}}><span className="flex-1 border-t border-dashed border-purple-300"/><span className="px-1">{r.rowLabel}</span><span className="flex-1 border-t border-dashed border-purple-300"/></div>)}
              </div>
            </div>
          ) : (
            <>
            {/* Coach Cabin Container (Vertical on Mobile, Horizontal on Laptop >=960px) */}
            <div className="flow-bus-shell flow-seat-map" role="group" aria-label={isMr ? 'बसची सीट निवडा' : 'Choose bus seats'}>
              {/* Front of Bus Header */}
              <div className="flow-bus-front-header">
                <span className="text-xs sm:text-sm font-bold text-slate-600">
                  {isMr ? 'प्रवेशद्वार' : 'Entrance'}
                </span>
                <span className="flow-bus-front-label">
                  {isMr ? 'बसचा पुढचा भाग' : 'FRONT OF BUS'}
                </span>
                <div
                  className="w-8 h-8 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center text-slate-500 shadow-2xs shrink-0"
                  title="Driver's Steering Wheel"
                >
                  <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
                    <circle cx="16" cy="16" r="13" stroke="currentColor" strokeWidth="2.5" />
                    <circle cx="16" cy="16" r="3.5" fill="currentColor" />
                    <line x1="16" y1="3" x2="16" y2="12.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                    <line x1="6.8" y1="21.3" x2="13.5" y2="17.8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                    <line x1="25.2" y1="21.3" x2="18.5" y2="17.8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </div>
              </div>
  
              {/* Front Row + Main Passenger Rows */}
              <div className="flow-bus-decks">
                {busTemplate.frontRow && (
                  <div className="flow-seat-row">
                    <div className="flow-seat-col-left">
                      {busTemplate.frontRow.leftSeats.map((sId) => renderSeatButton(sId))}
                      {busTemplate.frontRow.leftSeats.length < 2 && (
                        <div className="flow-seat-spacer" aria-hidden="true" />
                      )}
                    </div>
                    <div className="flow-seat-aisle" aria-hidden="true">
                      <span className="hidden lg:inline-block relative z-10 bg-white px-1 text-[9px] font-mono font-bold text-slate-400">
                        FR
                      </span>
                    </div>
                    <div className="flow-seat-col-right">
                      {busTemplate.frontRow.rightSeats.map((sId) => renderSeatButton(sId))}
                    </div>
                  </div>
                )}
  
                <div className="flow-seat-rows">
                  {busTemplate.rows.map((row) => (
                    <div className="flow-seat-row" key={row.rowLabel}>
                      <div className="flow-seat-col-left">
                        {row.leftSeats.map((sId) => renderSeatButton(sId))}
                      </div>
                      <div className="flow-seat-aisle" aria-hidden="true">
                        <span className="hidden lg:inline-block relative z-10 bg-white px-1 text-[9px] font-mono font-bold text-slate-400">
                          {row.rowLabel}
                        </span>
                      </div>
                      <div className="flow-seat-col-right">
                        {row.rightSeats.map((sId) => renderSeatButton(sId))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
  
              {/* Rear Bench */}
              {busTemplate.rearBench.length > 0 && (
                <>
                  <div className="flow-seat-row-rear">
                    {busTemplate.rearBench.map((sId) => renderSeatButton(sId))}
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500 text-center mt-1.5">
                    {isMr
                      ? 'मागची रांग (J1–J6) · पुरुष व एकत्र प्रवास करणाऱ्या कुटुंबांसाठी'
                      : 'Back Row (J1–J6) · Preferred for Men & Families Travelling Together'}
                  </p>
                </>
              )}
  
              {/* Back of Bus Footer */}
              <div className="flow-bus-back-footer">
                <span className="text-xs sm:text-sm font-black text-slate-700 uppercase tracking-wider font-mono">
                  {isMr ? 'बसचा मागचा भाग' : 'BACK OF BUS'}
                </span>
              </div>
            </div>
            </>
          )}

          {/* Rules Legend */}
          <div className="flow-seat-legend">
            <span>
              <i style={{ background: '#FFFFFF', borderColor: '#5A6474' }} />
              {isMr ? 'रिकामी सीट' : 'Available'}
            </span>
            <span>
              <i style={{ background: '#F8B018', borderColor: '#0B0F19' }} />
              {isMr ? 'निवडलेली सीट' : 'Selected'}
            </span>
            <span>
              <i style={{ background: '#D8DAE0', borderColor: '#5A6474' }} />
              {isMr ? 'बुक झालेली' : 'Booked'}
            </span>
            <span>
              <i style={{ background: '#FDF2F8', borderColor: '#A855F7' }} />
              {isMr ? 'महिला राखीव' : 'Ladies Reserved'}
            </span>
            <span>
              <i style={{ background: '#F1F5F9', borderColor: '#94A3B8', opacity: 0.5 }} />
              {isMr ? 'वेगळ्या गटासाठी बंद' : 'Opposite Blocked'}
            </span>
          </div>

          <div className="flow-seat-summary">
            <div>
              <span>{isMr ? 'निवडलेल्या सीट्स' : 'Selected seats'}</span>
              <strong>{selectedSeats.join(', ') || (isMr ? 'कोणतीही नाही' : 'None')}</strong>
            </div>
            <span>
              {isMr ? `${selectedSeats.length} / ${passengerCount} सीट` : `${selectedSeats.length} / ${passengerCount} seats`}
            </span>
          </div>

          <button
            className="account-primary flow-seat-continue"
            onClick={continueToReview}
            disabled={selectedSeats.length !== passengerCount || holding}
          >
            {holding ? (
              <>
                <Loader2 size={17} className="animate-spin" /> {isMr ? 'सीट राखून ठेवत आहे...' : 'Holding seats...'}
              </>
            ) : (
              <>
                {isMr ? 'पुढे जा' : 'Continue'} <ArrowRight size={17} />
              </>
            )}
          </button>

          {error && (
            <div className="my-2">
              <ThemedErrorBanner
                title={isMr ? 'सीट निवडीची सूचना' : 'Seat Selection Notice'}
                message={error}
                onDismiss={() => setError('')}
                variant="warning"
                compact
              />
            </div>
          )}
        </section>
      </section>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold max-w-sm text-center animate-in fade-in slide-in-from-bottom-3 duration-200"
        >
          <Info size={16} className="text-[#F8B018] flex-shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Navigation Drawer in Light Theme matching Brand Standard */}
      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={userName}
        userPhone={userPhone}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}
