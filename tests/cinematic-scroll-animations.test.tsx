import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { renderToString } from 'react-dom/server'

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))

vi.mock('@/lib/auth/client-auth', () => ({
  subscribeToAuth: (cb: any) => {
    cb(null)
    return () => {}
  },
  signOutUser: vi.fn(),
  fetchCurrentProfile: vi.fn().mockResolvedValue(null),
  hasDeviceAccount: () => false,
  isUserLoggedIn: () => false,
}))

vi.mock('@/lib/client/site-settings', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/client/site-settings')>()
  return {
    ...actual,
  }
})

import {
  ANIMATION_DEFAULTS,
  getClipPathInsets,
  getDirectionOffsets,
  getParallaxPercentForLayer,
} from '@/lib/animations/config'
import {
  SmoothScrollProvider,
  ImageReveal,
  CinematicTransition,
  ScrollParallax,
  StickyImageSequence,
  MaskedTextReveal,
  StaggeredCards,
  SectionTransition,
  ScrollSnap,
} from '@/components/animations'
import { UserLanguageProvider } from '@/lib/i18n/user-language'
import PremiumTravelExperienceSection from '@/components/home/PremiumTravelExperienceSection'
import AlternatingInfoSection from '@/components/home/AlternatingInfoSection'
import DarkThemeStatsSection from '@/components/home/DarkThemeStatsSection'
import BlackThemeFooter from '@/components/footer/BlackThemeFooter'

describe('Premium Cinematic Scroll-Driven Animation System', () => {
  it('provides calibrated Apple/Awwwards-style timing, scrub, parallax, and clip-path defaults', () => {
    expect(ANIMATION_DEFAULTS.duration.fast).toBeGreaterThanOrEqual(0.8)
    expect(ANIMATION_DEFAULTS.duration.cinematic).toBeLessThanOrEqual(1.2)
    expect(ANIMATION_DEFAULTS.scrub.responsive).toBeGreaterThanOrEqual(0.8)
    expect(ANIMATION_DEFAULTS.scrub.silky).toBeLessThanOrEqual(1.5)
    expect(ANIMATION_DEFAULTS.imageScale.from).toBe(1.1)
    expect(ANIMATION_DEFAULTS.parallaxIntensity.background).toBe(0.1)
    expect(ANIMATION_DEFAULTS.parallaxIntensity.foreground).toBe(0.15)
    expect(ANIMATION_DEFAULTS.stagger.tight).toBeGreaterThanOrEqual(0.08)

    const clipUp = getClipPathInsets('up')
    expect(clipUp.from).toContain('inset(')
    expect(clipUp.to).toBe('inset(0% 0% 0% 0% round 0px)')

    const offsetLeft = getDirectionOffsets('left', 60)
    expect(offsetLeft).toEqual({ x: 60, y: 0 })

    expect(getParallaxPercentForLayer('background')).toBe(0.1)
    expect(getParallaxPercentForLayer('foreground')).toBe(0.15)
    expect(getParallaxPercentForLayer('image', 0.12)).toBe(0.12)
  })

  it('exports all 9 reusable modular animation components and renders SSR safely without layout breaks', () => {
    const html = renderToString(
      <SmoothScrollProvider>
        <ScrollSnap />
        <SectionTransition>
          <MaskedTextReveal>
            <h2>Headline Reveal</h2>
          </MaskedTextReveal>
          <ScrollParallax layer="image">
            <ImageReveal>
              <img src="/images/features/fleet-bus.jpg" alt="Bus Hire" />
            </ImageReveal>
          </ScrollParallax>
          <CinematicTransition
            activeIndex={0}
            items={[
              { id: '1', image: '/images/features/fleet-bus.jpg', alt: 'Bus Hire', badge: 'Bus Hire' },
              { id: '2', image: '/images/features/travel-companion.jpg', alt: 'Companion', badge: 'Travel Companion' },
            ]}
          />
          <StickyImageSequence
            steps={[
              {
                id: '1',
                badge: 'Bus Hire',
                title: 'Bus Hire Option',
                description: 'Clean luxury coaches.',
                image: '/images/features/fleet-bus.jpg',
                alt: 'Bus Hire',
              },
              {
                id: '2',
                badge: 'Travel Companion',
                title: 'Seamless Booking & Journey',
                description: 'Hassle-free trips.',
                image: '/images/features/travel-companion.jpg',
                alt: 'Companion',
              },
            ]}
          />
          <StaggeredCards>
            <div data-stagger-item>Card A</div>
            <div data-stagger-item>Card B</div>
          </StaggeredCards>
        </SectionTransition>
      </SmoothScrollProvider>
    )

    expect(html).toContain('Headline Reveal')
    expect(html).toContain('/images/features/fleet-bus.jpg')
    expect(html).toContain('/images/features/travel-companion.jpg')
    expect(html).toContain('01 / 02')
  })

  it('integrates StickyImageSequence + ImageReveal across all 5 screenshot feature cards and homepage sections', () => {
    const html = renderToString(
      <UserLanguageProvider>
        <SmoothScrollProvider>
          <PremiumTravelExperienceSection />
          <DarkThemeStatsSection />
          <AlternatingInfoSection />
          <BlackThemeFooter />
        </SmoothScrollProvider>
      </UserLanguageProvider>
    )

    expect(html).toContain('/images/features/fleet-bus.jpg')
    expect(html).toContain('/images/features/travel-companion.jpg')
    expect(html).toContain('/images/features/in-bus-comfort.jpg')
    expect(html).toContain('/images/features/gps-tracking.jpg')
    expect(html).toContain('/images/features/women-safe-seating.jpg')
    expect(html).toContain('EXPERIENCE PREMIUM')
    expect(html).toContain('Bus Hire Option')
    expect(html).toContain('ABOUT')
    expect(html).toContain('DEDICATED')
    expect(html).toContain('FAIR TRAVEL')
    expect(html).toContain('GET IN TOUCH')
  })

  it('wires Lenis smooth scrolling cleanly in RootLayout and globals.css with reduced-motion support', () => {
    const layoutSource = fs.readFileSync(path.join(process.cwd(), 'app/layout.tsx'), 'utf-8')
    const cssSource = fs.readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf-8')

    expect(layoutSource).toContain('SmoothScrollProvider')
    expect(cssSource).toContain('.lenis.lenis-smooth')
    expect(cssSource).toContain('prefers-reduced-motion: reduce')
  })
})
