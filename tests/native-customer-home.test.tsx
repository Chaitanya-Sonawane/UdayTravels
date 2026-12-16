import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'

const mockPathname = vi.fn<() => string | null>(() => '/')

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => mockPathname(),
}))

import HomePage from '@/app/page'
import { NativeCustomerHome } from '@/components/native/NativeCustomerHome'
import {
  NativeCustomerBottomNav,
  shouldShowCustomerBottomNav,
} from '@/components/native/NativeCustomerBottomNav'
import { shouldApplyCustomerAppUi } from '@/components/native/CapacitorAppBootstrap'
import { DEFAULT_SETTINGS } from '@/lib/config/site-settings'

describe('Native Android Customer App UI/UX (App-Only, No Extra Bus, Preserved About/Policy/Help)', () => {
  it('preserves full website landing page on SSR/web visitors', () => {
    const html = renderToString(<HomePage />)
    expect(html).toContain('MAKE THE')
    expect(html).toContain('Find a bus')
  })

  it('renders clean light-theme app Home screen without bus illustration or added bus list', () => {
    const html = renderToString(
      <NativeCustomerHome
        currentUser={{ displayName: 'Chaitanya', isAnonymous: false } as any}
        userName="Chaitanya"
        siteSettings={DEFAULT_SETTINGS}
      />
    )
    expect(html).toContain('data-testid="native-customer-home"')
    expect(html).toContain('Book your')
    expect(html).toContain('bus journey.')
    expect(html).toContain('Where do you want to go?')
    expect(html).toContain('1 Passenger')
    expect(html).toContain('Today')
    expect(html).toContain('Tomorrow')
    expect(html).toContain('Search Buses')
    expect(html).not.toContain('Live Departures')
    expect(html).not.toContain('MAKE THE')
    expect(html).not.toContain('Develop By Chaitanya')
    expect(html).not.toContain('<img')
  })

  it('renders 4-tab bottom navigation (Home, Bookings, Help, Account) and hides on checkout/driver/admin routes', () => {
    mockPathname.mockReturnValue('/')
    const homeNavHtml = renderToString(<NativeCustomerBottomNav />)
    expect(homeNavHtml).toContain('data-testid="native-customer-bottom-nav"')
    expect(homeNavHtml).toContain('Home')
    expect(homeNavHtml).toContain('Bookings')
    expect(homeNavHtml).toContain('Help')
    expect(homeNavHtml).toContain('Account')

    expect(shouldShowCustomerBottomNav('/')).toBe(true)
    expect(shouldShowCustomerBottomNav('/bookings')).toBe(true)
    expect(shouldShowCustomerBottomNav('/help')).toBe(true)
    expect(shouldShowCustomerBottomNav('/account')).toBe(true)

    expect(shouldShowCustomerBottomNav('/seats')).toBe(false)
    expect(shouldShowCustomerBottomNav('/passengers')).toBe(false)
    expect(shouldShowCustomerBottomNav('/booking/summary')).toBe(false)
    expect(shouldShowCustomerBottomNav('/payment')).toBe(false)
    expect(shouldShowCustomerBottomNav('/ticket/UDAY123')).toBe(false)
    expect(shouldShowCustomerBottomNav('/driver')).toBe(false)
    expect(shouldShowCustomerBottomNav('/driver/abc')).toBe(false)
    expect(shouldShowCustomerBottomNav('/admin')).toBe(false)

    mockPathname.mockReturnValue('/seats')
    expect(renderToString(<NativeCustomerBottomNav />)).toBe('')
  })

  it('preserves About Us, Policy, and Help pages completely untouched without uday-native-app override', () => {
    expect(shouldApplyCustomerAppUi('/')).toBe(true)
    expect(shouldApplyCustomerAppUi('/availability')).toBe(true)
    expect(shouldApplyCustomerAppUi('/seats')).toBe(true)
    expect(shouldApplyCustomerAppUi('/booking/summary')).toBe(true)
    expect(shouldApplyCustomerAppUi('/bookings')).toBe(true)
    expect(shouldApplyCustomerAppUi('/wallet')).toBe(true)
    expect(shouldApplyCustomerAppUi('/account')).toBe(true)

    expect(shouldApplyCustomerAppUi('/about')).toBe(false)
    expect(shouldApplyCustomerAppUi('/policies')).toBe(false)
    expect(shouldApplyCustomerAppUi('/help')).toBe(false)
    expect(shouldApplyCustomerAppUi('/driver')).toBe(false)
    expect(shouldApplyCustomerAppUi('/admin')).toBe(false)

    const aboutSrc = fs.readFileSync(path.join(process.cwd(), 'app/about/page.tsx'), 'utf-8')
    const policiesSrc = fs.readFileSync(path.join(process.cwd(), 'app/policies/page.tsx'), 'utf-8')
    const helpSrc = fs.readFileSync(path.join(process.cwd(), 'app/help/page.tsx'), 'utf-8')
    expect(aboutSrc).not.toContain('uday-native-app')
    expect(policiesSrc).not.toContain('uday-native-app')
    expect(helpSrc).not.toContain('uday-native-app')
  })

  it('enforces Light Mode across Customer Android native theme, WebView, and Capacitor bootstrap', () => {
    const stylesXml = fs.readFileSync(
      path.join(process.cwd(), 'mobile/customer/android/app/src/main/res/values/styles.xml'),
      'utf-8'
    )
    const colorsXml = fs.readFileSync(
      path.join(process.cwd(), 'mobile/customer/android/app/src/main/res/values/colors.xml'),
      'utf-8'
    )
    const mainActivity = fs.readFileSync(
      path.join(process.cwd(), 'mobile/customer/android/app/src/main/java/com/udaytravels/customer/MainActivity.java'),
      'utf-8'
    )
    const bootstrapSrc = fs.readFileSync(
      path.join(process.cwd(), 'components/native/CapacitorAppBootstrap.tsx'),
      'utf-8'
    )

    expect(stylesXml).toContain('Theme.AppCompat.Light.NoActionBar')
    expect(stylesXml).not.toContain('DayNight')
    expect(colorsXml).toContain('#FBF9F3')
    expect(mainActivity).toContain('MODE_NIGHT_NO')
    expect(mainActivity).toContain('FORCE_DARK_OFF')
    expect(bootstrapSrc).toContain("colorScheme = 'light'")
    expect(bootstrapSrc).toContain("html.classList.remove('dark'")
  })
})
