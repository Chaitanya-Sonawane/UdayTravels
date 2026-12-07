'use client'

import React, { useLayoutEffect, useRef } from 'react'
import {
  ANIMATION_DEFAULTS,
  getPrefersReducedMotion,
  type MotionBaseProps,
} from '@/lib/animations/config'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'

export interface CinematicSlideItem {
  id: string
  image: string
  alt: string
  badge?: string
  badgeIcon?: React.ReactNode
}

export interface CinematicTransitionProps extends MotionBaseProps {
  items: CinematicSlideItem[]
  /** Zero-based continuous or discrete active slide index */
  activeIndex: number
  className?: string
  aspectClassName?: string
  /** Slide movement axis */
  axis?: 'y' | 'x'
}

/**
 * Overlapping image-to-image cinematic transition layer.
 * Outgoing images glide away with subtle depth recession while incoming
 * images wipe in simultaneously with zero blank gaps or white flashes.
 */
export function CinematicTransition({
  items,
  activeIndex,
  className = '',
  aspectClassName = 'aspect-[16/10] sm:aspect-[16/9]',
  axis = 'y',
  duration = ANIMATION_DEFAULTS.duration.cinematic,
  easing = ANIMATION_DEFAULTS.easing.cinematic,
  scaleFrom = ANIMATION_DEFAULTS.imageScale.from,
  disabled = false,
}: CinematicTransitionProps & { scaleFrom?: number }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const layerRefs = useRef<(HTMLDivElement | null)[]>([])
  const imgRefs = useRef<(HTMLImageElement | null)[]>([])
  const prevIndexRef = useRef<number>(activeIndex)

  useLayoutEffect(() => {
    if (!items.length) return
    const prevIdx = prevIndexRef.current
    const currIdx = Math.max(0, Math.min(items.length - 1, activeIndex))
    prevIndexRef.current = currIdx

    if (disabled || getPrefersReducedMotion()) return

    ensureGsapRegistered()

    const ctx = gsap.context(() => {
      const forward = currIdx >= prevIdx
      const sign = forward ? 1 : -1

      items.forEach((_, idx) => {
        const layer = layerRefs.current[idx]
        const img = imgRefs.current[idx]
        if (!layer || !img) return

        if (idx === currIdx) {
          gsap.set(layer, { zIndex: 20, pointerEvents: 'auto' })
          gsap.fromTo(
            layer,
            {
              clipPath:
                axis === 'x'
                  ? sign > 0
                    ? 'inset(0% 0% 0% 100%)'
                    : 'inset(0% 100% 0% 0%)'
                  : sign > 0
                    ? 'inset(100% 0% 0% 0%)'
                    : 'inset(0% 0% 100% 0%)',
              opacity: 0.92,
            },
            {
              clipPath: 'inset(0% 0% 0% 0%)',
              opacity: 1,
              duration,
              ease: easing,
              overwrite: true,
            }
          )
          gsap.fromTo(
            img,
            {
              scale: scaleFrom,
              yPercent: axis === 'y' ? sign * 5 : 0,
              xPercent: axis === 'x' ? sign * 5 : 0,
            },
            {
              scale: 1,
              yPercent: 0,
              xPercent: 0,
              duration: duration * 1.05,
              ease: easing,
              overwrite: true,
            }
          )
        } else if (idx === prevIdx) {
          gsap.set(layer, { zIndex: 10, clipPath: 'inset(0% 0% 0% 0%)', pointerEvents: 'none' })
          gsap.to(layer, {
            opacity: 0.88,
            duration,
            ease: easing,
            overwrite: true,
          })
          gsap.to(img, {
            scale: ANIMATION_DEFAULTS.imageScale.outgoing,
            yPercent: axis === 'y' ? -sign * 4 : 0,
            xPercent: axis === 'x' ? -sign * 4 : 0,
            duration,
            ease: easing,
            overwrite: true,
          })
        } else {
          gsap.set(layer, {
            zIndex: idx === 0 ? 1 : 0,
            opacity: 0,
            pointerEvents: 'none',
            clipPath: 'inset(0% 0% 0% 0%)',
          })
        }
      })
    }, rootRef)

    return () => ctx.revert()
  }, [activeIndex, items, axis, duration, easing, scaleFrom, disabled])

  return (
    <div
      ref={rootRef}
      className={`relative overflow-hidden bg-stone-900 ${aspectClassName} ${className}`}
    >
      {items.map((item, idx) => (
        <div
          key={item.id}
          ref={(el) => {
            layerRefs.current[idx] = el
          }}
          style={{
            zIndex: idx === activeIndex ? 20 : idx === 0 ? 1 : 0,
            opacity: idx === activeIndex ? 1 : 0,
          }}
          className="absolute inset-0 will-change-[transform,clip-path,opacity]"
        >
          <img
            ref={(el) => {
              imgRefs.current[idx] = el
            }}
            src={item.image}
            alt={item.alt}
            loading={idx === 0 ? 'eager' : 'lazy'}
            className="w-full h-full object-cover select-none will-change-transform"
          />
          {item.badge && (
            <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 px-3 py-1.5 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-xs tracking-tight shadow-md flex items-center gap-1.5 border border-amber-300/60 backdrop-blur-xs">
              {item.badgeIcon}
              <span>{item.badge}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export default CinematicTransition
