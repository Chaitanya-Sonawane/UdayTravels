/**
 * Centralized configuration for the Premium Cinematic Scroll-Driven Animation System.
 * Tunable defaults aligned with GPU-composited 60 FPS rendering and reduced-motion accessibility.
 */

export type AnimationDirection = 'up' | 'down' | 'left' | 'right' | 'center'

export type ParallaxLayer = 'background' | 'image' | 'foreground' | 'text'

export type EasingName =
  | 'power3.inOut'
  | 'power4.out'
  | 'power3.out'
  | 'power2.out'
  | 'expo.out'
  | 'none'

export interface MotionBaseProps {
  /** Animation duration in seconds (default 0.9 - 1.1s) */
  duration?: number
  /** GSAP easing function name */
  easing?: EasingName
  /** Reveal / glide direction */
  direction?: AnimationDirection
  /** Scroll scrub smoothing in seconds (false = trigger once/reversible, true or number = scroll-linked progress) */
  scrub?: boolean | number
  /** Intensity multiplier (e.g. parallax percent 0.08 - 0.15 or movement scale) */
  intensity?: number
  /** ScrollTrigger start position (e.g. 'top 86%') */
  start?: string
  /** ScrollTrigger end position (e.g. 'top 25%' or 'bottom top') */
  end?: string
  /** Initial / scroll-linked distance in px (40 - 100px default range) */
  distance?: number
  /** Speed factor for scroll progress */
  speed?: number
  /** Disable animation explicitly */
  disabled?: boolean
}

export const ANIMATION_DEFAULTS = {
  /** Animation duration range: 0.8s - 1.2s */
  duration: {
    fast: 0.8,
    base: 0.95,
    cinematic: 1.15,
  },
  /** Primary easings */
  easing: {
    cinematic: 'power3.inOut' as EasingName,
    reveal: 'power4.out' as EasingName,
    smooth: 'power3.out' as EasingName,
    linear: 'none' as EasingName,
  },
  /** Scroll scrub smoothing: 0.8 - 1.5 seconds */
  scrub: {
    responsive: 0.85,
    balanced: 1.1,
    silky: 1.4,
  },
  /** Scale reveal bounds */
  imageScale: {
    from: 1.1,
    subtleFrom: 1.06,
    to: 1.0,
    outgoing: 0.96,
  },
  /** Vertical / horizontal glide distances in pixels */
  distance: {
    tight: 40,
    medium: 64,
    hero: 88,
  },
  /** Parallax intensity range: 10% - 15% */
  parallaxIntensity: {
    background: 0.1,
    image: 0.12,
    foreground: 0.15,
    text: 0.08,
  },
  /** Component stagger delay: 0.08s - 0.15s */
  stagger: {
    tight: 0.08,
    base: 0.11,
    cards: 0.13,
  },
  /** Lenis smooth scrolling defaults */
  lenis: {
    duration: 1.15,
    lerp: 0.09,
    wheelMultiplier: 0.95,
    touchMultiplier: 1.1,
  },
  /** ScrollTrigger defaults */
  trigger: {
    start: 'top 86%',
    end: 'top 28%',
    parallaxStart: 'top bottom',
    parallaxEnd: 'bottom top',
  },
} as const

export function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function getClipPathInsets(direction: AnimationDirection): {
  from: string
  to: string
} {
  switch (direction) {
    case 'down':
      return {
        from: 'inset(0% 0% 100% 0% round 0px)',
        to: 'inset(0% 0% 0% 0% round 0px)',
      }
    case 'left':
      return {
        from: 'inset(0% 0% 0% 100% round 0px)',
        to: 'inset(0% 0% 0% 0% round 0px)',
      }
    case 'right':
      return {
        from: 'inset(0% 100% 0% 0% round 0px)',
        to: 'inset(0% 0% 0% 0% round 0px)',
      }
    case 'center':
      return {
        from: 'inset(8% 8% 8% 8% round 16px)',
        to: 'inset(0% 0% 0% 0% round 0px)',
      }
    case 'up':
    default:
      return {
        from: 'inset(16% 0% 0% 0% round 0px)',
        to: 'inset(0% 0% 0% 0% round 0px)',
      }
  }
}

export function getDirectionOffsets(direction: AnimationDirection, distance: number) {
  switch (direction) {
    case 'down':
      return { x: 0, y: -distance }
    case 'left':
      return { x: distance, y: 0 }
    case 'right':
      return { x: -distance, y: 0 }
    case 'center':
      return { x: 0, y: Math.round(distance * 0.45) }
    case 'up':
    default:
      return { x: 0, y: distance }
  }
}

export function getParallaxPercentForLayer(layer: ParallaxLayer, customIntensity?: number): number {
  if (typeof customIntensity === 'number' && Number.isFinite(customIntensity)) {
    return Math.max(0.02, Math.min(0.25, customIntensity))
  }
  return ANIMATION_DEFAULTS.parallaxIntensity[layer]
}
