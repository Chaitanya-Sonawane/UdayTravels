'use client'

import React, { useLayoutEffect, useRef } from 'react'
import {
  ANIMATION_DEFAULTS,
  getClipPathInsets,
  getDirectionOffsets,
  getPrefersReducedMotion,
  type MotionBaseProps,
} from '@/lib/animations/config'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'

export interface MaskedTextRevealProps extends MotionBaseProps {
  children: React.ReactNode
  className?: string
  /** Optional delay in seconds for non-scrubbed entrance */
  delay?: number
  /** Animate immediately on mount (ideal for Hero above-the-fold typography) */
  immediate?: boolean
  /** Reverse when scrolled back above start trigger */
  reversible?: boolean
}

export function MaskedTextReveal({
  children,
  className = '',
  direction = 'up',
  duration = ANIMATION_DEFAULTS.duration.base,
  easing = ANIMATION_DEFAULTS.easing.reveal,
  scrub = false,
  distance = ANIMATION_DEFAULTS.distance.tight,
  start = 'top 89%',
  end = 'top 52%',
  delay = 0,
  immediate = false,
  reversible = true,
  disabled = false,
}: MaskedTextRevealProps) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (disabled || getPrefersReducedMotion()) return
    const wrapper = wrapperRef.current
    const inner = innerRef.current
    if (!wrapper || !inner) return

    ensureGsapRegistered()

    const ctx = gsap.context(() => {
      const { from: clipFrom, to: clipTo } = getClipPathInsets(direction)
      const { x, y } = getDirectionOffsets(direction, distance)

      gsap.set(wrapper, {
        clipPath: clipFrom,
        willChange: 'clip-path',
      })
      gsap.set(inner, {
        x,
        y,
        opacity: 0,
        willChange: 'transform, opacity',
      })

      if (immediate) {
        gsap.to(wrapper, {
          clipPath: clipTo,
          duration,
          delay,
          ease: easing,
        })
        gsap.to(inner, {
          x: 0,
          y: 0,
          opacity: 1,
          duration,
          delay,
          ease: easing,
        })
        return
      }

      const scrollTrigger = {
        trigger: wrapper,
        start,
        end: scrub ? end : undefined,
        scrub: scrub ? (typeof scrub === 'number' ? scrub : ANIMATION_DEFAULTS.scrub.responsive) : false,
        toggleActions: !scrub
          ? reversible
            ? 'play none none reverse'
            : 'play none none none'
          : undefined,
        invalidateOnRefresh: true,
      }

      gsap.to(wrapper, {
        clipPath: clipTo,
        duration,
        delay: scrub ? 0 : delay,
        ease: scrub ? 'none' : easing,
        scrollTrigger,
      })

      gsap.to(inner, {
        x: 0,
        y: 0,
        opacity: 1,
        duration,
        delay: scrub ? 0 : delay,
        ease: scrub ? 'none' : easing,
        scrollTrigger,
      })
    }, wrapperRef)

    return () => ctx.revert()
  }, [disabled, direction, duration, easing, scrub, distance, start, end, delay, immediate, reversible])

  return (
    <div ref={wrapperRef} className={`overflow-hidden ${className}`}>
      <div ref={innerRef}>{children}</div>
    </div>
  )
}

export default MaskedTextReveal
