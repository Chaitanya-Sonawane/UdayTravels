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
import { NativeAppHeader } from '@/components/native/NativeAppHeader'
import { DEFAULT_SETTINGS } from '@/lib/config/site-settings'

describe('Uday Travels Mobile App Complete UI Refinement', () => {
  it('preserves full website landing page untouched for SSR/web visitors', () => {
    const html = renderToString(<HomePage />)
    expect(html).toContain('MAKE THE')
    expect(html).toContain('Find a bus')
  })

  it('renders Uber-clean compact Home page without marketing headlines, extra headings, or bus artwork', () => {
    const html = renderToString(
      <NativeCustomerHome
        currentUser={{ displayName: 'Chaitanya', isAnonymous: false } as any}
        userName="Chaitanya"
        siteSettings={DEFAULT_SETTINGS}
      />
    )
    expect(html).toContain('data-testid="native-customer-home"')
    expect(html).toContain('data-testid="native-app-header"')
    expect(html).toContain('UDAY')
    expect(html).toContain('TRAVELS')
    expect(html).toContain('From')
    expect(html).toContain('To')
    expect(html).toContain('1 Passenger')
    expect(html).toContain('Today')
    expect(html).toContain('Tomorrow')
    expect(html).toContain('Search Buses')
    expect(html).toContain('Track Bus')
    expect(html).toContain('Wallet')
    expect(html).toContain('Bus Hire')

    expect(html).not.toContain('Book your bus journey')
    expect(html).not.toContain('Where do you want to go?')
    expect(html).not.toContain('Live Departures')
    expect(html).not.toContain('MAKE THE')
    expect(html).not.toContain('<img')
  })

  it('uses consistent Inter global header with UDAY in black and TRAVELS in brand yellow', () => {
    const html = renderToString(<NativeAppHeader backHref="/" showNotification showProfile />)
    expect(html).toContain('data-testid="native-app-header"')
    expect(html).toContain('text-gray-950')
    expect(html).toContain('text-[#F8B018]')
    expect(html).toContain('UDAY')
    expect(html).toContain('TRAVELS')
  })

  it('renders minimalist 4-tab yellow-highlighted bottom navigation and hides on checkout/driver/admin routes', () => {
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
    expect(shouldShowCustomerBottomNav('/admin')).toBe(false)

    mockPathname.mockReturnValue('/seats')
    expect(renderToString(<NativeCustomerBottomNav />)).toBe('')
  })

  it('applies unified customer app design system across all customer routes while excluding driver & admin', () => {
    for (const route of [
      '/',
      '/availability',
      '/passengers',
      '/seats',
      '/booking/summary',
      '/bookings',
      '/wallet',
      '/track',
      '/hire',
      '/help',
      '/about',
      '/policies',
      '/offers',
      '/gift-cards',
      '/contact',
      '/account',
    ]) {
      expect(shouldApplyCustomerAppUi(route)).toBe(true)
    }

    expect(shouldApplyCustomerAppUi('/driver')).toBe(false)
    expect(shouldApplyCustomerAppUi('/driver/tok')).toBe(false)
    expect(shouldApplyCustomerAppUi('/admin')).toBe(false)

    const layoutTsx = fs.readFileSync(path.join(process.cwd(), 'app/layout.tsx'), 'utf-8')
    expect(layoutTsx).toContain('Noto_Sans_Devanagari')
    const globalsCss = fs.readFileSync(path.join(process.cwd(), 'app/globals.css'), 'utf-8')
    expect(globalsCss).toContain('var(--next-font-inter), var(--next-font-devanagari)')
    expect(globalsCss).toContain('min-height: 50px')
  })

  it('enforces Light Mode, compact connectivity banner, keyboard handling, and Create Account refinements', () => {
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
    const accountSrc = fs.readFileSync(
      path.join(process.cwd(), 'app/account/page.tsx'),
      'utf-8'
    )

    expect(stylesXml).toContain('Theme.AppCompat.Light.NoActionBar')
    expect(stylesXml).not.toContain('DayNight')
    expect(colorsXml).toContain('#FFFFFF')
    expect(mainActivity).toContain('MODE_NIGHT_NO')
    expect(mainActivity).toContain('FORCE_DARK_OFF')
    expect(bootstrapSrc).toContain("colorScheme = 'light'")
    expect(bootstrapSrc).toContain('compact-offline-banner')
    expect(bootstrapSrc).toContain('scrollIntoView')
    expect(accountSrc).not.toContain('Passenger details')
    expect(accountSrc).toContain('pb-28')
  })
})
