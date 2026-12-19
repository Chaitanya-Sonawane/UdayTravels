'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Compass } from 'lucide-react'
import {
  ONBOARDING_TOUR_STEPS,
  getTourStep,
  isTourEligibleRoute,
  persistOnboardingState,
  readOnboardingState,
  type OnboardingPersistedState,
} from '@/lib/onboarding/tour-config'
import { isUserLoggedIn } from '@/lib/auth/client-auth'
import { useBookingStore } from '@/lib/booking-store'
import { isNativeCapacitor } from '@/lib/native/capacitor-bridge'
import { MascotSpotlightOverlay } from '@/components/onboarding/MascotSpotlightOverlay'

interface OnboardingTourContextValue {
  isOpen: boolean
  currentStepIndex: number
  persistedState: OnboardingPersistedState
  startTour: (startIndex?: number) => void
  nextStep: () => void
  prevStep: () => void
  skipTour: () => void
  completeTour: () => void
}

const OnboardingTourContext = createContext<OnboardingTourContextValue>({
  isOpen: false,
  currentStepIndex: 0,
  persistedState: null,
  startTour: () => {},
  nextStep: () => {},
  prevStep: () => {},
  skipTour: () => {},
  completeTour: () => {},
})

export function useOnboardingTour() {
  return useContext(OnboardingTourContext)
}

export function OnboardingTourProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname() || '/'

  const [isOpen, setIsOpen] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  const [currentStepIndex, setCurrentStepIndex] = useState(0)
  const [usePreviewStage, setUsePreviewStage] = useState(false)
  const [persistedState, setPersistedState] = useState<OnboardingPersistedState>('completed')
  const [hydrated, setHydrated] = useState(false)

  const returnUrlRef = useRef<string>('/')
  const returnScrollYRef = useRef<number>(0)
  const autoStartedRef = useRef(false)
  const exitTimerRef = useRef<number | null>(null)

  const currentStep = getTourStep(currentStepIndex)

  const resolveStepDelivery = useCallback(
    (stepIdx: number): { shouldPreview: boolean; targetRoute: string } => {
      const step = getTourStep(stepIdx)
      if (!step.supportsPreviewStage) {
        return { shouldPreview: false, targetRoute: step.route }
      }

      const store = useBookingStore.getState()
      const loggedIn = isUserLoggedIn()

      if (step.id === 'pickup-drop') {
        const hasRealPassengersContext =
          pathname === '/passengers' || (loggedIn && Boolean(store.journey?.tripId))
        return {
          shouldPreview: !hasRealPassengersContext,
          targetRoute: step.route,
        }
      }

      if (step.id === 'seat-selection') {
        const hasRealSeatsContext =
          pathname === '/seats' ||
          (loggedIn && Boolean(store.journey?.tripId) && store.passengers.length > 0)
        return {
          shouldPreview: !hasRealSeatsContext,
          targetRoute: step.route,
        }
      }

      if (step.id === 'payment') {
        const hasRealPaymentContext =
          loggedIn &&
          Boolean(store.grp && store.holdToken) &&
          store.passengers.length > 0 &&
          store.passengers.every((p) => Boolean(p?.seatId))
        return {
          shouldPreview: !hasRealPaymentContext,
          targetRoute: step.route,
        }
      }

      return { shouldPreview: true, targetRoute: step.route }
    },
    [pathname]
  )

  const activateStep = useCallback(
    (stepIdx: number) => {
      const clamped = Math.max(0, Math.min(ONBOARDING_TOUR_STEPS.length - 1, stepIdx))
      const { shouldPreview, targetRoute } = resolveStepDelivery(clamped)
      setUsePreviewStage(shouldPreview)
      setCurrentStepIndex(clamped)

      if (!shouldPreview && typeof window !== 'undefined' && window.location.pathname !== targetRoute) {
        router.push(targetRoute)
      }
    },
    [resolveStepDelivery, router]
  )

  const finishAndRestore = useCallback(
    (finalState: 'completed' | 'dismissed') => {
      if (isExiting) return
      persistOnboardingState(finalState)
      setPersistedState(finalState)
      setIsExiting(true)

      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current)
      }

      exitTimerRef.current = window.setTimeout(() => {
        setIsOpen(false)
        setIsExiting(false)
        setUsePreviewStage(false)

        if (typeof window !== 'undefined') {
          const currentFull = `${window.location.pathname}${window.location.search}`
          const targetReturn = returnUrlRef.current || '/'
          if (currentFull !== targetReturn) {
            router.push(targetReturn)
            window.setTimeout(() => {
              window.scrollTo({ top: returnScrollYRef.current || 0, behavior: 'auto' })
            }, 180)
          } else {
            window.scrollTo({ top: returnScrollYRef.current || 0, behavior: 'smooth' })
          }
        }
      }, 220)
    },
    [isExiting, router]
  )

  const startTour = useCallback(
    (startIndex = 0) => {
      if (!isTourEligibleRoute(pathname)) return
      if (typeof window !== 'undefined') {
        returnUrlRef.current = `${window.location.pathname}${window.location.search}`
        returnScrollYRef.current = window.scrollY
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current)
      }
      setIsExiting(false)
      setIsOpen(true)
      activateStep(startIndex)
    },
    [pathname, activateStep]
  )

  const nextStep = useCallback(() => {
    if (currentStepIndex >= ONBOARDING_TOUR_STEPS.length - 1) {
      finishAndRestore('completed')
      return
    }
    activateStep(currentStepIndex + 1)
  }, [currentStepIndex, activateStep, finishAndRestore])

  const prevStep = useCallback(() => {
    if (currentStepIndex <= 0) return
    activateStep(currentStepIndex - 1)
  }, [currentStepIndex, activateStep])

  const skipTour = useCallback(() => {
    finishAndRestore('dismissed')
  }, [finishAndRestore])

  const completeTour = useCallback(() => {
    finishAndRestore('completed')
  }, [finishAndRestore])

  // Hydrate persisted state once mounted
  useEffect(() => {
    const stored = readOnboardingState()
    setPersistedState(stored)
    setHydrated(true)
  }, [])

  // Auto-launch strictly for first-time visitors on homepage after initial launch splash finishes
  useEffect(() => {
    if (!hydrated || autoStartedRef.current) return
    if (persistedState !== null) return
    if (pathname !== '/' || !isTourEligibleRoute(pathname)) return
    if (typeof window === 'undefined') return

    let cancelled = false
    let pollTimer = 0
    let settleTimer = 0
    const startedAt = Date.now()

    const checkSplashAndLaunch = () => {
      if (cancelled || autoStartedRef.current) return
      const splashEl = document.querySelector('[role="status"][aria-label="Welcome to Uday Travels..."]')
      const findBusEl = document.querySelector('[data-tour="find-bus"]')
      const timedOut = Date.now() - startedAt > 4800

      if ((!splashEl && findBusEl) || timedOut) {
        autoStartedRef.current = true
        settleTimer = window.setTimeout(() => {
          if (!cancelled && readOnboardingState() === null) {
            startTour(0)
          }
        }, 320)
        return
      }
      pollTimer = window.setTimeout(checkSplashAndLaunch, 140)
    }

    pollTimer = window.setTimeout(checkSplashAndLaunch, 280)

    return () => {
      cancelled = true
      window.clearTimeout(pollTimer)
      window.clearTimeout(settleTimer)
    }
  }, [hydrated, persistedState, pathname, startTour])

  // Ensure tour never runs if user navigates into excluded Admin/Driver/Ticket views
  useEffect(() => {
    if (isOpen && !isTourEligibleRoute(pathname)) {
      setIsOpen(false)
      setUsePreviewStage(false)
    }
  }, [isOpen, pathname])

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current)
    }
  }, [])

  const contextValue = useMemo(
    () => ({
      isOpen,
      currentStepIndex,
      persistedState,
      startTour,
      nextStep,
      prevStep,
      skipTour,
      completeTour,
    }),
    [isOpen, currentStepIndex, persistedState, startTour, nextStep, prevStep, skipTour, completeTour]
  )

  const showReplayPill =
    hydrated &&
    !isOpen &&
    persistedState !== null &&
    pathname === '/' &&
    !isNativeCapacitor()

  return (
    <OnboardingTourContext.Provider value={contextValue}>
      {children}

      {isOpen && (
        <MascotSpotlightOverlay
          step={currentStep}
          stepIndex={currentStepIndex}
          usePreviewStage={usePreviewStage}
          isExiting={isExiting}
          onNext={nextStep}
          onPrev={prevStep}
          onSkip={skipTour}
          onComplete={completeTour}
        />
      )}

      {showReplayPill && (
        <button
          type="button"
          onClick={() => startTour(0)}
          data-testid="replay-onboarding-tour-btn"
          aria-label="Replay Guided Booking Tour"
          title="Replay Guided Booking Tour"
          className="fixed bottom-4 right-4 z-[60] inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full bg-white/95 hover:bg-white text-slate-800 border border-purple-200/90 shadow-lg shadow-slate-950/15 backdrop-blur-sm text-xs font-bold transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
        >
          <span className="w-6 h-6 rounded-full bg-purple-100 border border-purple-200 flex items-center justify-center overflow-hidden shrink-0">
            <img
              src="/images/mascot/uday-mascot.png"
              alt=""
              aria-hidden="true"
              className="w-5 h-5 object-contain"
            />
          </span>
          <Compass size={13} className="text-[#6D28D9]" />
          <span>Booking Guide</span>
        </button>
      )}
    </OnboardingTourContext.Provider>
  )
}
