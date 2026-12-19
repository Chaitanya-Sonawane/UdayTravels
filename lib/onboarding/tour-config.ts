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

export const ONBOARDING_TOUR_STEPS: readonly [
  OnboardingTourStep,
  OnboardingTourStep,
  OnboardingTourStep,
  OnboardingTourStep,
  OnboardingTourStep,
] = [
  {
    id: 'find-bus',
    stepNumber: 1,
    title: 'Welcome to Uday Travels!',
    dialogue:
      'Welcome aboard Uday Travels — your smooth, reliable highway companion between Ahilyanagar & Pune! 🚌 Pick your departure city, destination and date, then tap Find Bus to explore rides.',
    route: '/',
    targetSelector: '[data-tour="find-bus"]',
    pose: 'greeting',
  },
  {
    id: 'create-account',
    stepNumber: 2,
    title: 'Create Your Account',
    dialogue:
      'Unlock express checkouts and instant ticket access! ✨ Sign up in seconds or log in here so every pass, refund and trip stays right at your fingertips.',
    route: '/account',
    targetSelector: '[data-tour="create-account"]',
    pose: 'guiding',
  },
  {
    id: 'pickup-drop',
    stepNumber: 3,
    title: 'Choose Pickup & Drop',
    dialogue:
      'Ride smoothly from start to finish! 📍 Pick your closest boarding stop and convenient drop point across Ahilyanagar & Pune — right where it suits you best.',
    route: '/passengers',
    targetSelector: '[data-tour="pickup-drop"]',
    pose: 'pointing',
    supportsPreviewStage: true,
  },
  {
    id: 'seat-selection',
    stepNumber: 4,
    title: 'Pick Seat or Smart Suggest',
    dialogue:
      'Grab the best seat in the coach! 💺 Tap your favourite spot directly or let our Smart Seat Suggestion match you with fresh, comfy seats automatically.',
    route: '/seats',
    targetSelector: '[data-tour="seat-selection"]',
    pose: 'excited',
    supportsPreviewStage: true,
  },
  {
    id: 'payment',
    stepNumber: 5,
    title: 'Quick & Secure Payment',
    dialogue:
      'Almost on the road! 🎉 Double-check your trip summary, pay safely via UPI, Card, NetBanking or Wallet, and lock in your confirmed e-ticket in seconds.',
    route: '/booking/summary',
    targetSelector: '[data-tour="payment-section"]',
    pose: 'thumbsUp',
    supportsPreviewStage: true,
  },
]

export function getTourStep(index: number): OnboardingTourStep {
  const clamped = Math.max(0, Math.min(ONBOARDING_TOUR_STEPS.length - 1, index))
  return ONBOARDING_TOUR_STEPS[clamped] ?? ONBOARDING_TOUR_STEPS[0]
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
