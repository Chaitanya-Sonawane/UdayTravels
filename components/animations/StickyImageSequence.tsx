'use client'

import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  ANIMATION_DEFAULTS,
  getPrefersReducedMotion,
  type MotionBaseProps,
} from '@/lib/animations/config'
import { ensureGsapRegistered, gsap, ScrollTrigger, scrollToTarget } from '@/lib/animations/gsap-setup'

export interface StickySequenceStep {
  id: string
  badge: string
  badgeIcon?: React.ReactNode
  title: string
  description: string
  image: string
  alt: string
}

export interface StickyImageSequenceProps extends MotionBaseProps {
  steps: StickySequenceStep[]
  className?: string
  /** Total scroll runway per transition step in vh (desktop lg+) */
  vhPerStep?: number
  /** Callback whenever active step changes */
  onActiveChange?: (index: number) => void
  /** Optional footer action rendered under active step text */
  renderStepAction?: (step: StickySequenceStep, index: number) => React.ReactNode
}

/**
 * Desktop scroll-pinned image-to-image cinematic sequence.
 * Pins the framed 16:9 card showcase on desktop (`lg+`) while transitioning seamlessly
 * through consecutive images with scrubbed clip-path wipes, depth scaling, and parallax —
 * releasing cleanly once the final beat completes.
 */
export function StickyImageSequence({
  steps,
  className = '',
  vhPerStep = 34,
  scrub = ANIMATION_DEFAULTS.scrub.balanced,
  vhStartOffset = 'top 104px',
  disabled = false,
  onActiveChange,
  renderStepAction,
}: StickyImageSequenceProps & { vhStartOffset?: string }) {
  const sectionRef = useRef<HTMLDivElement>(null)
  const pinWrapRef = useRef<HTMLDivElement>(null)
  const layerRefs = useRef<(HTMLDivElement | null)[]>([])
  const imgRefs = useRef<(HTMLImageElement | null)[]>([])
  const progressBarRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<ScrollTrigger | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)

  useLayoutEffect(() => {
    if (disabled || steps.length < 2 || getPrefersReducedMotion()) return
    const section = sectionRef.current
    const pinWrap = pinWrapRef.current
    if (!section || !pinWrap) return

    ensureGsapRegistered()

    const mm = gsap.matchMedia()

    mm.add('(min-width: 768px)', () => {
      const ctx = gsap.context(() => {
        const transitionCount = steps.length - 1
        const totalScrollPx = Math.round((window.innerHeight * vhPerStep * transitionCount) / 100)

        // Ensure first slide sits visible, rest staged cleanly for clip-path reveal
        steps.forEach((_, idx) => {
          const layer = layerRefs.current[idx]
          const img = imgRefs.current[idx]
          if (!layer || !img) return

          if (idx === 0) {
            gsap.set(layer, { zIndex: 2, clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 })
            gsap.set(img, { scale: 1.0, yPercent: 0 })
          } else {
            gsap.set(layer, { zIndex: idx + 2, clipPath: 'inset(100% 0% 0% 0%)', opacity: 1 })
            gsap.set(img, { scale: 1.12, yPercent: 8 })
          }
        })

        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: pinWrap,
            start: vhStartOffset,
            end: () => `+=${Math.max(640, totalScrollPx)}`,
            pin: true,
            pinSpacing: true,
            scrub: typeof scrub === 'number' ? scrub : ANIMATION_DEFAULTS.scrub.balanced,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              const progress = self.progress
              if (progressBarRef.current) {
                progressBarRef.current.style.transform = `scaleX(${Math.max(0.06, progress)})`
              }
              const nextIdx = Math.min(
                steps.length - 1,
                Math.max(0, Math.round(progress * transitionCount))
              )
              setActiveIndex((prev) => {
                if (prev !== nextIdx) {
                  onActiveChange?.(nextIdx)
                }
                return nextIdx
              })
            },
          },
        })

        triggerRef.current = tl.scrollTrigger ?? null

        for (let i = 0; i < transitionCount; i++) {
          const outLayer = layerRefs.current[i]
          const outImg = imgRefs.current[i]
          const inLayer = layerRefs.current[i + 1]
          const inImg = imgRefs.current[i + 1]
          const label = `step-${i}`

          tl.addLabel(label, i)

          if (outImg) {
            tl.to(
              outImg,
              {
                scale: 0.94,
                yPercent: -8,
                duration: 1,
              },
              label
            )
          }
          if (outLayer) {
            tl.to(
              outLayer,
              {
                opacity: 0.65,
                duration: 1,
              },
              label
            )
          }

          if (inLayer) {
            tl.fromTo(
              inLayer,
              { clipPath: 'inset(100% 0% 0% 0%)', opacity: 1 },
              { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: 1 },
              label
            )
          }
          if (inImg) {
            tl.fromTo(
              inImg,
              { scale: 1.12, yPercent: 8 },
              { scale: 1.0, yPercent: 0, duration: 1 },
              label
            )
          }
        }
      }, sectionRef)

      return () => {
        triggerRef.current = null
        ctx.revert()
      }
    })

    return () => mm.revert()
  }, [steps, vhPerStep, scrub, vhStartOffset, disabled, onActiveChange])

  const jumpToStep = (index: number) => {
    const st = triggerRef.current
    if (!st || getPrefersReducedMotion()) {
      setActiveIndex(index)
      layerRefs.current.forEach((layer, idx) => {
        if (!layer) return
        layer.style.clipPath = idx <= index ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)'
        layer.style.opacity = idx === index ? '1' : idx < index ? '0.72' : '1'
      })
      onActiveChange?.(index)
      return
    }
    const ratio = steps.length > 1 ? index / (steps.length - 1) : 0
    const targetY = st.start + (st.end - st.start) * ratio
    scrollToTarget(targetY, { duration: 1.0 })
  }

  return (
    <div ref={sectionRef} className={className}>
      <div
        ref={pinWrapRef}
        className="hidden md:grid md:grid-cols-12 gap-6 lg:gap-8 xl:gap-10 items-center"
      >
        {/* Left 7 cols: Scroll-Pinned 16:9 Framed Visual Stage matching card chrome */}
        <div className="md:col-span-7">
          <div className="bg-white rounded-3xl p-4 border border-stone-200/90 shadow-[0_14px_40px_-12px_rgba(11,15,25,0.12)]">
            <div className="relative aspect-[16/9] rounded-2xl overflow-hidden bg-stone-100">
              {steps.map((step, idx) => (
                <div
                  key={step.id}
                  ref={(el) => {
                    layerRefs.current[idx] = el
                  }}
                  style={{
                    zIndex: idx + 2,
                    clipPath: idx === 0 ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)',
                  }}
                  className="absolute inset-0 will-change-[transform,clip-path,opacity]"
                >
                  <img
                    ref={(el) => {
                      imgRefs.current[idx] = el
                    }}
                    src={step.image}
                    alt={step.alt}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    className="w-full h-full object-cover select-none will-change-transform"
                  />
                  <div className="absolute bottom-3.5 left-3.5 px-3.5 py-1.5 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-xs tracking-tight shadow-md flex items-center gap-1.5 border border-amber-300/60 backdrop-blur-xs">
                    {step.badgeIcon}
                    <span>{step.badge}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Subtle Linear Scrub Progress Indicator */}
            <div className="mt-3.5 flex items-center gap-3 px-1">
              <span
                className="text-[11px] font-black uppercase tracking-widest text-stone-500 tabular-nums"
                style={{ fontFamily: "'Chakra Petch', sans-serif" }}
              >
                {`${String(activeIndex + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`}
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-stone-100 overflow-hidden">
                <div
                  ref={progressBarRef}
                  className="h-full w-full origin-left rounded-full bg-[#F8B018] transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.max(0.08, steps.length > 1 ? activeIndex / (steps.length - 1) : 1)})`,
                  }}
                />
              </div>
              <span className="text-[11px] font-bold text-stone-500 truncate max-w-[180px]">
                {steps[activeIndex]?.badge}
              </span>
            </div>
          </div>
        </div>

        {/* Right 5 cols: Interactive 5-Chapter Progression Rail */}
        <div className="md:col-span-5 space-y-2 lg:space-y-2.5">
          {steps.map((step, idx) => {
            const isActive = idx === activeIndex
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => jumpToStep(idx)}
                className={`w-full text-left rounded-2xl p-4 border transition-all duration-300 cursor-pointer ${
                  isActive
                    ? 'bg-white border-[#F8B018] shadow-[0_14px_30px_-10px_rgba(248,176,24,0.22)]'
                    : 'bg-stone-50/75 border-stone-200/75 hover:bg-white hover:border-stone-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`w-7 h-7 rounded-lg text-xs font-black flex items-center justify-center shrink-0 transition-colors ${
                      isActive
                        ? 'bg-[#F8B018] text-[#0B0F19]'
                        : 'bg-stone-200/80 text-stone-600'
                    }`}
                    style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className={`font-chakra font-black uppercase text-sm xl:text-base tracking-tight transition-colors ${
                          isActive ? 'text-[#0B0F19]' : 'text-stone-700'
                        }`}
                        style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                      >
                        {step.title}
                      </h3>
                    </div>
                    <p
                      className={`mt-1 text-xs leading-relaxed transition-all duration-300 ${
                        isActive ? 'text-stone-600 line-clamp-3' : 'text-stone-500 line-clamp-1'
                      }`}
                    >
                      {step.description}
                    </p>
                    {isActive && renderStepAction && (
                      <div className="mt-2.5">{renderStepAction(step, idx)}</div>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export default StickyImageSequence
