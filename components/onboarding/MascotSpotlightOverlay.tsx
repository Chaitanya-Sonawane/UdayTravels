'use client'

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'
import { getPrefersReducedMotion } from '@/lib/animations/config'
import {
  ONBOARDING_TOUR_STEPS,
  ONBOARDING_TOTAL_STEPS,
  type OnboardingTourStep,
} from '@/lib/onboarding/tour-config'
import {
  AnimatedUdayMascot,
  type MascotPointDirection,
} from '@/components/onboarding/AnimatedUdayMascot'
import { OnboardingPreviewStage } from '@/components/onboarding/OnboardingPreviewStage'

interface RectBox {
  top: number
  left: number
  width: number
  height: number
  right: number
  bottom: number
}

export interface MascotSpotlightOverlayProps {
  step: OnboardingTourStep
  stepIndex: number
  usePreviewStage: boolean
  isExiting: boolean
  onNext: () => void
  onPrev: () => void
  onSkip: () => void
  onComplete: () => void
}

const SPOTLIGHT_PAD = 10
const HEADER_SAFE_TOP = 84

export function MascotSpotlightOverlay({
  step,
  stepIndex,
  usePreviewStage,
  isExiting,
  onNext,
  onPrev,
  onSkip,
  onComplete,
}: MascotSpotlightOverlayProps) {
  const maskId = useId().replace(/:/g, '')
  const overlayRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const glowRingRef = useRef<HTMLDivElement>(null)

  const [targetRect, setTargetRect] = useState<RectBox | null>(null)
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  })
  const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 360, h: 215 })
  const lastScrolledStepRef = useRef<string>('')

  const isLastStep = stepIndex >= ONBOARDING_TOTAL_STEPS - 1
  const isMobile = viewport.w < 640

  const measureTarget = useCallback((): { el: HTMLElement | null; rect: RectBox | null } => {
    if (typeof document === 'undefined') return { el: null, rect: null }
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(step.targetSelector))
    // Prefer a visible element with non-zero bounding box
    const el =
      candidates.find((node) => {
        const r = node.getBoundingClientRect()
        return r.width > 12 && r.height > 12 && window.getComputedStyle(node).display !== 'none'
      }) ||
      candidates[0] ||
      null

    if (!el) return { el: null, rect: null }
    const r = el.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return { el, rect: null }

    const top = Math.max(4, r.top - SPOTLIGHT_PAD)
    const left = Math.max(4, r.left - SPOTLIGHT_PAD)
    const right = Math.min(window.innerWidth - 4, r.right + SPOTLIGHT_PAD)
    const bottom = Math.min(window.innerHeight - 4, r.bottom + SPOTLIGHT_PAD)

    return {
      el,
      rect: {
        top,
        left,
        width: Math.max(24, right - left),
        height: Math.max(24, bottom - top),
        right,
        bottom,
      },
    }
  }, [step.targetSelector])

  // Track viewport size, target size, and scroll position cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return

    let rafId = 0
    let resizeObs: ResizeObserver | null = null
    let mutationObs: MutationObserver | null = null
    let retryTimer = 0
    let attempts = 0

    const syncMeasurements = () => {
      cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        setViewport({ w: window.innerWidth, h: window.innerHeight })
        const { el, rect } = measureTarget()
        setTargetRect(rect)

        if (cardRef.current) {
          const cr = cardRef.current.getBoundingClientRect()
          if (cr.width > 0 && cr.height > 0) {
            setCardSize({ w: cr.width, h: cr.height })
          }
        }

        // Scroll target smoothly into comfortable view once per step when not using centered preview stage
        if (el && rect && !usePreviewStage && lastScrolledStepRef.current !== step.id) {
          lastScrolledStepRef.current = step.id
          const vh = window.innerHeight
          const rawRect = el.getBoundingClientRect()
          const mobileBottomReserve = window.innerWidth < 640 ? 255 : 40
          const usableHeight = vh - HEADER_SAFE_TOP - mobileBottomReserve

          if (rawRect.top < HEADER_SAFE_TOP || rawRect.bottom > vh - mobileBottomReserve) {
            const targetScrollY =
              window.scrollY +
              rawRect.top -
              HEADER_SAFE_TOP -
              Math.max(12, Math.min(48, (usableHeight - rawRect.height) / 2))

            window.scrollTo({
              top: Math.max(0, targetScrollY),
              behavior: getPrefersReducedMotion() ? 'auto' : 'smooth',
            })
          }
        }

        if (el && resizeObs) {
          resizeObs.observe(el)
        }
      })
    }

    const waitForElement = () => {
      const { el } = measureTarget()
      syncMeasurements()
      if (!el && attempts < 30) {
        attempts += 1
        retryTimer = window.setTimeout(waitForElement, 120)
      }
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(syncMeasurements)
      if (cardRef.current) resizeObs.observe(cardRef.current)
    }

    if (typeof MutationObserver !== 'undefined') {
      mutationObs = new MutationObserver(() => {
        if (!targetRect) waitForElement()
      })
      mutationObs.observe(document.body, { childList: true, subtree: true })
    }

    waitForElement()
    window.addEventListener('scroll', syncMeasurements, { passive: true, capture: true })
    window.addEventListener('resize', syncMeasurements, { passive: true })

    return () => {
      cancelAnimationFrame(rafId)
      window.clearTimeout(retryTimer)
      window.removeEventListener('scroll', syncMeasurements, { capture: true })
      window.removeEventListener('resize', syncMeasurements)
      resizeObs?.disconnect()
      mutationObs?.disconnect()
    }
  }, [step.id, usePreviewStage, measureTarget])

  // Keyboard navigation: Escape to dismiss, ArrowRight to proceed, ArrowLeft to go back
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onSkip()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (isLastStep) onComplete()
        else onNext()
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        e.preventDefault()
        onPrev()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isLastStep, stepIndex, onNext, onPrev, onSkip, onComplete])

  // Entrance & step-transition animation with GSAP
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card || getPrefersReducedMotion()) return

    ensureGsapRegistered()
    const ctx = gsap.context(() => {
      gsap.fromTo(
        card,
        { opacity: 0, y: 12, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.36, ease: 'power3.out' }
      )
      if (glowRingRef.current) {
        gsap.fromTo(
          glowRingRef.current,
          { boxShadow: '0 0 0 3px #F8B018, 0 0 18px rgba(248, 176, 24, 0.35)' },
          {
            boxShadow: '0 0 0 3px #F8B018, 0 0 34px rgba(248, 176, 24, 0.72)',
            duration: 1.4,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
          }
        )
      }
    }, overlayRef)

    return () => ctx.revert()
  }, [step.id])

  // Exit fade out animation
  useEffect(() => {
    if (!isExiting || !overlayRef.current || getPrefersReducedMotion()) return
    ensureGsapRegistered()
    gsap.to(overlayRef.current, {
      opacity: 0,
      duration: 0.22,
      ease: 'power2.in',
    })
  }, [isExiting])

  // Compute collision-free desktop/tablet card placement + mascot side/pointing direction
  const placement = React.useMemo(() => {
    const vw = viewport.w
    const vh = viewport.h

    if (isMobile) {
      const pointDir: MascotPointDirection =
        targetRect && targetRect.left + targetRect.width / 2 > vw * 0.55
          ? 'top-right'
          : 'top-left'
      return {
        mode: 'mobile-bottom' as const,
        cardLeft: 12,
        cardTop: undefined as number | undefined,
        mascotSide: 'left' as const,
        pointDir,
      }
    }

    const cw = Math.min(cardSize.w || 365, vw - 40)
    const ch = cardSize.h || 225
    const mascotReserveLeft = 104 // Space for mascot overlapping left edge of card
    const gap = 24

    if (!targetRect) {
      return {
        mode: 'floating' as const,
        cardLeft: Math.max(mascotReserveLeft, Math.round((vw - cw) / 2)),
        cardTop: Math.max(32, Math.round((vh - ch) / 2)),
        mascotSide: 'left' as const,
        pointDir: 'top-right' as MascotPointDirection,
      }
    }

    const spaceAbove = targetRect.top - 24
    const spaceBelow = vh - targetRect.bottom - 20
    const spaceLeft = targetRect.left - 24
    const spaceRight = vw - targetRect.right - 24

    // 1. Place to the LEFT of tall right-side panels (e.g. Create Account on desktop)
    if (spaceLeft >= cw + gap + mascotReserveLeft) {
      const cardLeft = Math.max(
        mascotReserveLeft,
        targetRect.left - cw - gap
      )
      const cardTop = Math.min(
        vh - ch - 24,
        Math.max(92, targetRect.top + targetRect.height / 2 - ch / 2)
      )
      return {
        mode: 'floating' as const,
        cardLeft,
        cardTop,
        mascotSide: 'left' as const,
        pointDir: 'top-right' as MascotPointDirection,
      }
    }

    // 2. Place to the RIGHT of target (leaving 88px between target and card so overlapping mascot sits cleanly)
    if (spaceRight >= cw + 96) {
      const cardLeft = Math.min(
        vw - cw - 24,
        targetRect.right + 88
      )
      const cardTop = Math.min(
        vh - ch - 24,
        Math.max(92, targetRect.top + targetRect.height / 2 - ch / 2)
      )
      return {
        mode: 'floating' as const,
        cardLeft,
        cardTop,
        mascotSide: 'left' as const,
        pointDir: 'top-left' as MascotPointDirection,
      }
    }

    // 3. Place ABOVE target (with generous clearance above glow ring)
    if (spaceAbove >= ch + gap) {
      const idealLeft = targetRect.left + targetRect.width / 2 - cw / 2 + 28
      const cardLeft = Math.min(vw - cw - 20, Math.max(mascotReserveLeft, idealLeft))
      const cardTop = Math.max(24, targetRect.top - ch - 28)
      return {
        mode: 'floating' as const,
        cardLeft,
        cardTop,
        mascotSide: 'left' as const,
        pointDir: 'bottom-right' as MascotPointDirection,
      }
    }

    // 4. Place BELOW target
    if (spaceBelow >= ch + gap) {
      const idealLeft = targetRect.left + targetRect.width / 2 - cw / 2 + 28
      const cardLeft = Math.min(vw - cw - 20, Math.max(mascotReserveLeft, idealLeft))
      const cardTop = Math.min(vh - ch - 20, targetRect.bottom + gap)
      return {
        mode: 'floating' as const,
        cardLeft,
        cardTop,
        mascotSide: 'left' as const,
        pointDir: 'top-right' as MascotPointDirection,
      }
    }

    // 5. Fallback for large full-height target on mid screens: anchor cleanly at bottom-right
    return {
      mode: 'floating' as const,
      cardLeft: Math.max(mascotReserveLeft, vw - cw - 24),
      cardTop: Math.max(88, vh - ch - 24),
      mascotSide: 'left' as const,
      pointDir: 'top-left' as MascotPointDirection,
    }
  }, [viewport, isMobile, cardSize, targetRect])

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      data-testid="onboarding-tour-overlay"
      className="fixed inset-0 z-[9990] pointer-events-auto overflow-x-clip font-jakarta"
    >
      {/* 1. Semi-transparent dark backdrop with SVG spotlight cutout */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-none"
        width={viewport.w}
        height={viewport.h}
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={targetRect.left}
                y={targetRect.top}
                width={targetRect.width}
                height={targetRect.height}
                rx={20}
                ry={20}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(11, 15, 25, 0.74)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Clickable dimmer outside spotlight area (passes clicks inside preview stage) */}
      <div
        className="fixed inset-0 pointer-events-auto"
        style={{ background: 'transparent' }}
        onClick={(e) => {
          // Clicking dimmed background does nothing accidental, keeping guidance focused
          e.stopPropagation()
        }}
      />

      {/* 2. Safe Preview Stage (only for Steps 3–5 when user is unauthenticated or lacks live hold) */}
      {usePreviewStage &&
        (step.id === 'pickup-drop' || step.id === 'seat-selection' || step.id === 'payment') && (
          <div
            className="fixed inset-0 z-[9992] flex items-start sm:items-center justify-center px-3 pt-14 pb-[265px] sm:py-8 pointer-events-none overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full max-w-[460px] lg:-translate-x-[170px] pointer-events-auto relative transition-transform duration-300">
              <OnboardingPreviewStage stepId={step.id} />
            </div>
          </div>
        )}

      {/* 3. Animated Golden-Yellow Spotlight Border + Soft Glow */}
      {targetRect && (
        <div
          ref={glowRingRef}
          aria-hidden="true"
          className="fixed z-[9993] pointer-events-none rounded-[20px] transition-all duration-300 ease-out"
          style={{
            top: targetRect.top,
            left: targetRect.left,
            width: targetRect.width,
            height: targetRect.height,
            boxShadow: '0 0 0 3px #F8B018, 0 0 28px rgba(248, 176, 24, 0.55)',
          }}
        />
      )}

      {/* 4. Mascot + Floating White Speech Bubble Card */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={
          placement.mode === 'mobile-bottom'
            ? {
                left: 12,
                right: 12,
                bottom: 'max(12px, env(safe-area-inset-bottom))',
              }
            : {
                left: placement.cardLeft,
                top: placement.cardTop,
                width: 'min(375px, calc(100vw - 124px))',
              }
        }
        className="fixed z-[9995] pointer-events-auto"
      >
        <div className="relative bg-white rounded-[22px] border border-purple-200/85 shadow-[0_24px_60px_-14px_rgba(11,15,25,0.48),0_0_0_1px_rgba(109,40,217,0.08)] p-4 sm:p-5">
          {/* 3D Mascot standing outside the dialogue card, slightly overlapping its edge */}
          <div
            className={
              isMobile
                ? 'absolute -top-[82px] -left-1 w-[94px] z-10'
                : 'absolute -left-[88px] -bottom-3 w-[116px] z-10'
            }
          >
            <AnimatedUdayMascot
              pose={step.pose}
              pointDirection={placement.pointDir}
              facing={placement.pointDir.includes('right') ? 'right' : 'right'}
            />
          </div>

          {/* Subtle white speech bubble connector tail pointing toward mascot */}
          {!isMobile ? (
            <span
              aria-hidden="true"
              className="absolute -left-2 bottom-9 w-4 h-4 bg-white border-l border-b border-purple-200/85 rotate-45 rounded-bl-xs"
            />
          ) : (
            <span
              aria-hidden="true"
              className="absolute left-9 -top-2 w-4 h-4 bg-white border-l border-t border-purple-200/85 rotate-45 rounded-tl-xs"
            />
          )}

          {/* Header row: Purple heading + Step 1/5 counter */}
          <div className={`flex items-start justify-between gap-2 ${isMobile ? 'pl-20' : 'pl-2'}`}>
            <h3
              id="onboarding-tour-title"
              className="text-[16px] sm:text-[18px] font-extrabold tracking-tight text-[#5B21B6] leading-snug m-0"
            >
              {step.title}
            </h3>
            <span
              data-testid="onboarding-step-counter"
              className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-purple-100 text-[#5B21B6] text-[11px] font-extrabold tracking-wide shrink-0 border border-purple-200/80"
            >
              {step.stepNumber}/{ONBOARDING_TOTAL_STEPS}
            </span>
          </div>

          {/* Description */}
          <p
            className={`mt-2 text-[13.5px] sm:text-[14px] leading-relaxed text-slate-700 font-medium m-0 ${
              isMobile ? 'pt-1' : 'pl-2'
            }`}
          >
            {step.dialogue}
          </p>

          {/* 5 Animated Progress Dots */}
          <div
            className={`flex items-center gap-1.5 mt-3.5 ${isMobile ? '' : 'pl-2'}`}
            aria-label={`Step ${step.stepNumber} of ${ONBOARDING_TOTAL_STEPS}`}
          >
            {ONBOARDING_TOUR_STEPS.map((s, idx) => {
              const isCurrent = idx === stepIndex
              const isDone = idx < stepIndex
              return (
                <span
                  key={s.id}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    isCurrent
                      ? 'w-6 bg-gradient-to-r from-[#6D28D9] to-[#F8B018]'
                      : isDone
                      ? 'w-2 bg-[#6D28D9]/70'
                      : 'w-2 bg-slate-200'
                  }`}
                />
              )
            })}
          </div>

          {/* Action Bar: Skip Tour bottom-left + Purple Next / Got It bottom-right */}
          <div className={`flex items-center justify-between gap-3 mt-4 pt-3 border-t border-slate-100 ${isMobile ? '' : 'pl-2'}`}>
            <button
              type="button"
              onClick={onSkip}
              data-testid="onboarding-skip-btn"
              className="min-h-[40px] px-3 py-2 rounded-xl text-xs sm:text-[13px] font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer bg-transparent border-0"
            >
              Skip Tour
            </button>

            {isLastStep ? (
              <button
                type="button"
                onClick={onComplete}
                data-testid="onboarding-finish-btn"
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] active:scale-[0.98] text-white font-bold text-[13px] sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-md shadow-purple-700/25 transition-all cursor-pointer border-0"
              >
                <Check size={15} strokeWidth={2.8} />
                <span>Got It</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onNext}
                data-testid="onboarding-next-btn"
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] active:scale-[0.98] text-white font-bold text-[13px] sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-md shadow-purple-700/25 transition-all cursor-pointer border-0"
              >
                <span>Next</span>
                <ArrowRight size={15} strokeWidth={2.6} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
