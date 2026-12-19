export type MascotPose = 'greeting' | 'guiding' | 'pointing' | 'excited' | 'thumbsUp'

export interface OnboardingTourStep {
  id: 'find-bus' | 'create-account' | 'pickup-drop' | 'seat-selection' | 'payment'
  stepNumber: 1 | 2 | 3 | 4 | 5
  title: string
  dialogue: string
  route: string
  targetSelector: string
  pose: MascotPose
  /** True when the step lives behind authentication or an active seat hold and may need a safe interactive preview for guests */
  supportsPreviewStage?: boolean
}

export const ONBOARDING_STORAGE_KEY = 'uday_onboarding_tour_v1'

export const ONBOARDING_TOTAL_STEPS = 5

export const ONBOARDING_TOUR_STEPS: readonly OnboardingTourStep[] = [
  {
    id: 'find-bus',
    stepNumber: 1,
    title: 'Find Bus',
    dialogue:
      'Hey Traveller! 👋 Enter your departure city, destination and travel date. Click Find Bus to discover available buses for your journey.',
    route: '/',
    targetSelector: '[data-tour="find-bus"]',
    pose: 'greeting',
  },
  {
    id: 'create-account',
    stepNumber: 2,
    title: 'Create Account',
    dialogue:
      'Create your account or log in to continue your booking and easily manage your tickets.',
    route: '/account',
    targetSelector: '[data-tour="create-account"]',
    pose: 'guiding',
  },
  {
    id: 'pickup-drop',
    stepNumber: 3,
    title: 'Choose Pickup & Drop',
    dialogue:
      'Choose your preferred boarding and dropping points for a convenient and comfortable journey.',
    route: '/passengers',
    targetSelector: '[data-tour="pickup-drop"]',
    pose: 'pointing',
    supportsPreviewStage: true,
  },
  {
    id: 'seat-selection',
    stepNumber: 4,
    title: 'Choose Seat or Use Suggestion',
    dialogue:
      'Choose your favourite available seat or use our Seat Suggestion feature to find a suitable seat for your journey.',
    route: '/seats',
    targetSelector: '[data-tour="seat-selection"]',
    pose: 'excited',
    supportsPreviewStage: true,
  },
  {
    id: 'payment',
    stepNumber: 5,
    title: 'Payment',
    dialogue:
      'Review your journey details, choose your preferred payment method and complete your payment to confirm your ticket.',
    route: '/booking/summary',
    targetSelector: '[data-tour="payment-section"]',
    pose: 'thumbsUp',
    supportsPreviewStage: true,
  },
]

const FIRST_STEP: OnboardingTourStep = {
  id: 'find-bus',
  stepNumber: 1,
  title: 'Find Bus',
  dialogue:
    'Hey Traveller! 👋 Enter your departure city, destination and travel date. Click Find Bus to discover available buses for your journey.',
  route: '/',
  targetSelector: '[data-tour="find-bus"]',
  pose: 'greeting',
}

export function getTourStep(index: number): OnboardingTourStep {
  const clamped = Math.max(0, Math.min(ONBOARDING_TOUR_STEPS.length - 1, index))
  return ONBOARDING_TOUR_STEPS[clamped] ?? ONBOARDING_TOUR_STEPS[0] ?? FIRST_STEP
}

const TOUR_EXCLUDED_PREFIXES = ['/admin', '/driver', '/razorpay-test', '/ticket']

export function isTourEligibleRoute(pathname: string | null): boolean {
  const path = pathname || '/'
  return !TOUR_EXCLUDED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

export type OnboardingPersistedState = 'completed' | 'dismissed' | null

export function readOnboardingState(): OnboardingPersistedState {
  if (typeof window === 'undefined') return null
  try {
    const val = window.localStorage.getItem(ONBOARDING_STORAGE_KEY)
    if (val === 'completed' || val === 'dismissed') return val
    return null
  } catch {
    return null
  }
}

export function persistOnboardingState(state: 'completed' | 'dismissed'): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, state)
  } catch {
    // Ignore storage quota / private mode failures gracefully
  }
}

export function clearOnboardingState(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(ONBOARDING_STORAGE_KEY)
  } catch {
    // Ignore
  }
}
