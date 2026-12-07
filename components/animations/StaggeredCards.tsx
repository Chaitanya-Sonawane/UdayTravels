'use client'

import React, { useLayoutEffect, useRef } from 'react'
import {
  ANIMATION_DEFAULTS,
  getDirectionOffsets,
  getPrefersReducedMotion,
  type MotionBaseProps,
} from '@/lib/animations/config'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'

export interface StaggeredCardsProps extends MotionBaseProps {
  children: React.ReactNode
  className?: string
  /** CSS selector inside container to stagger (defaults to '[data-stagger-item]' or direct children) */
  itemSelector?: string
  /** Delay between staggered items in seconds (0.08 - 0.15s) */
  stagger?: number
  /** Initial scale before resting at 1.00 */
  scaleFrom?: number
  /** Reverse when scrolling back above trigger */
  reversible?: boolean
}

export function StaggeredCards({
  children,
  className = '',
  itemSelector = '[data-stagger-item]',
  stagger = ANIMATION_DEFAULTS.stagger.cards,
  duration = ANIMATION_DEFAULTS.duration.base,
  easing = ANIMATION_DEFAULTS.easing.reveal,
  direction = 'up',
  distance = ANIMATION_DEFAULTS.distance.medium,
  scaleFrom = 0.96,
  scrub = false,
  start = 'top 86%',
  end = 'top 25%',
  reversible = true,
  disabled = false,
}: StaggeredCardsProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (disabled || getPrefersReducedMotion()) return
    const container = containerRef.current
    if (!container) return

    ensureGsapRegistered()

    const ctx = gsap.context(() => {
      const taggedItems = container.querySelectorAll<HTMLElement>(itemSelector)
      const targets =
        taggedItems.length > 0
          ? Array.from(taggedItems)
          : (Array.from(container.children) as HTMLElement[])

      if (targets.length === 0) return

      const { x, y } = getDirectionOffsets(direction, distance)

      gsap.set(targets, {
        opacity: 0,
        x,
        y,
        scale: scaleFrom,
        willChange: 'transform, opacity',
      })

      gsap.to(targets, {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        duration,
        stagger,
        ease: scrub ? 'none' : easing,
        clearProps: 'willChange',
        scrollTrigger: {
          trigger: container,
          start,
          end: scrub ? end : undefined,
          scrub: scrub ? (typeof scrub === 'number' ? scrub : ANIMATION_DEFAULTS.scrub.responsive) : false,
          toggleActions: !scrub
            ? reversible
              ? 'play none none reverse'
              : 'play none none none'
            : undefined,
          invalidateOnRefresh: true,
        },
      })
    }, containerRef)

    return () => ctx.revert()
  }, [
    disabled,
    itemSelector,
    stagger,
    duration,
    easing,
    direction,
    distance,
    scaleFrom,
    scrub,
    start,
    end,
    reversible,
  ])

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  )
}

export default StaggeredCards
