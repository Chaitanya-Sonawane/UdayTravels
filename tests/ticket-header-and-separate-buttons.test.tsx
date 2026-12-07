import { describe, it, expect, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useParams: () => ({ ticketNo: 'UT-AP-QCS2UE' }),
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}))

// Mock mock-tickets
vi.mock('@/lib/mock-tickets', () => ({
  getTicket: (ticketNo: string) => ({
    ticketNo,
    pnr: ticketNo,
    qrToken: 'sample-qr-token',
    status: 'CONFIRMED',
    route: { from: 'Ahilyanagar', to: 'Pune' },
    travelDate: '2026-11-26',
    busNumber: 'MH 16 DP 4951',
    busType: '3+2 Seater',
    busName: 'Uday Express',
    pickup: { name: 'Ekvira Chowk', time: '06:30' },
    drop: { name: 'Four Points', time: '09:30' },
    passengers: [
      { name: 'Chaitanya Sonawane', age: 22, gender: 'male', seat: 'A3' },
      { name: 'ShreeNidhi', age: 5, gender: 'female', seat: 'B3' },
    ],
    fare: { perSeat: 200, total: 400 },
  }),
}))

// Mock client-auth & firebase
vi.mock('@/lib/auth/client-auth', () => ({
  subscribeToAuth: (cb: any) => {
    cb({ uid: 'test-user', isAnonymous: false })
    return () => {}
  },
  signOutUser: vi.fn(),
  fetchCurrentProfile: async () => ({ profile: { name: 'Test User' } }),
}))

vi.mock('@/lib/firebase/client', () => ({
  getApiAuthHeaders: async () => ({}),
}))

import TicketPage from '@/app/ticket/[ticketNo]/page'
import CancelTicketPage from '@/app/ticket/[ticketNo]/cancel/page'
import { CancelBookingButton } from '@/components/ui/CancelBookingButton'

describe('Ticket Page Header & Separate Buttons', () => {
  it('renders availability-style header on the ticket page with navigation links and clean header', () => {
    const html = renderToString(<TicketPage />)

    // Navigation bar does NOT contain the logo/return link per user specification
    expect(html).toContain('ticket-header-back')
    expect(html).not.toContain('availability-logo')

    // Check desktop navigation links matching Availability page
    expect(html).toContain('Book a seat')
    expect(html).toContain('/availability')
    expect(html).toContain('About Us')
    expect(html).toContain('/about')
    expect(html).toContain('Policies')
    expect(html).toContain('/policies')
    expect(html).toContain('Contact Us')
    expect(html).toContain('/contact')

    // Check mobile menu trigger & Account button
    expect(html).toContain('aria-label="Open menu"')
    expect(html).toContain('Account')
  })

  it('renders Go to Wallet button linking to /account', () => {
    const html = renderToString(<TicketPage />)
    expect(html).toContain('Go to Wallet')
    expect(html).toContain('href="/account"')
  })

  it('renders View all bookings and Cancel booking as two separate buttons', () => {
    const html = renderToString(<TicketPage />)

    // View all bookings link
    expect(html).toContain('View all bookings')
    expect(html).toContain('href="/bookings"')

    // Back to Home link below ticket
    expect(html).toContain('Back to Home')
    expect(html).toContain('href="/"')

    // Cancel booking button
    expect(html).toContain('Cancel booking')
    expect(html).toContain('<button type="button"')

    // Ensures it's not the old combined inline bullet text link
    expect(html).not.toContain('View all bookings • Cancel booking')
  })

  it('renders prominent ticket download options for PDF generation', () => {
    const html = renderToString(<TicketPage />)

    // PDF download link in actions card
    expect(html).toContain('Download Ticket (PDF)')
    expect(html).toContain('href="/api/tickets/UT-AP-QCS2UE/pdf"')
    expect(html).toContain('download="UdayTravels-UT-AP-QCS2UE.pdf"')

    // Full-screen desktop layout without side gutters
    expect(html).toContain('ticket-shell w-full')
    expect(html).toContain('lg:grid lg:grid-cols-12')
  })

  it('renders perforated paper ticket template with PNR banner, bus meta, pickup/drop band, passenger seat cards, fare & QR', () => {
    const html = renderToString(<TicketPage />)

    // Perforated paper ticket layout appears cleanly inside the 2-column shell
    const heroIndex = html.indexOf('Booking confirmed')
    const gridIndex = html.indexOf('lg:grid lg:grid-cols-12')
    expect(heroIndex).toBeGreaterThan(-1)
    expect(gridIndex).toBeGreaterThan(-1)

    expect(html).toContain('UDAY TRAVELS')
    expect(html).toContain('TICKET NO. (PNR)')
    expect(html).toContain('UT-AP-QCS2UE')
    expect(html).toContain('Ahilyanagar → Pune')
    expect(html).toContain('3+2 Seater')
    expect(html).toContain('MH 16 DP 4951')
    expect(html).toContain('BUS NUMBER')

    // Pickup & Drop band
    expect(html).toContain('PICKUP POINT')
    expect(html).toContain('Ekvira Chowk')
    expect(html).toContain('06:30')
    expect(html).toContain('Be at the stop by 06:15')
    expect(html).toContain('DROP POINT')
    expect(html).toContain('Four Points')
    expect(html).toContain('09:30')

    // Passenger Details cards with SEAT badges and Gender pills
    expect(html).toContain('PASSENGER DETAILS')
    expect(html).toContain('Chaitanya Sonawane')
    expect(html).toContain('A3')
    expect(html).toContain('M Male')
    expect(html).toContain('F Female')

    // Dashed fare row & boarding QR
    expect(html).toContain('Fare (2 seats × ₹200)')
    expect(html).toContain('₹400')
    expect(html).toContain('PAID')
    expect(html).toContain('SCAN FOR BOARDING')

    // Primary actions
    expect(html).toContain('Download Ticket (PDF)')
    expect(html).toContain('Book Return Trip')
  })

  it('renders availability-style header on the cancel ticket page', () => {
    const html = renderToString(<CancelTicketPage />)

    // Check back button and policy content
    expect(html).toContain('ticket-header-back')
    expect(html).toContain('Cancel Booking')
    expect(html).toContain('Uday Travels Policy')

    // Check navigation links
    expect(html).toContain('Book a seat')
    expect(html).toContain('/availability')
    expect(html).toContain('About Us')
    expect(html).toContain('/about')
    expect(html).toContain('Policies')
    expect(html).toContain('/policies')
    expect(html).toContain('Contact Us')
    expect(html).toContain('/contact')
    expect(html).toContain('aria-label="Open menu"')
  })

  it('renders shared CancelBookingButton consistently as button and link variants', () => {
    const buttonHtml = renderToString(<CancelBookingButton onClick={() => {}} />)
    expect(buttonHtml).toContain('Cancel booking')
    expect(buttonHtml).toContain('bg-white')
    expect(buttonHtml).toContain('border-rose-200')
    expect(buttonHtml).toContain('bg-rose-100/80')
    expect(buttonHtml).toContain('<button type="button"')

    const linkHtml = renderToString(
      <CancelBookingButton size="sm" href="/ticket/UT-AP-QCS2UE/cancel" />
    )
    expect(linkHtml).toContain('Cancel booking')
    expect(linkHtml).toContain('href="/ticket/UT-AP-QCS2UE/cancel"')
    expect(linkHtml).toContain('border-rose-200')
    expect(linkHtml).toContain('bg-rose-100/80')
  })
})
