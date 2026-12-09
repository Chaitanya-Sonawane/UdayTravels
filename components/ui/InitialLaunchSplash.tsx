'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { LoadingSplash } from '@/components/ui/LoadingSplash'

let hasCompletedInitialSplash = false

export function InitialLaunchSplash() {
  const [visible, setVisible] = useState(!hasCompletedInitialSplash)
  const [fading, setFading] = useState(false)
  const dismissedRef = useRef(false)
  const hideTimerRef = useRef<number | null>(null)

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return
    dismissedRef.current = true
    hasCompletedInitialSplash = true
    setFading(true)
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false)
    }, 300)
  }, [])

  useEffect(() => {
    if (!visible) return

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const fallbackDelayMs = reducedMotion ? 350 : 3200
    const safetyTimer = window.setTimeout(dismiss, fallbackDelayMs)

    return () => {
      window.clearTimeout(safetyTimer)
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current)
      }
    }
  }, [visible, dismiss])

  if (!visible) return null

  return (
    <LoadingSplash
      message="Welcome to Uday Travels..."
      loop={false}
      fading={fading}
      onEnded={dismiss}
    />
  )
}
