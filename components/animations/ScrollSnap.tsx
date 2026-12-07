'use client'

import { useLayoutEffect } from 'react'
import { ANIMATION_DEFAULTS, getPrefersReducedMotion } from '@/lib/animations/config'
import { ensureGsapRegistered, ScrollTrigger } from '@/lib/animations/gsap-setup'

export interface ScrollSnapProps {
  /** CSS selector of selective showcase sections to settle gently into view */
  selector?: string
  /** Minimum desktop width before gentle section snap activates (avoids interfering on small touch viewports) */
  minWidth?: number
  disabled?: boolean
}

/**
 * Selective, gentle scroll snap controller.
 * Settles full-screen showcase sections smoothly without aggressive scroll locking
 * and preserves full free scrolling across regular editorial content.
 */
export function ScrollSnap({
  selector = '[data-scroll-snap-section]',
  minWidth = 1024,
  disabled = false,
}: ScrollSnapProps) {
  useLayoutEffect(() => {
    if (disabled || getPrefersReducedMotion() || typeof window === 'undefined') return
    if (window.innerWidth < minWidth) return

    ensureGsapRegistered()

    const sections = Array.from(document.querySelectorAll<HTMLElement>(selector))
    if (sections.length === 0) return

    const triggers: ScrollTrigger[] = []

    sections.forEach((section) => {
      const st = ScrollTrigger.create({
        trigger: section,
        start: 'top top',
        end: 'bottom top',
        snap: {
          snapTo: [0, 1],
          duration: { min: 0.25, max: 0.55 },
          delay: 0.22,
          ease: ANIMATION_DEFAULTS.easing.cinematic,
          directional: true,
        },
        invalidateOnRefresh: true,
      })
      triggers.push(st)
    })

    return () => {
      triggers.forEach((t) => t.kill())
    }
  }, [selector, minWidth, disabled])

  return null
}

export default ScrollSnap
