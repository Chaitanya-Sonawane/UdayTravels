'use client'

import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import type Lenis from 'lenis'

let pluginRegistered = false
let activeLenis: Lenis | null = null

export function ensureGsapRegistered() {
  if (typeof window === 'undefined') return null
  if (!pluginRegistered) {
    gsap.registerPlugin(ScrollTrigger)
    ScrollTrigger.config({
      ignoreMobileResize: true,
      autoRefreshEvents: 'visibilitychange,DOMContentLoaded,load,resize',
    })
    pluginRegistered = true
  }
  return { gsap, ScrollTrigger }
}

export function setActiveLenis(instance: Lenis | null) {
  activeLenis = instance
}

export function getActiveLenis(): Lenis | null {
  return activeLenis
}

export function scrollToTarget(
  target: string | number | HTMLElement,
  options?: { offset?: number; duration?: number; immediate?: boolean }
) {
  if (typeof window === 'undefined') return

  if (activeLenis) {
    activeLenis.scrollTo(target, {
      offset: options?.offset ?? 0,
      duration: options?.duration ?? 1.1,
      immediate: options?.immediate ?? false,
    })
    return
  }

  if (typeof target === 'number') {
    window.scrollTo({ top: target + (options?.offset ?? 0), behavior: options?.immediate ? 'auto' : 'smooth' })
  } else if (typeof target === 'string') {
    const el = document.querySelector<HTMLElement>(target)
    if (el) {
      el.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth', block: 'start' })
    }
  } else if (target instanceof HTMLElement) {
    target.scrollIntoView({ behavior: options?.immediate ? 'auto' : 'smooth', block: 'start' })
  }
}

export function refreshScrollTriggers() {
  if (typeof window === 'undefined') return
  ensureGsapRegistered()
  ScrollTrigger.refresh()
}

export { gsap, ScrollTrigger }
