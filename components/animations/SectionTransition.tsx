'use client'

import React, { useLayoutEffect, useRef } from 'react'
import {
  ANIMATION_DEFAULTS,
  getPrefersReducedMotion,
  type MotionBaseProps,
} from '@/lib/animations/config'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'

export interface SectionTransitionProps extends MotionBaseProps {
  children: React.ReactNode
  className?: string
  /** Initial subtle scale (0.98 - 1.00) for continuous depth bridge */
  scaleFrom?: number
  /** Initial opacity before crossing viewport threshold */
  opacityFrom?: number
}

export function SectionTransition({
  children,
  className = '',
  distance = ANIMATION_DEFAULTS.distance.tight,
  scaleFrom = 0.985,
  opacityFrom = 0.88,
  scrub = ANIMATION_DEFAULTS.scrub.balanced,
  start = 'top 95%',
  end = 'top 42%',
  disabled = false,
}: SectionTransitionProps) {
  const sectionRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (disabled || getPrefersReducedMotion()) return
    const el = sectionRef.current
    if (!el) return

    ensureGsapRegistered()

    const ctx = gsap.context(() => {
      gsap.set(el, {
        y: distance * 0.65,
        scale: scaleFrom,
        opacity: opacityFrom,
        transformOrigin: 'center top',
        willChange: 'transform, opacity',
      })

      gsap.to(el, {
        y: 0,
        scale: 1,
        opacity: 1,
        ease: scrub ? 'none' : ANIMATION_DEFAULTS.easing.smooth,
        duration: ANIMATION_DEFAULTS.duration.base,
        scrollTrigger: {
          trigger: el,
          start,
          end: scrub ? end : undefined,
          scrub: scrub ? (typeof scrub === 'number' ? scrub : ANIMATION_DEFAULTS.scrub.balanced) : false,
          toggleActions: !scrub ? 'play none none reverse' : undefined,
          invalidateOnRefresh: true,
        },
      })
    }, sectionRef)

    return () => ctx.revert()
  }, [disabled, distance, scaleFrom, opacityFrom, scrub, start, end])

  return (
    <div ref={sectionRef} className={className}>
      {children}
    </div>
  )
}

export default SectionTransition
