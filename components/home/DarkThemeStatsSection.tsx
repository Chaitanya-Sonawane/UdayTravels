'use client'

import React, { useEffect, useRef, useState } from 'react'
import { DEFAULT_HOME_STATS } from '@/lib/config/site-settings'
import { useSiteSettings } from '@/lib/client/site-settings'
import { useUserLanguage } from '@/lib/i18n/user-language'
import {
  MaskedTextReveal,
  SectionTransition,
  StaggeredCards,
} from '@/components/animations'

function localizeStatLabel(label: string, sublabel: string, isMr: boolean) {
  if (!isMr) return { label, sublabel }
  const l = label.toLowerCase()
  if (l.includes('passenger')) {
    return {
      label: 'दरमहा आनंदी प्रवासी',
      sublabel: 'अहिल्यानगर आणि पुणे दरम्यान रोजचा सुरक्षित प्रवास',
    }
  }
  if (l.includes('on-time') || l.includes('punctual') || l.includes('arrival')) {
    return {
      label: 'वेळेवर बस सुटण्याची खात्री',
      sublabel: 'योग्य वेळी सुटणारी आणि वेळेवर पोहोचणारी बस सेवा',
    }
  }
  if (l.includes('bus') || l.includes('departures') || l.includes('coach') || l.includes('trip')) {
    return {
      label: 'दररोजच्या नियमित बसेस',
      sublabel: 'सकाळी आणि संध्याकाळी दोन्ही बाजूंनी थेट सेवा',
    }
  }
  if (l.includes('rating') || l.includes('review') || l.includes('star') || l.includes('satisfaction')) {
    return {
      label: 'प्रवाशांचा विश्वास आणि रेटिंग',
      sublabel: 'स्वच्छ बसेस, नम्र चालक आणि उत्तम प्रवास अनुभव',
    }
  }
  return { label, sublabel }
}

function inferDecimals(val: number, fallback?: number): number {
  const str = String(val)
  if (str.includes('.')) {
    return Math.min(2, str.split('.')[1]?.length || 0)
  }
  return typeof fallback === 'number' && !str.includes('.') ? 0 : fallback || 0
}

function AnimatedCounter({
  endValue,
  decimals = 0,
  prefix = '',
  suffix = '',
  started = false,
  duration = 2000,
}: {
  endValue: number
  decimals?: number
  prefix?: string
  suffix?: string
  started: boolean
  duration?: number
}) {
  const [displayValue, setDisplayValue] = useState<number>(0)

  useEffect(() => {
    if (!started) {
      setDisplayValue(0)
      return
    }

    let startTime: number | null = null
    let animationFrameId: number

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / duration, 1)

      // Ease-out cubic for smooth deceleration
      const easeProgress = 1 - Math.pow(1 - progress, 3)
      const current = easeProgress * endValue

      setDisplayValue(current)

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step)
      } else {
        setDisplayValue(endValue)
      }
    }

    animationFrameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(animationFrameId)
  }, [started, endValue, duration])

  const formattedNumber =
    decimals > 0
      ? displayValue.toFixed(decimals)
      : Math.floor(displayValue).toLocaleString('en-IN')

  return (
    <span className="inline-flex items-baseline">
      {prefix && <span>{prefix}</span>}
      <span>{formattedNumber}</span>
      {suffix && (
        <span className="text-[#F8B018] ml-0.5 font-sans font-black select-none">
          {suffix}
        </span>
      )}
    </span>
  )
}

export default function DarkThemeStatsSection() {
  const siteSettings = useSiteSettings()
  const { isMr } = useUserLanguage()
  const stats =
    Array.isArray(siteSettings.homeStats) && siteSettings.homeStats.length > 0
      ? siteSettings.homeStats
      : DEFAULT_HOME_STATS
  const [hasStarted, setHasStarted] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    // Scroll-triggered counter: starts from 0 initial up to the number when scrolled into view
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (entry && entry.isIntersecting) {
          setHasStarted(true)
        } else {
          // Reset to 0 when out of view, so scrolling to it again restarts the animation from 0
          setHasStarted(false)
        }
      },
      { threshold: 0.18, rootMargin: '0px 0px -40px 0px' }
    )

    if (sectionRef.current) {
      observer.observe(sectionRef.current)
    }

    return () => {
      observer.disconnect()
    }
  }, [])

  return (
    <section
      ref={sectionRef}
      id="live-stats"
      className="w-full bg-[#0B0F19] text-white border-t border-b border-white/10 relative overflow-hidden font-chakra"
      style={{ fontFamily: "'Chakra Petch', sans-serif" }}
    >
      {/* Background Subtle Gradient & Grid Accent */}
      <div className="absolute inset-0 bg-radial-at-t from-[#F8B018]/5 via-transparent to-transparent pointer-events-none" />
      <div className="absolute inset-0 opacity-[0.03] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

      <SectionTransition scrub={0.85} distance={40} scaleFrom={0.99}>
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 md:px-12 py-14 sm:py-16 md:py-20 relative z-10">
          {/* Subtle Brand Tag Header */}
          <MaskedTextReveal distance={32} duration={0.85} start="top 90%">
            <div className="flex items-center gap-2.5 mb-8 sm:mb-10 text-white/70">
              <span
                className="brand-logo-mark w-7 h-7 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-xs shadow-xs shrink-0"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="text-xs uppercase tracking-[0.2em] font-extrabold text-[#F8B018] font-sans">
                {isMr ? 'उदय ट्रॅव्हल्स सेवा आकडेवारी' : (siteSettings.statsEyebrow || 'UDAY TRAVELS PERFORMANCE METRICS')}
              </span>
            </div>
          </MaskedTextReveal>

          {/* Vertical Stat Cards in responsive 4-column grid */}
          <StaggeredCards
            itemSelector="[data-stagger-item]"
            stagger={0.11}
            distance={44}
            duration={0.9}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 lg:gap-12 items-start"
          >
            {stats.map((stat, idx) => {
              const loc = localizeStatLabel(stat.label, stat.sublabel, isMr)
              return (
                <div
                  key={stat.id}
                  data-stagger-item
                  className={`flex flex-col justify-between h-full group ${
                    idx !== stats.length - 1 ? 'lg:border-r lg:border-white/10 lg:pr-10' : ''
                  }`}
                >
                  {/* Big Animated Number */}
                  <div className="text-5xl sm:text-6xl md:text-7xl lg:text-[76px] font-extrabold tracking-[-0.03em] leading-none text-white transition-transform duration-300 group-hover:translate-x-1">
                    <AnimatedCounter
                      endValue={Number(stat.endValue) || 0}
                      decimals={inferDecimals(Number(stat.endValue) || 0, stat.decimals)}
                      prefix={stat.prefix}
                      suffix={stat.suffix}
                      started={hasStarted}
                      duration={1800 + idx * 150}
                    />
                  </div>

                  {/* Label in Vertical Stack */}
                  <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                    <h4 className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
                      {loc.label}
                    </h4>
                    <p className="text-xs sm:text-[13px] text-white/50 leading-relaxed font-sans font-normal">
                      {loc.sublabel}
                    </p>
                  </div>
                </div>
              )
            })}
          </StaggeredCards>
        </div>
      </SectionTransition>
    </section>
  )
}
