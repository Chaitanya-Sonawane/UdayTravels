import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import {
  ONBOARDING_STORAGE_KEY,
  ONBOARDING_TOUR_STEPS,
  ONBOARDING_TOTAL_STEPS,
  clearOnboardingState,
  getTourStep,
  isTourEligibleRoute,
  persistOnboardingState,
  readOnboardingState,
} from '@/lib/onboarding/tour-config'
import { MascotSpotlightOverlay } from '@/components/onboarding/MascotSpotlightOverlay'

describe('Interactive Mascot-Guided Onboarding Tour', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear()
    }
  })

  it('defines strictly 5 onboarding steps with exact required titles and dialogues', () => {
    expect(ONBOARDING_TOTAL_STEPS).toBe(5)
    expect(ONBOARDING_TOUR_STEPS).toHaveLength(5)

    expect(ONBOARDING_TOUR_STEPS[0]).toMatchObject({
      stepNumber: 1,
      title: 'Find Bus',
      route: '/',
      pose: 'greeting',
      dialogue:
        'Hey Traveller! 👋 Enter your departure city, destination and travel date. Click Find Bus to discover available buses for your journey.',
    })
    expect(ONBOARDING_TOUR_STEPS[1]).toMatchObject({
      stepNumber: 2,
      title: 'Create Account',
      route: '/account',
      pose: 'guiding',
      dialogue:
        'Create your account or log in to continue your booking and easily manage your tickets.',
    })
    expect(ONBOARDING_TOUR_STEPS[2]).toMatchObject({
      stepNumber: 3,
      title: 'Choose Pickup & Drop',
      route: '/passengers',
      pose: 'pointing',
      dialogue:
        'Choose your preferred boarding and dropping points for a convenient and comfortable journey.',
    })
    expect(ONBOARDING_TOUR_STEPS[3]).toMatchObject({
      stepNumber: 4,
      title: 'Choose Seat or Use Suggestion',
      route: '/seats',
      pose: 'excited',
      dialogue:
        'Choose your favourite available seat or use our Seat Suggestion feature to find a suitable seat for your journey.',
    })
    expect(ONBOARDING_TOUR_STEPS[4]).toMatchObject({
      stepNumber: 5,
      title: 'Payment',
      route: '/booking/summary',
      pose: 'thumbsUp',
      dialogue:
        'Review your journey details, choose your preferred payment method and complete your payment to confirm your ticket.',
    })
  })

  it('ships transparent PNG and WebP mascot assets in public/images/mascot', () => {
    const pngPath = path.join(process.cwd(), 'public/images/mascot/uday-mascot.png')
    const webpPath = path.join(process.cwd(), 'public/images/mascot/uday-mascot.webp')
    expect(fs.existsSync(pngPath)).toBe(true)
    expect(fs.existsSync(webpPath)).toBe(true)
    expect(fs.statSync(pngPath).size).toBeGreaterThan(10000)
  })

  it('wires data-tour targets cleanly across all 5 actual website workflow components', () => {
    const homeCardSrc = fs.readFileSync(
      path.join(process.cwd(), 'components/home/HomeBookingCard.tsx'),
      'utf8'
    )
    const accountSrc = fs.readFileSync(path.join(process.cwd(), 'app/account/page.tsx'), 'utf8')
    const passengersSrc = fs.readFileSync(
      path.join(process.cwd(), 'app/passengers/page.tsx'),
      'utf8'
    )
    const seatsSrc = fs.readFileSync(path.join(process.cwd(), 'app/seats/page.tsx'), 'utf8')
    const summarySrc = fs.readFileSync(
      path.join(process.cwd(), 'app/booking/summary/page.tsx'),
      'utf8'
    )

    expect(homeCardSrc).toContain('data-tour="find-bus"')
    expect(accountSrc).toContain('data-tour="create-account"')
    expect(passengersSrc).toContain('data-tour="pickup-drop"')
    expect(seatsSrc).toContain('data-tour="seat-selection"')
    expect(summarySrc).toContain('data-tour="payment-section"')
  })

  it('persists completion/dismissal state in localStorage when available and excludes admin/driver/ticket routes', () => {
    if (typeof window !== 'undefined' && window.localStorage) {
      expect(readOnboardingState()).toBeNull()
      persistOnboardingState('completed')
      expect(window.localStorage.getItem(ONBOARDING_STORAGE_KEY)).toBe('completed')
      expect(readOnboardingState()).toBe('completed')

      persistOnboardingState('dismissed')
      expect(readOnboardingState()).toBe('dismissed')
      clearOnboardingState()
      expect(readOnboardingState()).toBeNull()
    }

    expect(isTourEligibleRoute('/')).toBe(true)
    expect(isTourEligibleRoute('/account')).toBe(true)
    expect(isTourEligibleRoute('/admin')).toBe(false)
    expect(isTourEligibleRoute('/driver/token123')).toBe(false)
    expect(isTourEligibleRoute('/ticket/UT-AP-123')).toBe(false)
  })

  it('renders Step 1 with Next & Skip Tour, Step 4 preview with Seat Suggestion, and Step 5 with Got It', () => {
    const noop = () => {}

    const step1Html = renderToString(
      <MascotSpotlightOverlay
        step={getTourStep(0)}
        stepIndex={0}
        usePreviewStage={false}
        isExiting={false}
        onNext={noop}
        onPrev={noop}
        onSkip={noop}
        onComplete={noop}
      />
    )
    expect(step1Html).toContain('1<!-- -->/<!-- -->5')
    expect(step1Html).toContain('Find Bus')
    expect(step1Html).toContain('Skip Tour')
    expect(step1Html).toContain('Next')
    expect(step1Html).toContain('/images/mascot/uday-mascot.webp')

    const step4Html = renderToString(
      <MascotSpotlightOverlay
        step={getTourStep(3)}
        stepIndex={3}
        usePreviewStage
        isExiting={false}
        onNext={noop}
        onPrev={noop}
        onSkip={noop}
        onComplete={noop}
      />
    )
    expect(step4Html).toContain('4<!-- -->/<!-- -->5')
    expect(step4Html).toContain('Recommended Seating Option')
    expect(step4Html).toContain('Use suggestion (A1)')

    const step5Html = renderToString(
      <MascotSpotlightOverlay
        step={getTourStep(4)}
        stepIndex={4}
        usePreviewStage
        isExiting={false}
        onNext={noop}
        onPrev={noop}
        onSkip={noop}
        onComplete={noop}
      />
    )
    expect(step5Html).toContain('5<!-- -->/<!-- -->5')
    expect(step5Html).toContain('Got It')
    expect(step5Html).toContain('Proceed to Pay ₹200')
  })
})
