'use client'

import React, { useState, useEffect, useReducer, useCallback, useRef, Suspense } from 'react'
import Link from 'next/link'
import Script from 'next/script'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  Wallet,
  ShieldCheck,
  Lock,
  Menu,
  Clock,
  Check,
  Phone,
  Sparkles,
  CreditCard,
  HelpCircle,
  UserRound,
} from 'lucide-react'
import { BookingSummary } from '@/components/booking/BookingSummary'
import { BookingProgress } from '@/components/booking/BookingProgress'
import { formatDisplayTime, cleanPointName } from '@/components/booking/TripTimeline'
import { useBookingStore } from '@/lib/booking-store'
import { subscribeToAuth, fetchCurrentProfile, signOutUser, isUserLoggedIn, waitForClientAuthReady } from '@/lib/auth/client-auth'
import { User } from 'firebase/auth'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { openCheckout } from '@/lib/razorpay-client'
import { paymentReducer } from '@/lib/payment-machine'
import {
  savePendingPaymentOrder,
  savePendingPaymentVerify,
  clearPendingPaymentState,
  persistTicketLocally,
  recoverPendingPaymentsClient,
} from '@/lib/payments/recovery'
import type { Passenger as ComponentPassenger } from '@/components/booking/PassengerList'
import { ThemedErrorBanner } from '@/components/ui/ThemedErrorBanner'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import NavDrawer from '@/components/navigation/NavDrawer'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import { todayIST } from '@/lib/time/ist'

function computeTripDuration(dep?: string, arr?: string, fallback = '2h 45m'): string {
  if (!dep || !arr) return fallback
  try {
    const toMinutes = (s: string) => {
      const clean = s.replace(/[^0-9:]/g, '')
      const [h, m] = clean.split(':').map(Number)
      let hours = h || 0
      if (s.toLowerCase().includes('pm') && hours < 12) hours += 12
      if (s.toLowerCase().includes('am') && hours === 12) hours = 0
      return hours * 60 + (m || 0)
    }
    const m1 = toMinutes(dep)
    const m2 = toMinutes(arr)
    const diff = m2 >= m1 ? m2 - m1 : m2 + 24 * 60 - m1
    if (diff <= 0 || isNaN(diff)) return fallback
    const hours = Math.floor(diff / 60)
    const mins = diff % 60
    return `${hours}h ${mins ? `${mins}m` : ''}`.trim()
  } catch {
    return fallback
  }
}

function BookingSummaryContent() {
  const router = useRouter()
  const { lang, isMr } = useUserLanguage()
  const searchParams = useSearchParams()
  const {
    passengers,
    journey,
    boarding,
    dropping,
    pickupSnapshot,
    dropSnapshot,
    holdExpiresAt,
    grp,
    holdToken,
    setHold,
  } = useBookingStore()

  const effectiveRouteId = searchParams?.get('route') || journey.routeId || 'AHM_PUN'
  const effectiveDate = searchParams?.get('date') || journey.date || todayIST()
  const effectiveTripId =
    searchParams?.get('tripId') ||
    (journey.tripId && journey.tripId !== 'TRIP-1' ? journey.tripId : 'AHM_PUN_0600')

  const [paymentState, dispatch] = useReducer(paymentReducer, 'idle')
  const isProceeding = ['creating_order', 'verifying', 'checkout_open', 'success'].includes(paymentState)
  const redirectingToTicketRef = useRef(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [walletAvailablePaise, setWalletAvailablePaise] = useState(0)
  const [useWallet, setUseWallet] = useState(false)
  const [userPhone, setUserPhone] = useState('9890066580')
  const [userEmail, setUserEmail] = useState('care@udaytravel.in')
  const [expired, setExpired] = useState(false)

  // Navigation Drawer state
  const [sheet, setSheet] = useState(false)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [userProfile, setUserProfile] = useState<{ name?: string } | null>(null)

  // Fetch current user profile & wallet balance, and enforce login + active hold guard
  useEffect(() => {
    let active = true
    async function loadWallet() {
      try {
        const headers = await getApiAuthHeaders()
        const res = await fetch('/api/wallet', { headers })
        if (res.ok && active) {
          const data = await res.json()
          const avail = Number(data.availablePaise) || 0
          setWalletAvailablePaise(avail)
          if (avail > 0) {
            setUseWallet(true)
          }
        }
      } catch {
        // Safe catch for wallet fetch
      }
    }

    let authResolved = false
    const redirectLogin = () => {
      const dest =
        typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/booking/summary'
      router.replace(`/login?redirect=${encodeURIComponent(dest)}`)
    }

    void waitForClientAuthReady().then((restored) => {
      authResolved = true
      if (!active) return
      if (restored && !restored.isAnonymous) {
        setCurrentUser(restored)
      } else if (!isUserLoggedIn(restored)) {
        redirectLogin()
      }
    })

    const unsub = subscribeToAuth(async (u) => {
      if (!active) return
      setCurrentUser(u)
      if (u && !u.isAnonymous) {
        if (u.phoneNumber) setUserPhone(u.phoneNumber)
        if (u.email) setUserEmail(u.email)
        try {
          const [, profileRes] = await Promise.all([loadWallet(), fetchCurrentProfile()])
          if (active && profileRes?.profile) {
            setUserProfile(profileRes.profile)
            if (profileRes.profile.mobile) setUserPhone(profileRes.profile.mobile)
            if (profileRes.profile.email) setUserEmail(profileRes.profile.email)
          }
        } catch {}
      } else if (u === null && authResolved && !isUserLoggedIn()) {
        redirectLogin()
      }
    })
    return () => {
      active = false
      unsub()
    }
  }, [router])

  // Block direct URL navigation to /booking/summary without an active seat hold & passenger details
  // Never redirect back to /availability once payment succeeded or ticket redirect is underway
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (redirectingToTicketRef.current || paymentState === 'success' || paymentState === 'verifying') {
      return
    }
    const storeState = useBookingStore.getState()
    const hasHold = Boolean(storeState.grp && storeState.holdToken)
    const paxList = storeState.passengers || []
    const hasSeats = paxList.length > 0 && paxList.every((p) => Boolean(p?.seatId))
    if (!hasHold || !hasSeats) {
      router.replace('/availability')
    }
  }, [grp, holdToken, passengers, paymentState, router])

  const handleLogout = async () => {
    try {
      await signOutUser()
      setCurrentUser(null)
      setUserProfile(null)
      setSheet(false)
    } catch {
      // Safe catch for logout
    }
  }

  const [secondsLeft, setSecondsLeft] = useState(0)

  useEffect(() => {
    if (!grp || !holdToken || !holdExpiresAt) {
      setSecondsLeft(0)
      return
    }

    const updateCountdown = () => {
      const remaining = Math.max(0, Math.ceil((holdExpiresAt - Date.now()) / 1000))
      setSecondsLeft(remaining)
      setExpired(remaining === 0)
    }

    updateCountdown()
    const interval = setInterval(updateCountdown, 1000)
    return () => clearInterval(interval)
  }, [grp, holdToken, holdExpiresAt])

  // Auto-detect if booking is already confirmed for this group (e.g. user completed payment and refreshed or returned)
  useEffect(() => {
    const currentGrp = grp
    if (!currentGrp) return
    let active = true
    async function checkConfirmed() {
      if (!currentGrp) return
      try {
        await recoverPendingPaymentsClient().catch(() => null)
        const headers = await getApiAuthHeaders()
        const res = await fetch(`/api/bookings?grp=${encodeURIComponent(currentGrp)}`, { headers })
        if (res.ok) {
          const data = await res.json()
          const matched = (data.tickets || []).find((t: any) => t.grp === currentGrp && t.status === 'CONFIRMED')
          if (matched && matched.ticketNo && active) {
            const ticketUid = matched.uid || matched.userId
            // Strictly guard: only redirect if the confirmed ticket belongs to the current user
            if (ticketUid && (!currentUser || ticketUid !== currentUser.uid)) {
              return
            }
            persistTicketLocally(matched)
            clearPendingPaymentState(currentGrp)
            redirectingToTicketRef.current = true
            useBookingStore.getState().clear()
            router.replace(`/ticket/${encodeURIComponent(matched.ticketNo)}`)
          }
        }
      } catch {}
    }
    checkConfirmed()
    return () => { active = false }
  }, [grp, currentUser, router])

  // Format date helper
  const tripDate = effectiveDate
    ? new Date(effectiveDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : todayIST()

  // Map passengers cleanly from booking store (never synthesize hardcoded fallback identity)
  const selectedList = useBookingStore.getState().selected || []
  const activePassengers: ComponentPassenger[] =
    passengers && passengers.length > 0
      ? passengers.map((p, idx) => {
          let seat = p.seatId || selectedList[idx] || ''
          seat = seat.replace(/^Seat\s*/i, '').trim().toUpperCase()
          return {
            name: p.name?.trim() || `Passenger ${idx + 1}`,
            gender: (p.gender === 'woman' ? 'FEMALE' : 'MALE') as 'MALE' | 'FEMALE' | 'OTHER',
            age: parseInt(p.age, 10) || 25,
            seatNo: seat,
          }
        })
      : []

  const pricePerSeat = journey.fare || 200
  const totalRupees = pricePerSeat * activePassengers.length
  const totalPaise = totalRupees * 100

  const walletBalanceRupees = walletAvailablePaise / 100
  const walletDeductionPaise = useWallet
    ? Math.min(totalPaise, walletAvailablePaise)
    : 0
  const walletDeductionRupees = walletDeductionPaise / 100
  const remainingPayableRupees = Math.max(0, totalRupees - walletDeductionRupees)
  const isFullWalletCoverage = useWallet && walletAvailablePaise >= totalPaise

  const ctaButtonText = expired
    ? 'Session Expired'
    : isProceeding
    ? isFullWalletCoverage
      ? 'Confirming Booking from Wallet...'
      : 'Opening Secure Payment...'
    : isFullWalletCoverage
    ? `Pay ₹${totalRupees} from Wallet`
    : useWallet && walletDeductionRupees > 0
    ? `Pay ₹${remainingPayableRupees} via Razorpay (₹${walletDeductionRupees} from Wallet)`
    : `Proceed to Pay ₹${totalRupees}`

  const isFromPune = (journey.from || '').toLowerCase().includes('pune')
  const isToPune = (journey.to || '').toLowerCase().includes('pune')

  const tripData = {
    departure: {
      time: formatDisplayTime(journey.departure, '07:00 AM'),
      date: tripDate,
      place: journey.from || (isToPune ? 'Ahilyanagar' : 'Pune'),
      boardingPoint:
        cleanPointName(pickupSnapshot?.name || boarding) ||
        (isFromPune ? 'Sangamwadi' : 'Office'),
      boardingMapUrl: pickupSnapshot?.mapUrl,
    },
    arrival: {
      time: formatDisplayTime(journey.arrival, '11:00 AM'),
      date: tripDate,
      place: journey.to || (isFromPune ? 'Ahilyanagar' : 'Pune'),
      dropPoint:
        cleanPointName(dropSnapshot?.name || dropping) ||
        (isToPune ? 'Wakadewadi' : 'Ekveera Chowk'),
      dropMapUrl: dropSnapshot?.mapUrl,
    },
    duration: journey.duration || computeTripDuration(journey.departure, journey.arrival, '2h 45m'),
  }

  const handleExpire = useCallback(() => {
    // Never expire if payment is in progress or succeeded!
    if (isProceeding || paymentState !== 'idle') return
    setExpired(true)
    setStatusMessage('⚠️ Hold session expired! Please re-select your seats.')
  }, [isProceeding, paymentState])

  const isSandboxDevMode =
    process.env.NODE_ENV !== 'production' &&
    !(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_') &&
    process.env.NEXT_PUBLIC_RAZORPAY_MODE !== 'live'
  const isLiveRazorpay =
    (process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_') ||
    process.env.NEXT_PUBLIC_RAZORPAY_MODE === 'live'

  const redirectToConfirmedTicket = useCallback((verifyPayload: any) => {
    const destTicket = verifyPayload?.ticketNo || verifyPayload?.pnr || verifyPayload?.ticket?.ticketNo
    if (!destTicket || typeof destTicket !== 'string') {
      throw new Error('Ticket confirmation succeeded, but no ticket number was returned.')
    }
    redirectingToTicketRef.current = true
    dispatch({ type: 'SUCCESS' })
    if (typeof window !== 'undefined') {
      try {
        if (verifyPayload?.ticket) {
          persistTicketLocally(verifyPayload.ticket)
        } else {
          persistTicketLocally({ ticketNo: destTicket, grp: verifyPayload?.grp })
        }
        clearPendingPaymentState(verifyPayload?.grp || grp)
      } catch {}
    }
    useBookingStore.getState().clear()
    if (typeof window !== 'undefined') {
      router.replace(`/ticket/${encodeURIComponent(destTicket)}`)
    }
  }, [router, grp])

  const handleProceed = async () => {
    if (expired) {
      setStatusMessage('⚠️ Booking session expired. Please reselect your seats.')
      return
    }

    const currentGrp = grp || `grp_dev_${Date.now()}`
    const currentHoldToken = holdToken || 'dev_hold_token'

    dispatch({ type: 'CREATE' })
    setStatusMessage(null)

    try {
      const headers = await getApiAuthHeaders()
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          grp: currentGrp,
          holdToken: currentHoldToken,
          useWallet,
          passengers: activePassengers.map((p) => ({
            seat: p.seatNo,
            name: p.name,
            age: p.age,
            gender: p.gender === 'FEMALE' ? 'female' : 'male',
          })),
          contactMobile: userPhone,
          routeId: effectiveRouteId,
          tripId: effectiveTripId,
          travelDate: effectiveDate,
          busName: journey.busName && !journey.busName.includes('Uday Express') ? journey.busName : 'Uday Bus',
          pickup: pickupSnapshot || {
            pointId: '',
            name: boarding || 'Office',
            pickupTime: journey.departure || '06:00',
          },
          drop: dropSnapshot || {
            pointId: '',
            name: dropping || 'Wakadewadi',
          },
        }),
      })

      const orderData = await orderRes.json()
      if (!orderRes.ok) {
        throw new Error(orderData.error?.message || 'Failed to prepare payment')
      }
      if (holdToken && typeof orderData.expiresAt === 'number') {
        setHold(currentGrp, holdToken, orderData.expiresAt)
      }

      // If fully covered by wallet (payablePaise === 0)
      if (orderData.razorpayPaise === 0 || orderData.orderId === 'INTERNAL_WALLET_ONLY') {
        dispatch({ type: 'VERIFY' })
        savePendingPaymentOrder({ grp: currentGrp, orderId: 'INTERNAL_WALLET_ONLY', uid: currentUser?.uid })
        const verifyRes = await fetch('/api/payments/verify', {
          method: 'POST',
          headers,
          keepalive: true,
          body: JSON.stringify({ grp: currentGrp }),
        })
        const verifyData = await verifyRes.json()
        if (!verifyRes.ok) {
          throw new Error(verifyData.error?.message || 'Failed to finalize booking')
        }
        redirectToConfirmedTicket(verifyData)
        return
      }

      // Persist pending order before launching Razorpay so navigating back still allows automatic ticket reconciliation
      savePendingPaymentOrder({
        grp: currentGrp,
        orderId: orderData.orderId,
        uid: currentUser?.uid,
      })

      // External Razorpay Checkout
      dispatch({ type: 'CHECKOUT' })
      openCheckout({
        key: orderData.keyId,
        order_id: orderData.orderId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'Uday Travels',
        description: `${journey.from || 'Ahilyanagar'} → ${journey.to || 'Pune'} · Seats ${activePassengers.map((p) => p.seatNo).join(', ')}`,
        prefill: {
          name: activePassengers[0]?.name || 'Passenger',
          contact: (userPhone || '9890066580').replace(/\D/g, '').slice(-10),
          email: userEmail || 'care@udaytravel.in',
        },
        theme: { color: '#F8B018' },
        modal: {
          ondismiss: async () => {
            // Before assuming user cancelled, verify if Razorpay captured payment before dismissal/back gesture
            try {
              const recovered = await recoverPendingPaymentsClient()
              if (recovered?.ticketNo) {
                redirectToConfirmedTicket(recovered)
                return
              }
              const headers = await getApiAuthHeaders()
              const chk = await fetch(`/api/bookings?grp=${encodeURIComponent(currentGrp)}`, { headers })
              if (chk.ok) {
                const chkData = await chk.json().catch(() => null)
                const confirmedTicket = (chkData?.tickets || []).find(
                  (t: any) => t?.grp === currentGrp && t?.ticketNo
                )
                if (confirmedTicket) {
                  redirectToConfirmedTicket({ ticketNo: confirmedTicket.ticketNo, ticket: confirmedTicket, grp: currentGrp })
                  return
                }
              }
            } catch {}

            dispatch({ type: 'DISMISS' })
            clearPendingPaymentState(currentGrp)
            setStatusMessage('Payment cancelled. Your seats are still held.')
            // Release temporary wallet hold so balance is immediately available
            getApiAuthHeaders().then((headers) => {
              fetch('/api/wallet/release-hold', {
                method: 'POST',
                headers,
                keepalive: true,
                body: JSON.stringify({ grp: currentGrp }),
              }).catch(() => {})
            })
          },
        },
        onPaymentFailed: (errRes) => {
          dispatch({ type: 'FAILED' })
          clearPendingPaymentState(currentGrp)
          const errorMsg =
            errRes.error?.description || 'Payment was declined by gateway.'
          setStatusMessage(errorMsg)
          getApiAuthHeaders().then((headers) => {
            fetch('/api/wallet/release-hold', {
              method: 'POST',
              headers,
              keepalive: true,
              body: JSON.stringify({ grp: currentGrp }),
            }).catch(() => {})
          })
        },
        handler: async (response) => {
          dispatch({ type: 'VERIFY' })
          setStatusMessage(null)
          savePendingPaymentVerify({
            grp: currentGrp,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          })
          try {
            const verifyHeaders = await getApiAuthHeaders()
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: verifyHeaders,
              keepalive: true,
              body: JSON.stringify({
                grp: currentGrp,
                ...response,
              }),
            })
            const verifyResult = await verifyRes.json()
            if (!verifyRes.ok) {
              throw new Error(verifyResult.error?.message || 'Payment verification failed')
            }
            redirectToConfirmedTicket(verifyResult)
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Verification failed'
            dispatch({ type: 'FAILED' })
            setStatusMessage(msg)
          }
        },
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payment initialization failed'
      dispatch({ type: 'FAILED' })
      setStatusMessage(msg)
    }
  }

  const handleInstantTestPay = async () => {
    if (expired) {
      setStatusMessage('⚠️ Booking session expired. Please reselect your seats.')
      return
    }

    const currentGrp = grp || `grp_dev_${Date.now()}`
    const currentHoldToken = holdToken || 'dev_hold_token'

    dispatch({ type: 'CREATE' })
    setStatusMessage(null)

    try {
      const headers = await getApiAuthHeaders()
      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          grp: currentGrp,
          holdToken: currentHoldToken,
          useWallet: false,
          passengers: activePassengers.map((p) => ({
            seat: p.seatNo,
            name: p.name,
            age: p.age,
            gender: p.gender === 'FEMALE' ? 'female' : 'male',
          })),
          contactMobile: userPhone,
          routeId: effectiveRouteId,
          tripId: effectiveTripId,
          travelDate: effectiveDate,
          busName: journey.busName && !journey.busName.includes('Uday Express') ? journey.busName : 'Uday Bus',
          pickup: pickupSnapshot || {
            pointId: '',
            name: boarding || 'Office',
            pickupTime: journey.departure || '06:00',
          },
          drop: dropSnapshot || {
            pointId: '',
            name: dropping || 'Wakadewadi',
          },
        }),
      })

      const orderData = await orderRes.json()
      if (!orderRes.ok) {
        throw new Error(orderData.error?.message || 'Failed to prepare payment')
      }
      if (holdToken && typeof orderData.expiresAt === 'number') {
        setHold(currentGrp, holdToken, orderData.expiresAt)
      }

      dispatch({ type: 'VERIFY' })
      const verifyHeaders = await getApiAuthHeaders()
      const verifyRes = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: verifyHeaders,
        body: JSON.stringify({
          grp: currentGrp,
          razorpay_payment_id: `pay_test_${Date.now()}`,
          razorpay_order_id: orderData.orderId,
          razorpay_signature: `mock_signature_${Date.now()}`,
        }),
      })

      const verifyData = await verifyRes.json()
      if (!verifyRes.ok) {
        throw new Error(verifyData.error?.message || 'Failed to finalize booking')
      }

      redirectToConfirmedTicket(verifyData)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Instant test payment failed'
      dispatch({ type: 'FAILED' })
      setStatusMessage(msg)
    }
  }

  const mins = Math.floor(secondsLeft / 60)
  const secs = secondsLeft % 60
  const formattedHoldTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`

  return (
    <main className="account-page seats-flow min-h-screen bg-[#F8F9FA] flex flex-col justify-between font-jakarta">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      {/* Top Header Navigation matching Choose Your Journey theme */}
      <header className="availability-header account-header sticky top-0 z-50 bg-white border-b border-gray-200 shadow-xs flex items-center justify-between px-3 sm:px-6">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/seats" className="account-back" aria-label="Back to seat selection">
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
          <button
            type="button"
            onClick={() => setSheet((prev) => !prev)}
            aria-label={sheet ? (isMr ? 'मेनू बंद करा' : 'Close menu') : (isMr ? 'मेनू उघडा' : 'Open menu')}
            className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
          >
            <Menu size={24} />
          </button>
        </div>
      </header>

      {/* Booking Progress Bar */}
      <BookingProgress currentStep={3} />

      {/* Cityscape Hero Banner with CHOOSE YOUR JOURNEY matching Availability Page */}
      <section className="seats-hero availability-hero relative" aria-label={isMr ? 'तिकीट सारांश' : 'Booking Summary Hero'}>
        <div className="seats-hero-overlay availability-hero-overlay" />
        <div className="availability-hero-copy">
          {isMr ? (
            <h1>
              तुमचा प्रवास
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
          <span className="sr-only">BOOKING SUMMARY.</span>
        </div>


      </section>

      {/* Booking Shell overlapping hero */}
      <section className="booking-shell -mt-6 sm:-mt-8 relative z-10 w-full max-w-[620px] lg:max-w-5xl mx-auto px-3 sm:px-4 lg:px-8 pb-16 flex-1">
        {/* Route & Trip Subheading Pill / Info Bar */}
        <div className="flex items-center justify-between mb-4 px-3.5 py-2 bg-white/95 backdrop-blur-xs rounded-xl border border-gray-200/90 shadow-2xs text-xs font-bold text-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#F8B018]" />
            <span className="tracking-wide uppercase font-mono">{isMr ? 'तिकीट तपशील तपासा' : 'BOOKING SUMMARY'}</span>
          </div>
          <span className="text-slate-600 font-medium">
            {cityLabel(journey?.from || 'Ahilyanagar', lang)} → {cityLabel(journey?.to || 'Pune', lang)} ·{' '}
            {isMr ? dateLabel(effectiveDate, 'mr') : tripDate} · {journey?.busName || (isMr ? 'उदय एक्सप्रेस' : 'Express Coach')}
          </span>
        </div>
        {grp && holdToken && secondsLeft > 0 && (
          <div
            className="mb-4 inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-gray-950 bg-[#F8B018] px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full shadow-sm border border-yellow-300 shrink-0 font-jakarta"
            role="timer"
            aria-live="polite"
            aria-label={isMr ? `वेळ बाकी ${formattedHoldTime}` : `Hold expires in ${formattedHoldTime}`}
          >
            <Clock size={14} className="text-gray-950 stroke-[2.5]" />
            <span>{isMr ? `सीट राखून ठेवण्याची वेळ: ${formattedHoldTime}` : `Hold expires in ${formattedHoldTime}`}</span>
          </div>
        )}
        {/* Status Notice Banner (if triggered) */}
        {statusMessage && (
          <div className="mb-4">
            <ThemedErrorBanner
              title="Booking Notice"
              message={statusMessage}
              onDismiss={() => setStatusMessage(null)}
              variant={paymentState === 'failed' ? 'error' : 'warning'}
            />
            {(statusMessage.toLowerCase().includes('another user') ||
              statusMessage.toLowerCase().includes('not found') ||
              statusMessage.toLowerCase().includes('expired')) && (
              <div className="mt-2.5 p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between gap-3">
                <p className="text-xs text-amber-950 font-semibold">
                  Your seat hold session changed or expired. Reselect seats to start a fresh checkout hold.
                </p>
                <Link
                  href="/seats"
                  className="px-3.5 py-2 bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-bold text-xs rounded-lg shrink-0 whitespace-nowrap"
                >
                  Reselect Seats
                </Link>
              </div>
            )}
            {isSandboxDevMode &&
              (statusMessage.toLowerCase().includes('declined') ||
                statusMessage.toLowerCase().includes('failed') ||
                paymentState === 'failed') &&
              !statusMessage.toLowerCase().includes('another user') &&
              !statusMessage.toLowerCase().includes('not found') && (
              <div className="mt-2.5 p-3.5 bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-400 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                <div className="text-xs text-amber-950 font-medium">
                  <span className="font-extrabold text-amber-900 block text-sm">Testing in Razorpay Sandbox?</span>
                  Razorpay rejects personal UPI apps in Test Mode. You can complete this test booking right now with 1-click test confirmation:
                </div>
                <button
                  type="button"
                  onClick={handleInstantTestPay}
                  disabled={isProceeding}
                  className="w-full sm:w-auto px-4 py-2.5 bg-[#F8B018] hover:bg-[#E5A010] active:scale-95 text-[#0B0F19] font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shrink-0 shadow-md transition-all cursor-pointer border border-amber-300"
                >
                  <Sparkles size={14} className="fill-[#0B0F19]" />
                  <span>⚡ Complete ₹{totalRupees} Test Booking</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Main Booking Summary Card Component */}
        <div data-tour="payment-section">
        <BookingSummary
          holdSeconds={secondsLeft}
          pricePerSeat={pricePerSeat}
          trip={tripData}
          passengers={activePassengers}
          contact={{
            phone: userPhone,
            email: userEmail,
          }}
          walletDiscount={walletDeductionRupees}
          proceedButtonText={ctaButtonText}
          isProceeding={isProceeding}
          onExpire={handleExpire}
          onProceed={handleProceed}
          onInstantTestPay={isSandboxDevMode ? handleInstantTestPay : undefined}
          isLiveMode={isLiveRazorpay}
        >
          {/* Payment Methods Selection matching User Mockup */}
          <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-3 font-jakarta">
            <div className="flex items-center justify-between pb-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <CreditCard size={15} className="text-amber-600" />
                <span>{isMr ? 'पेमेंट पद्धत निवडा' : 'CHOOSE PAYMENT METHOD'}</span>
              </h4>
            </div>

            {/* Option 1: Razorpay Secure (Selected by default) */}
            <div
              onClick={() => setUseWallet(false)}
              className={`p-3.5 sm:p-4 rounded-xl border-2 transition-all cursor-pointer ${
                !useWallet
                  ? 'border-[#F8B018] bg-white shadow-xs'
                  : 'border-slate-200 bg-white hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      !useWallet
                        ? 'border-4 border-[#F8B018] bg-[#F8B018] ring-2 ring-amber-300/30'
                        : 'border-2 border-slate-300 bg-white'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 block leading-tight">
                        {isMr ? 'सुरक्षित ऑनलाईन पेमेंट (Razorpay)' : 'Razorpay Secure'}
                      </span>
                      {!isLiveRazorpay ? (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300/80">
                          {isMr ? 'टेस्ट मोड' : 'Test Mode'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300/80">
                          {isMr ? 'लाइव्ह पेमेंट' : 'Live'}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500 font-medium block mt-0.5">
                      {isMr ? 'UPI / कार्ड / नेटबँकिंग' : 'UPI / Cards / NetBanking'}
                    </span>
                  </div>
                </div>

                <span className="text-base font-black font-mono text-slate-900">
                  ₹{totalRupees}
                </span>
              </div>
            </div>

            {/* Option 2: Uday Travels Wallet */}
            <div
              onClick={() => {
                if (walletAvailablePaise > 0) setUseWallet(true)
              }}
              className={`p-3.5 sm:p-4 rounded-xl border transition-all ${
                walletAvailablePaise > 0
                  ? useWallet
                    ? 'border-[#F8B018] bg-white shadow-xs cursor-pointer'
                    : 'border-slate-200 bg-white hover:border-amber-300 cursor-pointer'
                  : 'border-slate-200 bg-slate-50/50 opacity-75 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      useWallet && walletAvailablePaise > 0
                        ? 'border-4 border-[#F8B018] bg-[#F8B018] ring-2 ring-amber-300/30'
                        : 'border-2 border-slate-300 bg-white'
                    }`}
                  />
                  <div>
                    <span className="text-sm font-bold text-slate-700 block leading-tight">
                      {isMr ? 'उदय ट्रॅव्हल्स वॉलेट' : 'Uday Travels Wallet'}
                    </span>
                    <span className="text-xs text-slate-400 font-medium block mt-0.5">
                      {isMr
                        ? `शिल्लक: ₹${walletBalanceRupees.toFixed(2)}`
                        : `Balance: ₹${walletBalanceRupees.toFixed(2)} · Low balance`}
                    </span>
                  </div>
                </div>

                <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase bg-slate-100 px-2 py-0.5 rounded">
                  {walletAvailablePaise > 0
                    ? isFullWalletCoverage
                      ? (isMr ? '१००% वॉलेट' : '100% Wallet')
                      : `-₹${walletDeductionRupees}`
                    : (isMr ? 'उपलब्ध नाही' : 'UNAVAILABLE')}
                </span>
              </div>
            </div>
          </section>
        </BookingSummary>
        </div>

        {/* Support & Help Link */}
        <div className="mt-6 text-center text-xs text-gray-500 pb-6">
          <p className="font-semibold text-gray-700">{isMr ? 'तिकीट बुकिंगमध्ये मदत हवी का?' : 'Need help with your booking?'}</p>
          <p className="mt-1 flex items-center justify-center gap-1.5 flex-wrap">
            <span>{isMr ? '२४ तास हेल्पलाईनवर कॉल करा:' : 'Call 24/7 Helpline:'}</span>
            <a href="tel:+919403697061" className="font-bold text-amber-700 hover:underline">
              +91 94036 97061
            </a>
            <span>·</span>
            <Link href="/help" className="font-bold text-amber-700 hover:underline">
              {isMr ? 'मदत केंद्र' : 'Help Center'}
            </Link>
          </p>
        </div>
      </section>

      {/* Minimal Verification & Confirmation Overlay */}
      {(paymentState === 'verifying' || paymentState === 'success') && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl px-7 py-8 max-w-[320px] w-full text-center shadow-2xl border border-slate-100 flex flex-col items-center">
            {paymentState === 'verifying' ? (
              <>
                <div
                  className="w-12 h-12 rounded-full border-[3px] border-slate-100 border-t-[#F8B018] animate-spin mb-5"
                  aria-hidden="true"
                />
                <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                  {isMr ? 'पेमेंट तपासत आहे' : 'Confirming payment'}
                </h3>
                <p className="text-xs font-medium text-slate-500 mt-1.5">
                  {isMr ? 'कृपया थोडा वेळ थांबा…' : 'Just a moment…'}
                </p>
              </>
            ) : (
              <>
                <div
                  className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center mb-5 shadow-md shadow-emerald-500/20"
                  aria-hidden="true"
                >
                  <Check size={24} strokeWidth={2.75} />
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 tracking-tight">
                  {isMr ? 'तिकीट बुक झाले' : 'Booking Confirmed'}
                </h3>
                <div className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span
                    className="w-3 h-3 rounded-full border-[1.75px] border-slate-300 border-t-slate-700 animate-spin"
                    aria-hidden="true"
                  />
                  <span>{isMr ? 'तिकीट उघडत आहे…' : 'Opening your ticket…'}</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Navigation Drawer matching User's Mockup in Light Theme */}
      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={userProfile?.name || ''}
        userPhone={userPhone || (userProfile as any)?.mobile || ''}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}

export default function BookingSummaryPage() {
  return (
    <Suspense fallback={<LoadingSplash message="Loading your booking summary..." />}>
      <BookingSummaryContent />
    </Suspense>
  )
}
