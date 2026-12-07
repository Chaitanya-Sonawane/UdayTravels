'use client'

import React, { useLayoutEffect, useRef } from 'react'
import {
  ANIMATION_DEFAULTS,
  getParallaxPercentForLayer,
  getPrefersReducedMotion,
  type MotionBaseProps,
  type ParallaxLayer,
} from '@/lib/animations/config'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'

export interface ScrollParallaxProps extends MotionBaseProps {
  children: React.ReactNode
  className?: string
  /** Semantic depth speed layer: background (slow 10%), image (12%), foreground (15%), text (8%) */
  layer?: ParallaxLayer
  /** Axis of travel */
  axis?: 'y' | 'x'
  /** Invert drift direction */
  reverse?: boolean
  /** Optional subtle scale delta across scroll pass */
  scaleRange?: [number, number]
}

export function ScrollParallax({
  children,
  className = '',
  layer = 'image',
  axis = 'y',
  reverse = false,
  intensity,
  scrub = ANIMATION_DEFAULTS.scrub.balanced,
  start = ANIMATION_DEFAULTS.trigger.parallaxStart,
  end = ANIMATION_DEFAULTS.trigger.parallaxEnd,
  distance,
  speed = 1,
  scaleRange,
  disabled = false,
}: ScrollParallaxProps) {
  const elRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (disabled || getPrefersReducedMotion()) return
    const el = elRef.current
    if (!el) return

    ensureGsapRegistered()

    const ctx = gsap.context(() => {
      const pct = getParallaxPercentForLayer(layer, intensity) * speed * 100
      const sign = reverse ? -1 : 1
      const hasPixelDistance = typeof distance === 'number'

      const fromVars: gsap.TweenVars = hasPixelDistance
        ? axis === 'x'
          ? { x: -distance * sign }
          : { y: -distance * 0.5 * sign }
        : axis === 'x'
          ? { xPercent: -pct * 0.5 * sign }
          : { yPercent: -pct * 0.5 * sign }

      const toVars: gsap.TweenVars = hasPixelDistance
        ? axis === 'x'
          ? { x: distance * sign }
          : { y: distance * 0.5 * sign }
        : axis === 'x'
          ? { xPercent: pct * 0.5 * sign }
          : { yPercent: pct * 0.5 * sign }

      if (scaleRange) {
        fromVars.scale = scaleRange[0]
        toVars.scale = scaleRange[1]
      }

      gsap.set(el, { willChange: 'transform' })

      gsap.fromTo(el, fromVars, {
        ...toVars,
        ease: 'none',
        scrollTrigger: {
          trigger: el,
          start,
          end,
          scrub: typeof scrub === 'number' ? scrub : ANIMATION_DEFAULTS.scrub.balanced,
          invalidateOnRefresh: true,
        },
      })
    }, elRef)

    return () => ctx.revert()
  }, [disabled, layer, axis, reverse, intensity, scrub, start, end, distance, speed, scaleRange])

  return (
    <div ref={elRef} className={className}>
      {children}
    </div>
  )
}

export default ScrollParallax
