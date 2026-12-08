'use client'

import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Lenis from 'lenis'
import {
  ANIMATION_DEFAULTS,
  getPrefersReducedMotion,
} from '@/lib/animations/config'
import {
  ensureGsapRegistered,
  gsap,
  ScrollTrigger,
  setActiveLenis,
} from '@/lib/animations/gsap-setup'

interface SmoothScrollContextValue {
  lenis: Lenis | null
  isEnabled: boolean
  isReducedMotion: boolean
  scrollTo: (
    target: string | number | HTMLElement,
    options?: { offset?: number; duration?: number; immediate?: boolean }
  ) => void
  refresh: () => void
}

const SmoothScrollContext = createContext<SmoothScrollContextValue>({
  lenis: null,
  isEnabled: false,
  isReducedMotion: false,
  scrollTo: () => {},
  refresh: () => {},
})

export function useSmoothScroll() {
  return useContext(SmoothScrollContext)
}

export interface SmoothScrollProviderProps {
  children: React.ReactNode
  /** Lenis lerp factor (0.05 - 0.14 recommended) */
  lerp?: number
  /** Wheel multiplier */
  wheelMultiplier?: number
  /** Touch multiplier */
  touchMultiplier?: number
  /** Route prefixes where native scroll stays untouched (e.g. /admin, /driver) */
  excludePrefixes?: string[]
  /** Optional array of upcoming visual image URLs to warm browser cache cleanly */
  preloadImages?: string[]
}

const DEFAULT_EXCLUDE_PREFIXES = ['/admin', '/driver', '/availability']

export function SmoothScrollProvider({
  children,
  lerp = ANIMATION_DEFAULTS.lenis.lerp,
  wheelMultiplier = ANIMATION_DEFAULTS.lenis.wheelMultiplier,
  touchMultiplier = ANIMATION_DEFAULTS.lenis.touchMultiplier,
  excludePrefixes = DEFAULT_EXCLUDE_PREFIXES,
  preloadImages,
}: SmoothScrollProviderProps) {
  const pathname = usePathname() || '/'
  const [lenisInstance, setLenisInstance] = useState<Lenis | null>(null)
  const [reducedMotion, setReducedMotion] = useState(false)
  const rafCallbackRef = useRef<((time: number) => void) | null>(null)

  const isExcludedRoute = useMemo(
    () => pathname === '/' || excludePrefixes.some((prefix) => pathname.startsWith(prefix)),
    [excludePrefixes, pathname]
  )

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const syncPreference = () => setReducedMotion(mediaQuery.matches)
    syncPreference()

    mediaQuery.addEventListener?.('change', syncPreference)
    return () => mediaQuery.removeEventListener?.('change', syncPreference)
  }, [])

  // Preload upcoming visual assets once idle so image transitions never flash
  useEffect(() => {
    if (typeof window === 'undefined' || !preloadImages?.length || isExcludedRoute) return
    const timer = window.setTimeout(() => {
      preloadImages.forEach((src) => {
        if (!src) return
        const img = new window.Image()
        img.decoding = 'async'
        img.src = src
      })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [preloadImages, isExcludedRoute])

  useEffect(() => {
    if (typeof window === 'undefined') return
    ensureGsapRegistered()

    const shouldDisableSmooth = isExcludedRoute || getPrefersReducedMotion() || reducedMotion
    if (shouldDisableSmooth) {
      setActiveLenis(null)
      setLenisInstance(null)
      return
    }

    const lenis = new Lenis({
      lerp,
      smoothWheel: true,
      wheelMultiplier,
      touchMultiplier,
      syncTouch: false,
      allowNestedScroll: true,
      prevent: (node) => {
        if (!(node instanceof HTMLElement)) return false
        return Boolean(
          node.closest('[data-lenis-prevent]') ||
            node.closest('[role="dialog"]') ||
            node.closest('.lenis-prevent')
        )
      },
    })

    setActiveLenis(lenis)
    setLenisInstance(lenis)

    const onLenisScroll = () => {
      ScrollTrigger.update()
    }
    lenis.on('scroll', onLenisScroll)

    const tick = (time: number) => {
      lenis.raf(time * 1000)
    }
    rafCallbackRef.current = tick
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const refreshTimer = window.setTimeout(() => {
      ScrollTrigger.refresh()
    }, 120)

    let resizeTimer: number | undefined
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            window.clearTimeout(resizeTimer)
            resizeTimer = window.setTimeout(() => {
              ScrollTrigger.refresh()
            }, 140)
          })
        : null

    resizeObserver?.observe(document.body)

    const onWindowLoad = () => ScrollTrigger.refresh()
    window.addEventListener('load', onWindowLoad)

    return () => {
      window.clearTimeout(refreshTimer)
      window.clearTimeout(resizeTimer)
      window.removeEventListener('load', onWindowLoad)
      resizeObserver?.disconnect()
      lenis.off('scroll', onLenisScroll)
      if (rafCallbackRef.current) {
        gsap.ticker.remove(rafCallbackRef.current)
        rafCallbackRef.current = null
      }
      lenis.destroy()
      setActiveLenis(null)
      setLenisInstance(null)
    }
  }, [isExcludedRoute, lerp, wheelMultiplier, touchMultiplier, reducedMotion])

  // Refresh ScrollTrigger measurements cleanly after route transitions
  useEffect(() => {
    if (typeof window === 'undefined') return
    ensureGsapRegistered()
    if (lenisInstance && !window.location.hash) {
      lenisInstance.scrollTo(0, { immediate: true })
    }
    const timer = window.setTimeout(() => {
      ScrollTrigger.refresh()
    }, 160)
    return () => window.clearTimeout(timer)
  }, [pathname, lenisInstance])

  const value = useMemo<SmoothScrollContextValue>(
    () => ({
      lenis: lenisInstance,
      isEnabled: Boolean(lenisInstance) && !reducedMotion && !isExcludedRoute,
      isReducedMotion: reducedMotion,
      scrollTo: (target, options) => {
        if (lenisInstance) {
          lenisInstance.scrollTo(target, {
            offset: options?.offset ?? 0,
            duration: options?.duration ?? 1.1,
            immediate: options?.immediate ?? false,
          })
          return
        }
        if (typeof window !== 'undefined') {
          if (typeof target === 'number') {
            window.scrollTo({
              top: target + (options?.offset ?? 0),
              behavior: options?.immediate ? 'auto' : 'smooth',
            })
          } else if (typeof target === 'string') {
            document.querySelector(target)?.scrollIntoView({
              behavior: options?.immediate ? 'auto' : 'smooth',
              block: 'start',
            })
          } else if (target instanceof HTMLElement) {
            target.scrollIntoView({
              behavior: options?.immediate ? 'auto' : 'smooth',
              block: 'start',
            })
          }
        }
      },
      refresh: () => {
        if (typeof window === 'undefined') return
        ensureGsapRegistered()
        ScrollTrigger.refresh()
      },
    }),
    [lenisInstance, reducedMotion, isExcludedRoute]
  )

  return <SmoothScrollContext.Provider value={value}>{children}</SmoothScrollContext.Provider>
}

export default SmoothScrollProvider
