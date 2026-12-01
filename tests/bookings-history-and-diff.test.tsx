import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'

// Mock next/navigation
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}))

// Mock client-auth & firebase
vi.mock('@/lib/auth/client-auth', () => ({
  subscribeToAuth: (cb: any) => {
    cb({ uid: 'user-123', isAnonymous: false })
    return () => {}
  },
  signOutUser: vi.fn(),
  fetchCurrentProfile: async () => ({ profile: { name: 'Chaitanya Sonawane' } }),
}))

vi.mock('@/lib/firebase/client', () => ({
  getApiAuthHeaders: async () => ({}),
}))

// Mock Firebase Admin DB for TicketsRepository tests
const mockDocs = [
  {
    id: 'UT-AP-UPCOMING',
    data: () => ({
      ticketNo: 'UT-AP-UPCOMING',
      uid: 'user-123',
      status: 'CONFIRMED',
      bookedAt: '2026-12-01T10:00:00Z',
      contactMobile: '9876543210',
      route: { from: 'Ahilyanagar', to: 'Pune' },
    }),
  },
  {
    id: 'UT-PA-LEGACY',
    data: () => ({
      ticketNo: 'UT-PA-LEGACY',
      userId: 'user-123',
      status: 'REFUND_INITIATED',
      createdAt: '2026-11-28T08:00:00Z',
      contactMobile: '9876543210',
      route: { from: 'Pune', to: 'Ahilyanagar' },
    }),
  },
  {
    id: 'UT-AP-OTHERUSER',
    data: () => ({
      ticketNo: 'UT-AP-OTHERUSER',
      uid: 'other-user-999',
      status: 'CONFIRMED',
      bookedAt: '2026-12-02T09:00:00Z',
      contactMobile: '9876543210', // intentionally shared contactMobile to verify strict UID isolation
      route: { from: 'Ahilyanagar', to: 'Pune' },
    }),
  },
]

vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: () => ({
      get: async () => ({
        forEach: (cb: (doc: any) => void) => mockDocs.forEach(cb),
      }),
    }),
  }),
}))

import BookingsPage from '@/app/bookings/page'
import { EmptyBookingsState } from '@/components/bookings/EmptyBookingsState'
import { BookingOptionsMenu } from '@/components/bookings/BookingOptionsMenu'
import { TicketsRepository } from '@/lib/data/tickets.repo'

describe('My Bookings Page & Historical Tickets Repository', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders My Bookings shell cleanly with laptop grid layout, filters, and search', () => {
    const html = renderToString(<BookingsPage />)

    expect(html).toContain('My Bookings')
    expect(html).toContain('lg:max-w-6xl')
    expect(html).toContain('All (0)')
    expect(html).toContain('Upcoming (0)')
    expect(html).toContain('Previous / Past (0)')
    expect(html).toContain('Cancelled (0)')
    expect(html).toContain('bg-[#F8B018]')
    expect(html).not.toContain('bg-[#0B0F19]')
    expect(html).not.toContain('Upcoming Trip')
    expect(html).not.toContain('Refunded / Void')
    expect(html).not.toContain('Live GPS Bus Tracking')
    expect(html).toContain('Search PNR, route, or passenger...')
    expect(html).toContain('Book a seat')
    expect(html).toContain('/availability')
  })

  it('renders clean no-bookings empty state with luggage illustration and Book now CTA', () => {
    const html = renderToString(<EmptyBookingsState />)
    expect(html).toContain('You have no upcoming trips.')
    expect(html).toContain('Plan your next journey today!')
    expect(html).toContain('Book now')
    expect(html).toContain('href="/availability"')
  })

  it('renders corner three-dot menu containing View Ticket, Download PDF, and Cancellation option', () => {
    const closedHtml = renderToString(
      <BookingOptionsMenu ticketNo="UT-AP-TEST1" canCancel cancelHref="/ticket/UT-AP-TEST1/cancel" />
    )
    expect(closedHtml).toContain('data-testid="ticket-menu-UT-AP-TEST1"')
    expect(closedHtml).not.toContain('Cancellation / Cancel booking')

    const openHtml = renderToString(
      <BookingOptionsMenu ticketNo="UT-AP-TEST1" canCancel cancelHref="/ticket/UT-AP-TEST1/cancel" defaultOpen />
    )
    expect(openHtml).toContain('View Ticket')
    expect(openHtml).toContain('Download Ticket (PDF)')
    expect(openHtml).toContain('Cancellation / Cancel booking')
    expect(openHtml).toContain('href="/ticket/UT-AP-TEST1/cancel"')
  })

  it('lists all user tickets (uid + legacy userId), normalizes cancelled/refunded, sorts newest first, and isolates accounts', async () => {
    const tickets = await TicketsRepository.listUserTickets('user-123')

    expect(tickets.map((t) => t.ticketNo)).toEqual(['UT-AP-UPCOMING', 'UT-PA-LEGACY'])
    expect(tickets[0]?.status).toBe('CONFIRMED')
    expect(tickets[1]?.status).toBe('CANCELLED')
    expect(tickets.some((t) => t.ticketNo === 'UT-AP-OTHERUSER')).toBe(false)
  })
})
