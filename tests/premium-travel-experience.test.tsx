import { describe, it, expect } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import fs from 'fs'
import path from 'path'
import PremiumTravelExperienceSection from '@/components/home/PremiumTravelExperienceSection'

describe('PremiumTravelExperienceSection (5 Feature Blocks)', () => {
  it('renders the section heading and all 5 experience blocks including the 2 newly added blocks', () => {
    const html = renderToString(<PremiumTravelExperienceSection />)

    expect(html).toContain('EXPERIENCE PREMIUM')
    expect(html).toContain('TRAVEL WITH UDAY TRAVELS.')

    // Original 3 blocks
    expect(html).toContain('Bus Hire Option')
    expect(html).toContain('Seamless Booking &amp; Journey')
    expect(html).toContain('Unmatched Comfort on Board')

    // Newly added 2 blocks
    expect(html).toContain('Real-Time Journey Tracking')
    expect(html).toContain('Women-Safe &amp; Family Seating')
    expect(html).toContain('Live GPS Tracking')
    expect(html).toContain('Safe Seating')
  })

  it('references 5 distinct local image assets that exist in both root and frontend public directories', () => {
    const html = renderToString(<PremiumTravelExperienceSection />)

    const expectedSrcs = [
      '/images/features/fleet-bus.jpg',
      '/images/features/travel-companion.jpg',
      '/images/features/in-bus-comfort.jpg',
      '/images/features/gps-tracking.jpg',
      '/images/features/women-safe-seating.jpg',
    ]

    for (const src of expectedSrcs) {
      expect(html).toContain(`src="${src}"`)
      const rel = src.replace(/^\//, '')
      expect(fs.existsSync(path.join(process.cwd(), 'public', rel))).toBe(true)
      expect(fs.existsSync(path.join(process.cwd(), 'frontend', 'public', rel))).toBe(true)
    }

    const slideMatches = html.match(/Go to slide \d+/g) || []
    expect(slideMatches.length).toBe(5)
  })
})
