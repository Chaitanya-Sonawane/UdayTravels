'use client'

import React, { useEffect, useRef } from 'react'
import { ArrowDownLeft, ArrowDownRight, ArrowUpLeft, ArrowUpRight, Sparkles } from 'lucide-react'
import { ensureGsapRegistered, gsap } from '@/lib/animations/gsap-setup'
import { getPrefersReducedMotion } from '@/lib/animations/config'
import type { MascotPose } from '@/lib/onboarding/tour-config'

export type MascotPointDirection = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

export interface AnimatedUdayMascotProps {
  pose: MascotPose
  pointDirection?: MascotPointDirection
  className?: string
  /** Optional mirror/flip horizontally when standing on right edge of card */
  facing?: 'left' | 'right'
}

/**
 * Animated 3D purple suitcase Uday Travels mascot using transparent high-res PNG/WebP
 * with GSAP breathing, gentle float, natural blinking eyelids, pose tilts, and subtle accents.
 */
export function AnimatedUdayMascot({
  pose,
  pointDirection = 'top-right',
  className = '',
  facing = 'right',
}: AnimatedUdayMascotProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const leftLidRef = useRef<HTMLDivElement>(null)
  const rightLidRef = useRef<HTMLDivElement>(null)
  const sparklesRef = useRef<HTMLDivElement>(null)
  const pointerBadgeRef = useRef<HTMLDivElement>(null)
  const thumbsAuraRef = useRef<HTMLDivElement>(null)

  // Mount entrance + continuous breathing/float + realistic blink loop
  useEffect(() => {
    const root = rootRef.current
    const body = bodyRef.current
    if (!root || !body) return

    if (getPrefersReducedMotion()) {
      gsap.set(root, { opacity: 1, scale: 1, y: 0 })
      return
    }

    ensureGsapRegistered()
    let blinkTimeoutId: number | null = null
    let destroyed = false

    const ctx = gsap.context(() => {
      // Smooth elastic-free premium entrance
      gsap.fromTo(
        root,
        { opacity: 0, scale: 0.84, y: 20 },
        { opacity: 1, scale: 1, y: 0, duration: 0.55, ease: 'power3.out' }
      )

      // Gentle breathing & weightless float
      gsap.to(body, {
        y: -6,
        scaleY: 1.016,
        scaleX: 0.992,
        duration: 2.1,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
        transformOrigin: '50% 92%',
      })
    }, rootRef)

    // Natural randomized single/double blink cycle
    const scheduleBlink = () => {
      if (destroyed) return
      const delayMs = 2800 + Math.random() * 2400
      blinkTimeoutId = window.setTimeout(() => {
        if (destroyed || !leftLidRef.current || !rightLidRef.current) return
        const lids = [leftLidRef.current, rightLidRef.current]
        const doubleBlink = Math.random() < 0.25

        const tl = gsap.timeline({
          onComplete: () => scheduleBlink(),
        })
        tl.to(lids, {
          scaleY: 1,
          duration: 0.085,
          ease: 'power2.in',
        }).to(lids, {
          scaleY: 0,
          duration: 0.11,
          ease: 'power2.out',
        })

        if (doubleBlink) {
          tl.to(lids, {
            scaleY: 1,
            duration: 0.08,
            delay: 0.09,
            ease: 'power2.in',
          }).to(lids, {
            scaleY: 0,
            duration: 0.1,
            ease: 'power2.out',
          })
        }
      }, delayMs)
    }

    scheduleBlink()

    return () => {
      destroyed = true
      if (blinkTimeoutId !== null) window.clearTimeout(blinkTimeoutId)
      ctx.revert()
    }
  }, [])

  // Pose-reactive subtle tilts, pointing cue, excited seat jump, thumbs-up halo
  useEffect(() => {
    const body = bodyRef.current
    if (!body || getPrefersReducedMotion()) return

    ensureGsapRegistered()
    const ctx = gsap.context(() => {
      const baseTilt =
        pose === 'greeting'
          ? -2.5
          : pose === 'guiding'
          ? facing === 'left'
            ? -3.5
            : 3.5
          : pose === 'pointing'
          ? pointDirection.includes('left')
            ? -5
            : 5
          : pose === 'excited'
          ? 2
          : -1.5

      gsap.to(body, {
        rotation: baseTilt,
        duration: 0.48,
        ease: 'power3.out',
        transformOrigin: '50% 85%',
      })

      if (pose === 'excited') {
        gsap.fromTo(
          body,
          { y: 0 },
          {
            y: -11,
            duration: 0.24,
            ease: 'power2.out',
            yoyo: true,
            repeat: 3,
          }
        )
      }

      if (sparklesRef.current) {
        gsap.fromTo(
          sparklesRef.current.children,
          { opacity: 0, scale: 0.4, y: 6 },
          {
            opacity: 1,
            scale: 1,
            y: -4,
            duration: 0.45,
            stagger: 0.09,
            ease: 'power3.out',
            yoyo: true,
            repeat: -1,
            repeatDelay: 0.6,
          }
        )
      }

      if (pointerBadgeRef.current) {
        const dx = pointDirection.includes('left') ? -4 : 4
        const dy = pointDirection.includes('top') ? -4 : 4
        gsap.to(pointerBadgeRef.current, {
          x: dx,
          y: dy,
          duration: 0.65,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
        })
      }

      if (thumbsAuraRef.current) {
        gsap.fromTo(
          thumbsAuraRef.current,
          { opacity: 0.35, scale: 0.9 },
          {
            opacity: 0.85,
            scale: 1.12,
            duration: 0.9,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
          }
        )
      }
    }, bodyRef)

    return () => ctx.revert()
  }, [pose, pointDirection, facing])

  const PointerIcon =
    pointDirection === 'top-left'
      ? ArrowUpLeft
      : pointDirection === 'top-right'
      ? ArrowUpRight
      : pointDirection === 'bottom-left'
      ? ArrowDownLeft
      : ArrowDownRight

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={`relative select-none pointer-events-none aspect-[781/1007] ${className}`}
    >
      <div
        ref={bodyRef}
        className="relative w-full h-full will-change-transform"
        style={{
          transform: facing === 'left' ? 'scaleX(-1)' : undefined,
        }}
      >
        {/* Subtle golden halo highlighting thumbs-up hand on final payment step */}
        {pose === 'thumbsUp' && (
          <div
            ref={thumbsAuraRef}
            className="absolute rounded-full bg-amber-400/35 blur-md"
            style={{
              left: '1%',
              top: '30%',
              width: '30%',
              height: '28%',
            }}
          />
        )}

        {/* Transparent high-res 3D Mascot */}
        <picture className="block w-full h-full">
          <source srcSet="/images/mascot/uday-mascot.webp" type="image/webp" />
          <img
            src="/images/mascot/uday-mascot.png"
            alt="Uday Travels Mascot"
            draggable={false}
            className="w-full h-full object-contain drop-shadow-[0_14px_24px_rgba(11,15,25,0.42)]"
          />
        </picture>

        {/* Precision Eyelid Blink Shutters aligned to measured sclera coordinates */}
        <div
          ref={leftLidRef}
          className="absolute overflow-hidden rounded-t-[55%] rounded-b-[28%] border-b-[2.5px] border-[#1A082E]"
          style={{
            left: '44.5%',
            top: '29.8%',
            width: '14.5%',
            height: '11.4%',
            transform: 'scaleY(0)',
            transformOrigin: '50% 0%',
            background: 'linear-gradient(180deg, #5210A4 0%, #7121CF 100%)',
          }}
        />
        <div
          ref={rightLidRef}
          className="absolute overflow-hidden rounded-t-[55%] rounded-b-[28%] border-b-[2.5px] border-[#1A082E]"
          style={{
            left: '66.4%',
            top: '27.3%',
            width: '11.5%',
            height: '11.6%',
            transform: 'scaleY(0)',
            transformOrigin: '50% 0%',
            background: 'linear-gradient(180deg, #4B0E97 0%, #6A1CC4 100%)',
          }}
        />

        {/* Subtle excited golden sparkles around cap during Seat Selection */}
        {pose === 'excited' && (
          <div ref={sparklesRef} className="absolute inset-0 pointer-events-none">
            <Sparkles
              size={18}
              className="absolute text-[#F8B018] fill-[#F8B018] drop-shadow"
              style={{ left: '14%', top: '8%' }}
            />
            <Sparkles
              size={15}
              className="absolute text-purple-300 fill-purple-300 drop-shadow"
              style={{ right: '4%', top: '12%' }}
            />
            <Sparkles
              size={13}
              className="absolute text-[#F8B018] fill-[#F8B018] drop-shadow"
              style={{ right: '0%', top: '34%' }}
            />
          </div>
        )}
      </div>

      {/* Directional golden pointer indicator cue (un-flipped so arrow stays true to screen space) */}
      {(pose === 'guiding' || pose === 'pointing') && (
        <div
          ref={pointerBadgeRef}
          className={`absolute flex items-center justify-center w-8 h-8 rounded-full bg-[#F8B018] text-[#1E0B38] shadow-lg ring-2 ring-white ${
            pointDirection === 'top-left'
              ? '-left-2 -top-1'
              : pointDirection === 'top-right'
              ? '-right-2 -top-1'
              : pointDirection === 'bottom-left'
              ? '-left-2 bottom-6'
              : '-right-2 bottom-6'
          }`}
        >
          <PointerIcon size={17} strokeWidth={2.8} />
        </div>
      )}
    </div>
  )
}
