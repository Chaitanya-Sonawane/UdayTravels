'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  Check,
  MapPin,
  Calendar,
  Clock,
  Sparkles,
  Menu,
  UserRound,
  Loader2,
  X,
  ExternalLink,
} from 'lucide-react'
import { useEffect, useState, useMemo } from 'react'
import { useBookingStore, type RiderGender, type PassengerPrefs, type Passenger } from '@/lib/booking-store'
import { todayIST } from '@/lib/time/ist'
import { formatTitleCaseWhileTyping, formatTitleCaseClean } from '@/lib/format/text'
import { fetchCurrentProfile, subscribeToAuth, signOutUser, isUserLoggedIn } from '@/lib/auth/client-auth'
import { SavedPassenger, UserProfile } from '@/lib/schema/account'
import { BookingProgress } from '@/components/booking/BookingProgress'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import {
  getRouteWithCache,
  formatPickupDisplay,
  formatDropDisplay,
  getAdjustedPickupTime,
} from '@/lib/routes/route-client'
import { Route, resolveRouteId, format12hTime } from '@/lib/types/route'
import { getStopMapUrl, resolveStopLocation } from '@/lib/routes/stop-locations'
import { ThemedErrorBanner } from '@/components/ui/ThemedErrorBanner'
import { ThemedDropdown } from '@/components/ui/ThemedDropdown'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import NavDrawer from '@/components/navigation/NavDrawer'

function Header({ onMenu }: { onMenu?: () => void }) {
  const { isMr } = useUserLanguage()
  return (
    <header className="availability-header account-header sticky top-0 z-50 bg-white border-b border-gray-200 shadow-xs flex items-center justify-between px-3 sm:px-6">
      <div className="flex items-center gap-2 sm:gap-3">
        <Link href="/availability" className="account-back" aria-label={isMr ? 'बसेसकडे परत जा' : 'Back to buses'}>
          <ArrowLeft size={18} />
        </Link>
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0" aria-label="Uday Travels Home">
          <span
            className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
            style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
          >
            UT
          </span>
          <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
            UDAY <span className="text-[#F8B018]">TRAVELS</span>
          </span>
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
  )
}

function Progress({ active }: { active: number }) {
  return <BookingProgress currentStep={active} />
}

function PassengerCard({
  index,
  name,
  age,
  gender,
  prefs,
  onChange,
  onPrefsChange,
  userProfile,
  onPickProfile,
  savedTravellers,
  onPickSaved,
  fieldErrors,
}: {
  index: number
  name: string
  age: string
  gender?: RiderGender
  prefs?: PassengerPrefs
  onChange: (updates: { name?: string; age?: string; gender?: RiderGender }) => void
  onPrefsChange: (prefs: Partial<PassengerPrefs>) => void
  userProfile?: UserProfile | null
  onPickProfile?: () => void
  savedTravellers: SavedPassenger[]
  onPickSaved: (saved: SavedPassenger) => void
  fieldErrors?: { name?: boolean; age?: boolean; gender?: boolean }
}) {
  // Deduplicate and combine into single 1-click option per person (no duplicate profile/self)
  // Available for Passenger 1 and all passengers below from saved travellers
  const quickTravellers = useMemo(() => {
    const list: Array<{
      id: string
      name: string
      age: number | string
      gender?: string
      isSelf: boolean
      isProfile: boolean
    }> = []

    if (userProfile?.name) {
      list.push({
        id: 'profile_self',
        name: userProfile.name,
        age: userProfile.age,
        gender: userProfile.gender,
        isSelf: true,
        isProfile: true,
      })
    }

    savedTravellers.forEach((saved) => {
      const isProfileMatch =
        userProfile?.name &&
        saved.name.trim().toLowerCase() === userProfile.name.trim().toLowerCase()

      if (saved.isSelf || isProfileMatch) {
        if (list.length === 0) {
          list.push({
            id: saved.id,
            name: saved.name,
            age: saved.age,
            gender: saved.gender,
            isSelf: true,
            isProfile: false,
          })
        }
      } else {
        list.push({
          id: saved.id,
          name: saved.name,
          age: saved.age,
          gender: saved.gender,
          isSelf: false,
          isProfile: false,
        })
      }
    })

    return list
  }, [index, userProfile, savedTravellers])

  const { lang, isMr } = useUserLanguage()
  const [autoFillDismissed, setAutoFillDismissed] = useState(false)
  const hasAutoFilledMatch = quickTravellers.some(
    (t) => name.trim().toLowerCase() === t.name.trim().toLowerCase()
  )
  const hasErrors = Boolean(fieldErrors && (fieldErrors.name || fieldErrors.age || fieldErrors.gender))

  return (
    <div
      id={`passenger-card-${index}`}
      className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-xs mb-4 transition-all ${
        hasErrors
          ? 'border-rose-300 ring-2 ring-rose-200/60 shadow-rose-100'
          : 'border-slate-200/90 hover:border-slate-300'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <div
            className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-black ${
              hasErrors
                ? 'bg-rose-500 text-white'
                : 'bg-amber-500/10 text-amber-600'
            }`}
          >
            {index + 1}
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {isMr ? `प्रवासी ${index + 1}` : `Passenger ${index + 1}`}
          </h3>
          {index === 0 && (
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full">
              {isMr ? 'मुख्य प्रवासी' : 'Primary'}
            </span>
          )}
        </div>
        <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
          <span className="text-rose-500 font-bold">*</span> {isMr ? 'आवश्यक' : 'Required'}
        </span>
      </div>

      {/* Quick Select: Single Unified 1-Click Fill Option (available for Passenger 1 and all travellers below) */}
      {quickTravellers.length > 0 && (
        !autoFillDismissed && (
          <div className="mb-3.5 p-2.5 sm:p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <UserCheck size={13} className="text-amber-600" />
                <span className="text-[11px] font-black text-amber-950 uppercase tracking-wider">
                  {isMr ? '१-क्लिक मध्ये माहिती भरा:' : '1-Click Auto Fill:'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (hasAutoFilledMatch) {
                    onChange({ name: '', age: '', gender: undefined })
                  }
                  setAutoFillDismissed(true)
                }}
                aria-label={isMr ? 'ऑटोफिल बंद करा' : 'Close 1-Click Auto Fill'}
                title={isMr ? 'ऑटोफिल वापरू नका' : 'Dismiss 1-Click Auto Fill'}
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-amber-800/80 hover:text-amber-950 hover:bg-amber-200/60 transition-colors cursor-pointer shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {quickTravellers.map((traveller) => {
                const isSelected = name.trim().toLowerCase() === traveller.name.trim().toLowerCase()
                return (
                  <button
                    key={traveller.id}
                    type="button"
                    onClick={() => {
                      if (traveller.isProfile && onPickProfile) {
                        onPickProfile()
                      } else {
                        onPickSaved({
                          id: traveller.id,
                          name: traveller.name,
                          age: Number(traveller.age) || 30,
                          gender:
                            traveller.gender?.toLowerCase() === 'female' ||
                            traveller.gender?.toLowerCase() === 'woman'
                              ? 'Female'
                              : 'Male',
                          isSelf: traveller.isSelf,
                        })
                      }
                    }}
                    title={`Fill with ${traveller.name}`}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl border transition-all cursor-pointer shadow-2xs active:scale-95 ${
                      isSelected
                        ? 'bg-amber-500 text-white border-amber-500 ring-2 ring-amber-400/30 font-bold shadow-xs'
                        : 'bg-white hover:bg-amber-100/60 text-slate-800 border-amber-200 hover:border-amber-300 font-semibold'
                    }`}
                  >
                    <User size={13} className={isSelected ? 'text-white' : 'text-amber-600'} />
                    <span className="font-bold">{traveller.name}</span>
                    <span className="text-[11px] opacity-80 font-normal">
                      ({traveller.age}{isMr ? ' व.' : 'y'}, {traveller.gender === 'woman' || traveller.gender?.toLowerCase() === 'female' ? (isMr ? 'स्त्री' : 'F') : (isMr ? 'पु.' : 'M')})
                    </span>
                    {traveller.isSelf && (
                      <span
                        className={`text-[9px] uppercase font-black px-1.5 py-0.5 rounded-md tracking-wider ${
                          isSelected ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {isMr ? 'स्वतः' : 'Self'}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )
      )}

      {/* Inputs: Name & Age */}
      <div className="grid grid-cols-[1fr_96px] sm:grid-cols-[1fr_110px] gap-3 mb-3.5">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            {isMr ? 'पूर्ण नाव' : 'Name'} <span className="text-rose-500">*</span>
          </label>
          <input
            value={name}
            onChange={(event) => onChange({ name: formatTitleCaseWhileTyping(event.target.value) })}
            onBlur={() => onChange({ name: formatTitleCaseClean(name) })}
            placeholder={isMr ? 'ओळखपत्राप्रमाणे नाव' : 'As per ID proof'}
            required
            className={`w-full h-11 px-3.5 rounded-xl border text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal outline-none transition-all ${
              fieldErrors?.name
                ? 'border-rose-400 bg-rose-50/20 ring-2 ring-rose-400/20 focus:border-rose-500'
                : 'border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
            }`}
          />
          {fieldErrors?.name && (
            <span className="text-[11px] font-bold text-rose-600 block mt-1">
              {isMr ? 'पूर्ण नाव लिहिणे आवश्यक आहे' : 'Full Name is required'}
            </span>
          )}
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            {isMr ? 'वय' : 'Age'} <span className="text-rose-500">*</span>
          </label>
          <input
            value={age}
            onChange={(event) => onChange({ age: event.target.value })}
            type="number"
            min="1"
            max="100"
            placeholder={isMr ? 'वय' : 'Age'}
            required
            className={`w-full h-11 px-3 rounded-xl border text-sm font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal outline-none transition-all text-center ${
              fieldErrors?.age
                ? 'border-rose-400 bg-rose-50/20 ring-2 ring-rose-400/20 focus:border-rose-500'
                : 'border-slate-200 bg-slate-50/50 hover:bg-white focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
            }`}
          />
          {fieldErrors?.age && (
            <span className="text-[11px] font-bold text-rose-600 block mt-1">
              {isMr ? 'योग्य वय लिहा' : 'Valid Age required'}
            </span>
          )}
        </div>
      </div>

      {/* Gender Selection */}
      <div className="mb-3.5">
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
            {isMr ? 'प्रवासी महिला की पुरुष' : 'Gender'} <span className="text-rose-500">*</span>
          </label>
          {fieldErrors?.gender && (
            <span className="text-[11px] font-bold text-rose-600 animate-pulse">
              {isMr ? 'कृपया महिला किंवा पुरुष निवडा' : 'Please select Woman or Man'}
            </span>
          )}
        </div>
        <div
          className={`grid grid-cols-2 gap-2.5 p-1 rounded-xl transition-all ${
            fieldErrors?.gender
              ? 'bg-rose-50/70 border border-rose-300 ring-2 ring-rose-400/30'
              : ''
          }`}
        >
          <button
            type="button"
            onClick={() => onChange({ gender: 'woman' })}
            aria-pressed={gender === 'woman'}
            className={`h-11 rounded-xl font-bold text-sm flex items-center justify-center transition-all cursor-pointer border ${
              gender === 'woman'
                ? 'bg-rose-50/90 border-rose-400 text-rose-700 ring-2 ring-rose-400/30 shadow-2xs font-extrabold'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            {isMr ? 'महिला' : 'Woman'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ gender: 'man' })}
            aria-pressed={gender === 'man'}
            className={`h-11 rounded-xl font-bold text-sm flex items-center justify-center transition-all cursor-pointer border ${
              gender === 'man'
                ? 'bg-amber-50/90 border-amber-500 text-amber-950 ring-2 ring-amber-400/30 shadow-2xs font-extrabold'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            {isMr ? 'पुरुष' : 'Man'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function PassengersPage() {
  const router = useRouter()
  const { lang, isMr } = useUserLanguage()
  const {
    passengerCount,
    passengers,
    journey,
    family,
    boarding,
    dropping,
    pickupSnapshot,
    dropSnapshot,
    setJourney,
    setStops,
    setPassengerCount,
    updatePassenger,
    setPassengerPrefs,
    toggleFamily,
  } = useBookingStore()

  const [step, setStep] = useState<'count' | 'details'>('details')
  const [savedTravellers, setSavedTravellers] = useState<SavedPassenger[]>([])
  const [validationErrors, setValidationErrors] = useState<Record<number, { name?: boolean; age?: boolean; gender?: boolean }>>({})
  const [submitting, setSubmitting] = useState(false)

  // Ensure we always have exact cards matching passengerCount
  const effectivePassengers = useMemo(() => {
    const count = Math.max(1, Math.min(6, passengerCount || 1))
    const list = [...passengers]
    while (list.length < count) {
      list.push({
        id: `passenger-${list.length + 1}`,
        name: '',
        age: '',
        prefs: { seatType: 'any', area: 'any' },
      })
    }
    return list.slice(0, count)
  }, [passengers, passengerCount])
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [saveToProfile, setSaveToProfile] = useState(false)
  const [error, setError] = useState('')
  const [routeData, setRouteData] = useState<Route | null>(null)
  const [loadingRoute, setLoadingRoute] = useState(true)
  const [routeNotAvailable, setRouteNotAvailable] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [currentUser, setCurrentUser] = useState<any>(null)

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      if (!active) return
      if (!isUserLoggedIn()) {
        const dest =
          typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/passengers'
        router.replace(`/login?redirect=${encodeURIComponent(dest)}`)
      }
    }, 900)

    const unsub = subscribeToAuth((user) => {
      if (!active) return
      setCurrentUser(user)
      if (user && !user.isAnonymous) {
        clearTimeout(timer)
      } else if (user === null && !isUserLoggedIn(null)) {
        clearTimeout(timer)
        const dest =
          typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/passengers'
        router.replace(`/login?redirect=${encodeURIComponent(dest)}`)
      }
    })
    return () => {
      active = false
      clearTimeout(timer)
      unsub()
    }
  }, [router])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserProfile(null)
    setIsLoggedIn(false)
    setSheet(false)
  }

  // 1. Initialize route points with cache & quota optimization
  useEffect(() => {
    let active = true
    async function loadRouteData() {
      const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
      const routeParam = journey.routeId || searchParams?.get('route') || journey.from || 'AHM_PUN'
      const toParam = journey.to || (routeParam === 'AHM_PUN' ? 'Pune' : 'Ahilyanagar')
      const canonicalId = resolveRouteId(routeParam, toParam)
      if (!canonicalId) {
        if (active) {
          setRouteNotAvailable(true)
          setLoadingRoute(false)
        }
        return
      }

      setLoadingRoute(true)
      try {
        const route = await getRouteWithCache(canonicalId)
        if (!active) return

        if (!route || !route.active || !route.pickupPoints || route.pickupPoints.length === 0) {
          setRouteData(route)
          setRouteNotAvailable(true)
        } else {
          setRouteData(route)
          setRouteNotAvailable(false)
        }
      } catch {
        // Safe catch for route points load
        if (active) setRouteNotAvailable(true)
      } finally {
        if (active) setLoadingRoute(false)
      }
    }

    loadRouteData()
    return () => {
      active = false
    }
  }, [journey.routeId, journey.from, journey.to])

  // 1. Initialize journey parameters from query
  useEffect(() => {
    if (boarding === 'Office · 6:30 AM') {
      setStops('', dropping)
    }
    const searchParams = new URLSearchParams(window.location.search)
    const busName = searchParams.get('busName') || journey.busName
    const route = searchParams.get('route') || journey.routeId || 'AHM_PUN'
    const tripId = searchParams.get('tripId') || searchParams.get('busId') || journey.tripId || ''
    if (!tripId) {
      router.replace('/availability')
      return
    }
    const date = searchParams.get('date') || journey.date || todayIST()
    const from = route === 'AHM_PUN' ? 'Ahilyanagar' : 'Pune'
    const to = route === 'AHM_PUN' ? 'Pune' : 'Ahilyanagar'
    const fare = Number(searchParams.get('fare')) || journey.fare || 200
    const countParam = Number(searchParams.get('count'))
    if (countParam && countParam > 0 && countParam <= 6) {
      setPassengerCount(countParam)
    }

    const isWomen = searchParams.get('women') === 'true'
    if (isWomen) {
      const store = useBookingStore.getState()
      if (store.passengers.length > 0 && store.passengers[0] && store.passengers[0].gender !== 'woman') {
        store.updatePassenger(store.passengers[0].id, { gender: 'woman' })
      }
    }

    setStep('details')

    if (tripId || busName) {
      setJourney({
        from,
        to,
        routeId: route,
        tripId,
        busId: tripId,
        busName: busName && !busName.includes('Uday Express') ? busName : 'Uday Bus',
        date,
        departure: searchParams.get('departure') || journey.departure || '06:00',
        arrival: searchParams.get('arrival') || journey.arrival || '08:45',
        fare,
      })
    }
  }, [
    setJourney,
    journey.busName,
    journey.routeId,
    journey.tripId,
    journey.date,
    journey.departure,
    journey.arrival,
    journey.fare,
  ])

  // 2. Fetch profile info and saved passengers, and synchronize with logged in account
  useEffect(() => {
    let active = true

    async function syncProfile() {
      try {
        const data = await fetchCurrentProfile()
        if (!active) return

        if (data.profile) {
          setIsLoggedIn(true)
          setUserProfile(data.profile)

          if (data.savedPassengers && data.savedPassengers.length > 0) {
            setSavedTravellers(data.savedPassengers)
          } else {
            setSavedTravellers([])
          }

          const normalizedGender =
            data.profile.gender === 'woman' ||
            data.profile.gender?.toLowerCase() === 'female'
              ? 'woman'
              : 'man'

          const store = useBookingStore.getState()
          const p1 = store.passengers[0]
          const lastSyncedMobile =
            typeof window !== 'undefined'
              ? localStorage.getItem('uday_last_synced_pax_mobile')
              : null
          const lastSyncedUid =
            typeof window !== 'undefined'
              ? localStorage.getItem('uday_last_synced_account_uid')
              : null
          const isDifferentAccount = Boolean(
            (lastSyncedMobile &&
              data.profile.mobile &&
              lastSyncedMobile !== data.profile.mobile) ||
            (lastSyncedUid &&
              data.profile.uid &&
              lastSyncedUid !== data.profile.uid)
          )

          const isAccountChanged =
            isDifferentAccount ||
            !lastSyncedMobile ||
            (p1 && p1.name.trim().toLowerCase() !== data.profile.name.trim().toLowerCase())

          if (p1) {
            const needsUpdate =
              isAccountChanged ||
              !p1.name.trim()

            if (needsUpdate) {
              store.updatePassenger(p1.id, {
                name: formatTitleCaseClean(data.profile.name),
                age: String(data.profile.age || 28),
                gender: normalizedGender,
              })
              if (typeof window !== 'undefined') {
                if (data.profile.mobile) {
                  localStorage.setItem(
                    'uday_last_synced_pax_mobile',
                    data.profile.mobile
                  )
                }
                if (data.profile.uid) {
                  localStorage.setItem(
                    'uday_last_synced_account_uid',
                    data.profile.uid
                  )
                }
              }

              // When a new account is created or switched:
              // Reset all companion passengers (Passenger 2+) to blank so the user can input new info!
              if (store.passengers.length > 1) {
                for (let i = 1; i < store.passengers.length; i++) {
                  const p = store.passengers[i]
                  if (p) {
                    store.updatePassenger(p.id, {
                      name: '',
                      age: '',
                      gender: undefined,
                    })
                  }
                }
              }
            }
          }

          // Ensure companion passengers (Passenger 2+) are never populated with duplicate single passenger SELF profile
          if (store.passengers.length > 1) {
            for (let i = 1; i < store.passengers.length; i++) {
              const p = store.passengers[i]
              if (
                p &&
                p.name.trim().toLowerCase() === data.profile.name.trim().toLowerCase() &&
                p.age === String(data.profile.age)
              ) {
                store.updatePassenger(p.id, {
                  name: '',
                  age: '',
                  gender: undefined,
                })
              }
            }
          }
        } else {
          setIsLoggedIn(false)
          setUserProfile(null)
          setSavedTravellers([])
        }
      } catch {
        // Safe catch for saved travellers fetch
      }
    }

    syncProfile()

    // Listen for real-time auth changes or account switches
    const unsubAuth = subscribeToAuth(() => {
      syncProfile()
    })

    return () => {
      active = false
      unsubAuth()
    }
  }, [])

  const total = passengerCount * journey.fare

  const handlePassengerChange = (index: number, id: string, updates: Partial<Passenger>) => {
    setError('')
    setValidationErrors((prev) => {
      if (!prev[index]) return prev
      const copy = { ...prev }
      delete copy[index]
      return copy
    })
    updatePassenger(id, updates)
  }

  const continueToDetails = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    setError('')
    setStep('details')
  }

  const continueToSeats = async () => {
    setError('')

    // 1. Validation for route & stops
    if (routeNotAvailable) {
      return setError('Boarding points not available for this route yet.')
    }
    if (!boarding) {
      return setError('Please choose your pick-up boarding point.')
    }
    if (!dropping) {
      return setError('Please choose your dropping destination point.')
    }

    const count = Math.max(1, Math.min(6, passengerCount || 1))
    const currentPax = effectivePassengers.slice(0, count)

    const errors: Record<number, { name?: boolean; age?: boolean; gender?: boolean }> = {}
    let firstErrorMsg = ''

    for (let i = 0; i < currentPax.length; i++) {
      const p = currentPax[i]
      if (!p) continue
      const pErrors: { name?: boolean; age?: boolean; gender?: boolean } = {}
      const missingParts: string[] = []

      if (!p.name || !p.name.trim()) {
        pErrors.name = true
        missingParts.push('Full Name')
      }
      if (!p.age || isNaN(Number(p.age)) || Number(p.age) <= 0 || Number(p.age) > 120) {
        pErrors.age = true
        missingParts.push('valid Age')
      }
      if (!p.gender) {
        pErrors.gender = true
        missingParts.push('Gender (Woman or Man)')
      }

      if (missingParts.length > 0) {
        errors[i] = pErrors
        if (!firstErrorMsg) {
          firstErrorMsg = `Passenger ${i + 1}: Please enter ${missingParts.join(' and ')}.`
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors)
      setError(firstErrorMsg)
      if (typeof document !== 'undefined') {
        const firstIdx = Object.keys(errors)[0]
        const element = document.getElementById(`passenger-card-${firstIdx}`)
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
      }
      return
    }

    setValidationErrors({})
    setSubmitting(true)

    // Ensure Zustand store is cleanly synced with validated passengers
    useBookingStore.getState().setPassengers(currentPax)
    useBookingStore.getState().setPassengerCount(currentPax.length)

    // 2. Auto-save new travellers to Firestore in background without blocking navigation
    if (isLoggedIn && saveToProfile) {
      getApiAuthHeaders().then((headers) => {
        for (const p of currentPax) {
          const alreadySaved = savedTravellers.some(
            (s) => s.name.toLowerCase() === p.name.trim().toLowerCase()
          )
          if (!alreadySaved) {
            fetch('/api/account/passengers', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                name: p.name.trim(),
                age: Number(p.age),
                gender: p.gender === 'woman' ? 'woman' : 'man',
              }),
            }).catch(() => {})
          }
        }
      }).catch(() => {})
    }

    const route = journey.routeId || 'AHM_PUN'
    const date = journey.date || todayIST()
    const tripId = journey.tripId && journey.tripId.trim().length > 0 ? journey.tripId : 'AHM_PUN_0600'
    router.push(
      `/seats?route=${encodeURIComponent(route)}&date=${encodeURIComponent(
        date
      )}&tripId=${encodeURIComponent(tripId)}`
    )
  }

  return (
    <main className="account-page booking-page min-h-screen bg-slate-50 text-slate-900 pb-20">
      <Header onMenu={() => setSheet((prev) => !prev)} />
      <Progress active={1} />

      <section className="booking-shell max-w-xl lg:max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
        {/* Journey Summary Strip */}
        <div className="mb-4 p-4 bg-white border border-slate-200/90 rounded-2xl shadow-2xs flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-amber-600 uppercase tracking-wider">
              <span>{journey.busName && !journey.busName.includes('Uday Express') ? journey.busName : (isMr ? 'उदय बस' : 'Uday Bus')}</span>
            </div>
            <div className="text-base font-extrabold text-slate-900 mt-0.5 tracking-tight">
              {cityLabel(journey.from || 'Ahilyanagar', lang)} → {cityLabel(journey.to || 'Pune', lang)}
            </div>
            <div className="flex items-center gap-3 mt-1 text-xs text-slate-500 font-medium">
              <span className="flex items-center gap-1">
                <Clock size={12} className="text-slate-400" />
                {journey.departure || '06:00'}
              </span>
              <span className="flex items-center gap-1">
                <Calendar size={12} className="text-slate-400" />
                {isMr ? dateLabel(journey.date || todayIST(), 'mr') : (journey.date || todayIST())}
              </span>
            </div>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-semibold text-slate-400 block uppercase tracking-wider">
              {isMr ? 'तिकीट दर' : 'Fare'}
            </span>
            <span className="text-base font-black text-amber-600">₹{journey.fare || 200}</span>
            <span className="text-[11px] text-slate-400 block font-normal">
              {isMr ? '/ सीट' : '/ seat'}
            </span>
          </div>
        </div>

        <div className="mb-4">
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
            {step === 'count' ? (isMr ? 'प्रवासी संख्या निवडा' : 'Select Travellers') : (isMr ? 'प्रवाशांची माहिती भरा' : 'Passenger Details')}
          </h1>
        </div>

        {step === 'count' ? (
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm font-bold text-slate-900 block">
                  {isMr ? 'प्रवासी संख्या' : 'Adults / Travellers'}
                </span>
                <span className="text-xs text-slate-500 block mt-0.5">
                  {isMr ? 'एकूण प्रवासी निवडा (जास्तीत जास्त ६)' : 'Select number of passengers (max 6)'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPassengerCount(passengerCount - 1)}
                  disabled={passengerCount <= 1}
                  aria-label={isMr ? 'प्रवासी कमी करा' : 'Remove passenger'}
                  className="w-11 h-11 rounded-xl border-2 border-amber-500 bg-amber-50 text-amber-600 hover:bg-amber-100 active:scale-95 transition-all flex items-center justify-center font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Minus size={18} strokeWidth={3} />
                </button>
                <strong className="text-xl font-extrabold text-slate-900 min-w-8 text-center">
                  {passengerCount}
                </strong>
                <button
                  type="button"
                  onClick={() => setPassengerCount(passengerCount + 1)}
                  disabled={passengerCount >= 6}
                  aria-label={isMr ? 'प्रवासी वाढवा' : 'Add passenger'}
                  className="w-11 h-11 rounded-xl border-2 border-amber-500 bg-amber-50 text-amber-600 hover:bg-amber-100 active:scale-95 transition-all flex items-center justify-center font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Plus size={18} strokeWidth={3} />
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">
                {isMr ? `एकूण भाडे (${passengerCount} प्रवासी)` : `Total fare (${passengerCount} passenger${passengerCount > 1 ? 's' : ''})`}
              </span>
              <strong className="text-xl font-extrabold text-amber-600">₹{total}</strong>
            </div>

            <button
              className="w-full min-h-[50px] rounded-xl bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-extrabold text-sm tracking-wide shadow-xs hover:shadow active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              onClick={continueToDetails}
            >
              <span>{isMr ? 'पुढे प्रवाशांची माहिती भरा' : 'Continue to passenger details'}</span>
              <ArrowRight size={17} />
            </button>
          </section>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              continueToSeats()
            }}
          >
            {/* STOPS SELECTION */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2 text-slate-900">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                    <MapPin size={16} />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {isMr ? 'चढण्याचा आणि उतरण्याचा स्टॉप निवडा' : 'Choose your stops'}
                  </h2>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-full">
                  {isMr ? 'आवश्यक' : 'Required'}
                </span>
              </div>

              {loadingRoute ? (
                <div className="py-4 text-center text-sm text-gray-500">
                  {isMr ? 'थांब्यांची माहिती येत आहे...' : 'Loading stops for route...'}
                </div>
              ) : routeNotAvailable ? (
                <div className="p-4 bg-amber-50 border border-amber-300 rounded-lg text-amber-900">
                  <p className="font-semibold text-sm">
                    {isMr ? 'या मार्गासाठी चढण्याचे थांबे सध्या उपलब्ध नाहीत' : 'Boarding points not available for this route yet'}
                  </p>
                  <p className="text-xs text-amber-700 mt-1">
                    {isMr ? 'कृपया दुसरा मार्ग निवडा किंवा हेल्पलाईनवर संपर्क साधा.' : 'Please select an active route with scheduled stops, or contact support.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <ThemedDropdown
                      id="pickup-select"
                      label={isMr ? `बसमध्ये चढण्याचे ठिकाण (${cityLabel(journey.from, lang)})` : `Pick-up point (${journey.from})`}
                      placeholder={isMr ? 'चढण्याचा स्टॉप निवडा' : 'Select pickup point'}
                      value={pickupSnapshot?.pointId || ''}
                      required
                      options={(routeData?.pickupPoints || [])
                        .filter((p) => p.active !== false)
                        .sort((a, b) => a.sequence - b.sequence)
                        .map((point) => {
                          const routeBase = routeData?.pickupPoints?.[0]?.pickupTime
                          const adjusted = getAdjustedPickupTime(
                            point.pickupTime,
                            journey.departure,
                            routeBase
                          )
                          return {
                            value: point.id,
                            label: point.name,
                            subLabel: format12hTime(adjusted),
                          }
                        })}
                      onChange={(selectedId) => {
                        const p = (routeData?.pickupPoints || []).find((item) => item.id === selectedId)
                        if (p) {
                          const routeBase = routeData?.pickupPoints?.[0]?.pickupTime
                          const adjusted = getAdjustedPickupTime(
                            p.pickupTime,
                            journey.departure,
                            routeBase
                          )
                          const meta = resolveStopLocation(p.name, journey.from)
                          setStops(
                            formatPickupDisplay(p, journey.departure, routeBase),
                            dropping,
                            {
                              pointId: p.id,
                              name: p.name,
                              pickupTime: adjusted,
                              mapUrl: p.mapUrl || meta?.mapUrl,
                              ...(p.lat !== undefined ? { lat: p.lat, lng: p.lng } : meta?.lat !== undefined ? { lat: meta.lat, lng: meta.lng } : {}),
                            },
                            dropSnapshot
                          )
                        } else {
                          setStops('', dropping, null, dropSnapshot)
                        }
                      }}
                    />
                    {pickupSnapshot?.name && (() => {
                      const pObj = (routeData?.pickupPoints || []).find((item) => item.id === pickupSnapshot.pointId)
                      const meta = resolveStopLocation(pickupSnapshot.name, journey.from)
                      const mapHref = getStopMapUrl(pickupSnapshot.name, journey.from, pickupSnapshot.mapUrl || pObj?.mapUrl)
                      const landmarkText = pObj?.landmark || meta?.landmark
                      return (
                        <div className="mt-2 px-3 py-2 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-700 font-medium truncate">
                            {landmarkText || pickupSnapshot.name}
                          </span>
                          <a
                            href={mapHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-amber-800 font-bold shrink-0 hover:underline"
                          >
                            <MapPin size={12} />
                            <span>{isMr ? 'नकाशा' : 'View Map'}</span>
                            <ExternalLink size={11} />
                          </a>
                        </div>
                      )
                    })()}
                  </div>

                  <div>
                    <ThemedDropdown
                      id="drop-select"
                      label={isMr ? `उतरण्याचे ठिकाण (${cityLabel(journey.to, lang)})` : `Drop point (${journey.to})`}
                      placeholder={isMr ? 'उतरण्याचा स्टॉप निवडा' : 'Select drop point'}
                      value={dropSnapshot?.pointId || ''}
                      required
                      options={(routeData?.dropPoints || [])
                        .filter((d) => d.active !== false)
                        .sort((a, b) => a.sequence - b.sequence)
                        .map((point) => ({
                          value: point.id,
                          label: point.name,
                        }))}
                      onChange={(selectedId) => {
                        const d = (routeData?.dropPoints || []).find((item) => item.id === selectedId)
                        if (d) {
                          const meta = resolveStopLocation(d.name, journey.to)
                          setStops(
                            boarding,
                            formatDropDisplay(d),
                            pickupSnapshot,
                            {
                              pointId: d.id,
                              name: d.name,
                              mapUrl: d.mapUrl || meta?.mapUrl,
                              ...(d.lat !== undefined ? { lat: d.lat, lng: d.lng } : meta?.lat !== undefined ? { lat: meta.lat, lng: meta.lng } : {}),
                            }
                          )
                        } else {
                          setStops(boarding, '', pickupSnapshot, null)
                        }
                      }}
                    />
                    {dropSnapshot?.name && (() => {
                      const dObj = (routeData?.dropPoints || []).find((item) => item.id === dropSnapshot.pointId)
                      const meta = resolveStopLocation(dropSnapshot.name, journey.to)
                      const mapHref = getStopMapUrl(dropSnapshot.name, journey.to, dropSnapshot.mapUrl || dObj?.mapUrl)
                      const landmarkText = dObj?.landmark || meta?.landmark
                      return (
                        <div className="mt-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-600 font-medium truncate">
                            {landmarkText || dropSnapshot.name}
                          </span>
                          <a
                            href={mapHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-slate-800 font-bold shrink-0 hover:underline"
                          >
                            <MapPin size={12} />
                            <span>{isMr ? 'नकाशा' : 'View Map'}</span>
                            <ExternalLink size={11} />
                          </a>
                        </div>
                      )
                    })()}
                  </div>
                </div>
              )}
            </section>

            {/* PASSENGERS LIST */}
            <section className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2 text-slate-900">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                    <Users size={16} />
                  </div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {isMr ? `${passengerCount} प्रवासी` : `${passengerCount} Passenger${passengerCount > 1 ? 's' : ''}`}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('count')}
                    className="text-xs font-semibold text-slate-500 hover:text-amber-600 underline cursor-pointer"
                  >
                    {isMr ? 'संख्या बदला' : 'Change'}
                  </button>
                </div>
              </div>

              {effectivePassengers.map((passenger, index) => (
                <PassengerCard
                  key={passenger.id || `passenger-${index + 1}`}
                  index={index}
                  name={passenger.name}
                  age={passenger.age}
                  gender={passenger.gender}
                  prefs={passenger.prefs}
                  fieldErrors={validationErrors[index]}
                  onChange={(updates) => handlePassengerChange(index, passenger.id, updates)}
                  onPrefsChange={(p) => setPassengerPrefs(passenger.id, p)}
                  userProfile={userProfile}
                  onPickProfile={() => {
                    if (userProfile) {
                      const normalizedGender =
                        userProfile.gender === 'woman' ||
                        userProfile.gender?.toLowerCase() === 'female'
                          ? 'woman'
                          : 'man'
                      handlePassengerChange(index, passenger.id, {
                        name: userProfile.name,
                        age: String(userProfile.age || 28),
                        gender: normalizedGender,
                      })
                    }
                  }}
                  savedTravellers={savedTravellers}
                  onPickSaved={(saved) => {
                    handlePassengerChange(index, passenger.id, {
                      name: saved.name,
                      age: String(saved.age),
                      gender:
                        saved.gender?.toLowerCase() === 'female' ||
                        saved.gender?.toLowerCase() === 'woman'
                          ? 'woman'
                          : 'man',
                    })
                  }}
                />
              ))}

              {/* Booking Options: Travelling Together & Save Travellers */}
              <div className="pt-2 space-y-2.5">
                {passengerCount >= 2 && (
                  <div
                    role="checkbox"
                    aria-checked={family}
                    tabIndex={0}
                    onClick={toggleFamily}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        toggleFamily()
                      }
                    }}
                    className={`w-full flex items-start gap-3.5 p-3.5 rounded-xl border transition-all cursor-pointer select-none group ${
                      family
                        ? 'border-amber-400 bg-amber-50/40 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-all ${
                        family
                          ? 'bg-amber-500 border-amber-500 text-white shadow-2xs'
                          : 'border-slate-300 bg-white group-hover:border-amber-400'
                      }`}
                    >
                      {family && <Check size={13} strokeWidth={3} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-bold text-slate-900 block leading-tight">
                        {isMr ? 'आम्ही सर्वजण एकत्र प्रवास करत आहोत' : "We're travelling together"}
                      </span>
                      <span className="text-xs text-slate-500 block mt-1 leading-snug">
                        {isMr ? 'बाजूबाजूच्या सीट सुचवण्यास मदत होते' : 'Helps suggest contiguous seats together'}
                      </span>
                    </div>
                  </div>
                )}

                {isLoggedIn && (
                  <div
                    role="checkbox"
                    aria-checked={saveToProfile}
                    tabIndex={0}
                    onClick={() => setSaveToProfile(!saveToProfile)}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault()
                        setSaveToProfile(!saveToProfile)
                      }
                    }}
                    className={`w-full flex items-start gap-3.5 p-3.5 rounded-xl border transition-all cursor-pointer select-none group ${
                      saveToProfile
                        ? 'border-amber-400 bg-amber-50/40 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-all ${
                        saveToProfile
                          ? 'bg-amber-500 border-amber-500 text-white shadow-2xs'
                          : 'border-slate-300 bg-white group-hover:border-amber-400'
                      }`}
                    >
                      {saveToProfile && <Check size={13} strokeWidth={3} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 leading-tight">
                          {isMr ? 'ही प्रवासी माहिती प्रोफाइलमध्ये जतन करू का?' : 'Save travellers to profile?'}
                        </span>
                        <span className="text-[10px] font-bold tracking-wider uppercase text-amber-800 bg-amber-100/90 px-2 py-0.5 rounded-full">
                          {isMr ? 'लक्षात ठेवा' : 'Auto-save'}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 block mt-1 leading-snug">
                        {isMr ? 'पुढच्या वेळी बुकिंग करताना माहिती आपोआप भरता येईल' : 'Saves entered passengers for fast future bookings'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {error && (
              <div className="my-1">
                <ThemedErrorBanner
                  title={isMr ? 'आवश्यक माहिती' : 'Required Details'}
                  message={error}
                  onDismiss={() => setError('')}
                  variant="warning"
                />
              </div>
            )}

            <button
              className="w-full min-h-[50px] rounded-xl bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-extrabold text-sm tracking-wide shadow-xs hover:shadow active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              type="submit"
              disabled={routeNotAvailable || loadingRoute || submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="animate-spin" size={17} />
                  <span>{isMr ? 'सीट नकाशा उघडत आहे...' : 'Opening seat selection...'}</span>
                </>
              ) : (
                <>
                  <span>
                    {routeNotAvailable
                      ? (isMr ? 'थांबे उपलब्ध नाहीत' : 'Stops Not Available')
                      : isMr
                      ? `पुढे ${passengerCount} सीट निवडा`
                      : `Continue to select ${passengerCount > 1 ? `${passengerCount} seats` : 'seat'}`}
                  </span>
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>
        )}
      </section>

      <footer className="text-center text-xs text-gray-500 py-6">
        {isMr ? 'मदत हवी आहे का? उदय ट्रॅव्हल्स हेल्पलाईनवर कॉल करा: ' : 'Need help? Call Uday Travels Support at '}
        <a href="tel:+919890066580" className="font-semibold text-amber-700 hover:underline">
          +91 98900 66580
        </a>
      </footer>

      {/* Navigation Drawer in Light Theme matching Brand Standard */}
      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={userProfile?.name || ''}
        userPhone={userProfile?.mobile || ''}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}
