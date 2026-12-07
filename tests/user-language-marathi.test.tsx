import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { renderToString } from 'react-dom/server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('route=AHM_PUN&date=2026-12-06'),
  useParams: () => ({ ticketNo: 'UDY-TEST-101' }),
}))

vi.mock('@/lib/auth/client-auth', () => ({
  subscribeToAuth: (cb: any) => {
    cb(null)
    return () => {}
  },
  signOutUser: vi.fn(),
  fetchCurrentProfile: vi.fn().mockResolvedValue(null),
  hasDeviceAccount: () => false,
  isUserLoggedIn: () => false,
}))

vi.mock('@/lib/firebase/client', () => ({
  getApiAuthHeaders: vi.fn().mockResolvedValue({}),
}))

import {
  UserLanguageProvider,
  cityLabel,
  dateLabel,
  seatTypeLabel,
  bookingStatusLabel,
} from '@/lib/i18n/user-language'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import NavDrawer from '@/components/navigation/NavDrawer'
import { HomeBookingCard } from '@/components/home/HomeBookingCard'
import DarkThemeStatsSection from '@/components/home/DarkThemeStatsSection'
import BlackThemeFooter from '@/components/footer/BlackThemeFooter'
import { BookingProgress } from '@/components/booking/BookingProgress'
import { FareSection } from '@/components/booking/FareSection'
import { PassengerList } from '@/components/booking/PassengerList'
import BusHirePage from '@/app/hire/page'
import OffersPage from '@/app/offers/page'
import GiftCardsPage from '@/app/gift-cards/page'

describe('User Panel English & Easy Marathi Language Support', () => {
  it('translates cities, dates, seat types, and statuses cleanly into easy Marathi', () => {
    expect(cityLabel('Ahilyanagar', 'en')).toBe('Ahilyanagar')
    expect(cityLabel('Ahilyanagar', 'mr')).toBe('अहिल्यानगर')
    expect(cityLabel('Pune', 'mr')).toBe('पुणे')

    expect(dateLabel('2026-12-06', 'mr')).toContain('रविवार')
    expect(dateLabel('2026-12-06', 'mr')).toContain('डिसेंबर')

    expect(seatTypeLabel('Seater', 'mr')).toContain('आसन')
    expect(bookingStatusLabel('CONFIRMED', 'mr')).toBe('पक्के तिकीट')
    expect(bookingStatusLabel('CANCELLED', 'mr')).toBe('रद्द केलेले')
  })

  it('defaults SSR rendering to English while displaying both English and मराठी switcher pills', () => {
    const html = renderToString(
      <UserLanguageProvider>
        <LanguageToggle />
        <HomeBookingCard />
        <DarkThemeStatsSection />
        <BlackThemeFooter />
        <BusHirePage />
      </UserLanguageProvider>
    )

    expect(html).toContain('English')
    expect(html).toContain('मराठी')
    expect(html).toContain('Find a bus')
    expect(html).toContain('Passengers per month')
    expect(html).toContain('Hire a Full Uday Travels Bus')
  })

  it('renders easy, understandable Marathi across Home, NavDrawer, Booking Flow, Bus Hire, Offers & Gift Cards', () => {
    const html = renderToString(
      <UserLanguageProvider initialLang="mr">
        <LanguageToggle />
        <NavDrawer open={true} onClose={() => {}} currentUser={null} onLogout={() => {}} />
        <HomeBookingCard />
        <DarkThemeStatsSection />
        <BlackThemeFooter />
        <BookingProgress currentStep={2} />
        <FareSection pricePerSeat={200} passengerCount={2} total={400} />
        <PassengerList
          passengers={[
            { name: 'राम पाटील', gender: 'MALE', age: 29, seatNo: '1A' },
          ]}
        />
        <BusHirePage />
        <OffersPage />
        <GiftCardsPage />
      </UserLanguageProvider>
    )

    // Language toggle buttons
    expect(html).toContain('English')
    expect(html).toContain('मराठी')
    const compactEn = renderToString(
      <UserLanguageProvider initialLang="en">
        <LanguageToggle compact />
      </UserLanguageProvider>
    )
    const compactMr = renderToString(
      <UserLanguageProvider initialLang="mr">
        <LanguageToggle compact />
      </UserLanguageProvider>
    )
    expect(compactEn).toContain('मराठी')
    expect(compactMr).toContain('>EN<')

    // NavDrawer easy Marathi
    expect(html).toContain('मेनू')
    expect(html).toContain('माझी तिकिटे')
    expect(html).toContain('पूर्ण बस भाड्याने घ्या')
    expect(html).toContain('उदय वॉलेट (शिल्लक)')

    // Home booking card & stats & footer
    expect(html).toContain('कुठून निघायचे')
    expect(html).toContain('कुठे जायचे')
    expect(html).toContain('प्रवासाची तारीख')
    expect(html).toContain('बस शोधा')
    expect(html).toContain('अहिल्यानगर')
    expect(html).toContain('पुणे')
    expect(html).toContain('दरमहा आनंदी प्रवासी')
    expect(html).toContain('नियम आणि अटी')

    // Booking progress, fare & passengers
    expect(html).toContain('प्रवासी')
    expect(html).toContain('तपासणी')
    expect(html).toContain('भाडे तपशील')
    expect(html).toContain('एकूण भरावी लागणारी रक्कम')
    expect(html).toContain('सीट 1A')

    // Bus hire, Offers, Gift Cards
    expect(html).toContain('तुमच्या ग्रुपसाठी पूर्ण उदय ट्रॅव्हल्स बस भाड्याने घ्या')
    expect(html).toContain('बस भाड्याची विनंती पाठवा')
    expect(html).toContain('सध्या कोणतीही ऑफर उपलब्ध नाही')
    expect(html).toContain('कोणतेही गिफ्ट कार्ड सापडले नाही')
  })

  it('keeps /driver excluded from passenger NavDrawer and Homepage source', () => {
    const navSrc = fs.readFileSync(
      path.join(process.cwd(), 'components', 'navigation', 'NavDrawer.tsx'),
      'utf8'
    )
    const homeSrc = fs.readFileSync(path.join(process.cwd(), 'app', 'page.tsx'), 'utf8')
    expect(navSrc).not.toContain('/driver')
    expect(homeSrc).not.toContain('/driver')
  })
})
