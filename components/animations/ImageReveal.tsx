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

export interface ImageRevealProps extends MotionBaseProps {
  children: React.ReactNode
  className?: string
  mediaClassName?: string
  /** Initial scale before reveal settles to 1.00 (default 1.10) */
  scaleFrom?: number
  /** Whether to add subtle internal parallax drift on the image wrapper while passing viewport */
  parallax?: boolean
  /** Keep container overflow visible (useful for transparent drop-shadow PNG illustrations) */
  overflowVisible?: boolean
  /** Replay cleanly when scrolling back up if scrub is disabled */
  reversible?: boolean
}

export function ImageReveal({
  children,
  className = '',
  mediaClassName = '',
  direction = 'up',
  duration = ANIMATION_DEFAULTS.duration.cinematic,
  easing = ANIMATION_DEFAULTS.easing.reveal,
  scrub = ANIMATION_DEFAULTS.scrub.responsive,
  distance = ANIMATION_DEFAULTS.distance.tight,
  intensity = ANIMATION_DEFAULTS.parallaxIntensity.image,
  scaleFrom = ANIMATION_DEFAULTS.imageScale.from,
  start = 'top 88%',
  end = 'top 28%',
  parallax = true,
  overflowVisible = false,
  reversible = true,
  disabled = false,
}: ImageRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mediaRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (disabled || getPrefersReducedMotion()) return
    const container = containerRef.current
    const media = mediaRef.current
    if (!container || !media) return

    ensureGsapRegistered()

    const ctx = gsap.context(() => {
      const { from: clipFrom, to: clipTo } = getClipPathInsets(direction)
      const { x, y } = getDirectionOffsets(direction, distance)

      gsap.set(container, {
        clipPath: clipFrom,
        opacity: 0.72,
        willChange: 'clip-path, opacity',
      })

      gsap.set(media, {
        scale: scaleFrom,
        x: x * 0.45,
        y: y * 0.6,
        transformOrigin: 'center center',
        willChange: 'transform',
      })

      const revealConfig: gsap.TweenVars = {
        duration,
        ease: scrub ? 'none' : easing,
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
      }

      gsap.to(container, {
        clipPath: clipTo,
        opacity: 1,
        ...revealConfig,
      })

      gsap.to(media, {
        scale: 1,
        x: 0,
        y: 0,
        ...revealConfig,
      })

      if (parallax) {
        const driftPercent = Math.round(intensity * 100)
        gsap.fromTo(
          media,
          { yPercent: -driftPercent * 0.45 },
          {
            yPercent: driftPercent * 0.45,
            ease: 'none',
            scrollTrigger: {
              trigger: container,
              start: ANIMATION_DEFAULTS.trigger.parallaxStart,
              end: ANIMATION_DEFAULTS.trigger.parallaxEnd,
              scrub: ANIMATION_DEFAULTS.scrub.balanced,
              invalidateOnRefresh: true,
            },
          }
        )
      }
    }, containerRef)

    return () => ctx.revert()
  }, [
    disabled,
    direction,
    duration,
    easing,
    scrub,
    distance,
    intensity,
    scaleFrom,
    start,
    end,
    parallax,
    reversible,
  ])

  return (
    <div
      ref={containerRef}
      className={`relative ${overflowVisible ? 'overflow-visible' : 'overflow-hidden'} ${className}`}
    >
      <div ref={mediaRef} className={`w-full h-full ${mediaClassName}`}>
        {children}
      </div>
    </div>
  )
}

export default ImageReveal
