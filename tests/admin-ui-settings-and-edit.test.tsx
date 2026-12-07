import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { NextRequest } from 'next/server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}))

import { getAdminDb } from '@/lib/firebase/admin'
import { DEFAULT_SETTINGS } from '@/lib/data/settings.repo'
import { TicketsRepository } from '@/lib/data/tickets.repo'
import { GET as getPublicSettings } from '@/app/api/settings/route'
import {
  GET as getAdminSettings,
  PUT as putAdminSettings,
} from '@/app/api/admin/settings/route'
import { PATCH as patchAdminTicket } from '@/app/api/admin/tickets/route'
import { PATCH as patchScopedTicket } from '@/app/api/tickets/[ticketNo]/route'
import AdminPage from '@/app/admin/page'
import { DriverAccessSection } from '@/components/admin/DriverAccessSection'
import { SiteSettingsEditorSection } from '@/components/admin/SiteSettingsEditorSection'
import { EditTicketDetailsModal } from '@/components/admin/EditTicketDetailsModal'
import DarkThemeStatsSection from '@/components/home/DarkThemeStatsSection'

describe('Editable App UI & Contacts, Ticket Detail Edits, and Admin Driver Access Hub', () => {
  beforeEach(async () => {
    const db = getAdminDb()
    for (const col of ['settings', 'tickets']) {
      const snap = await db.collection(col).get()
      for (const doc of snap.docs) {
        await db.collection(col).doc(doc.id).delete()
      }
    }
  })

  it('persists editable phone numbers, WhatsApp, email, and hero texts via /api/admin/settings and exposes them on GET /api/settings', async () => {
    const initialRes = await getPublicSettings(
      new Request('http://localhost/api/settings')
    )
    expect(initialRes.status).toBe(200)
    const initialJson = await initialRes.json()
    expect(initialJson.success).toBe(true)
    expect(initialJson.settings.contactPhone).toBe(DEFAULT_SETTINGS.contactPhone)

    const putRes = await putAdminSettings(
      new Request('http://localhost/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactPhone: '+91 98220 11223',
          whatsappNumber: '9822011223',
          supportEmail: 'desk@udaytravels.in',
          heroTagline: 'EXPRESS DAILY SERVICE',
          announcementBanner: 'Extra 07:00 AM coach added for Sunday!',
          statsEyebrow: 'LIVE FLEET NUMBERS',
          homeStats: [
            {
              id: 'passengers',
              endValue: 1200,
              decimals: 0,
              suffix: '+',
              label: 'Happy monthly riders',
              sublabel: 'Daily express highway service',
            },
          ],
        }),
      })
    )
    expect(putRes.status).toBe(200)
    const putJson = await putRes.json()
    expect(putJson.settings.contactPhone).toBe('+91 98220 11223')
    expect(putJson.settings.announcementBanner).toBe(
      'Extra 07:00 AM coach added for Sunday!'
    )
    expect(putJson.settings.statsEyebrow).toBe('LIVE FLEET NUMBERS')
    expect(putJson.settings.homeStats[0].endValue).toBe(1200)

    const getAdminRes = await getAdminSettings(
      new Request('http://localhost/api/admin/settings')
    )
    expect(getAdminRes.status).toBe(200)
    const adminJson = await getAdminRes.json()
    expect(adminJson.settings.contactPhone).toBe('+91 98220 11223')
    expect(adminJson.settings.whatsappNumber).toBe('9822011223')
    expect(adminJson.settings.supportEmail).toBe('desk@udaytravels.in')
    expect(adminJson.settings.heroTagline).toBe('EXPRESS DAILY SERVICE')

    const resetRes = await putAdminSettings(
      new Request('http://localhost/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetToDefaults: true }),
      })
    )
    expect(resetRes.status).toBe(200)
    const resetJson = await resetRes.json()
    expect(resetJson.settings.contactPhone).toBe(DEFAULT_SETTINGS.contactPhone)
  })

  it('allows Admin PATCH /api/admin/tickets and scoped user PATCH /api/tickets/[ticketNo] to update contactMobile, pickup, and passenger names while blocking unauthorized requests', async () => {
    const sampleTicket = {
      ticketNo: 'UT-EDIT-101',
      status: 'CONFIRMED' as const,
      tripId: 'trip_AHM_PUN_0630_20261210',
      routeId: 'AHM_PUN' as const,
      routeName: 'Ahilyanagar → Pune',
      travelDate: '2026-12-10',
      departureTime: '06:30',
      busNumber: 'MH 16 UT 1001',
      seats: ['1', '2'],
      passengers: [
        { seat: '1', name: 'Rohan Joshi', age: 29, gender: 'male' as const },
        { seat: '2', name: 'Meera Joshi', age: 27, gender: 'female' as const },
      ],
      pickup: { id: 'p1', name: 'Maliwada', time: '06:30' },
      drop: { id: 'd1', name: 'Swargate', time: '09:30' },
      contactMobile: '+919999900001',
      totalAmount: 400,
      paymentMethod: 'COUNTER_CASH',
      qrToken: 'qr-secret-edit-101',
      createdAt: '2026-12-05T10:00:00.000Z',
    }
    await TicketsRepository.saveTicket(sampleTicket as any)

    // 1. Admin edits passenger name, pickup, bus number & mobile
    const adminRes = await patchAdminTicket(
      new Request('http://localhost/api/admin/tickets', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketNo: 'UT-EDIT-101',
          contactMobile: '9823012345',
          pickupName: 'Savedi',
          busNumber: 'MH 16 UT 9999',
          passengers: [
            { seat: '1', name: 'Rohan R Joshi', age: 30, gender: 'male' },
            { seat: '2', name: 'Meera R Joshi', age: 28, gender: 'female' },
          ],
        }),
      })
    )
    expect(adminRes.status).toBe(200)
    const adminData = await adminRes.json()
    expect(adminData.ticket.contactMobile).toBe('9823012345')
    expect(adminData.ticket.pickup.name).toBe('Savedi')
    expect(adminData.ticket.busNumber).toBe('MH 16 UT 9999')
    expect(adminData.ticket.passengers[0].name).toBe('Rohan R Joshi')

    // 2. Unauthenticated public caller without token or mobile is rejected (403)
    const unauthReq = new NextRequest('http://localhost/api/tickets/UT-EDIT-101', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contactMobile: '9111122222' }),
    })
    const unauthRes = await patchScopedTicket(unauthReq, {
      params: Promise.resolve({ ticketNo: 'UT-EDIT-101' }),
    })
    expect(unauthRes.status).toBe(403)

    // 3. Valid ?token= holder updates mobile & pickup cleanly
    const tokenReq = new NextRequest(
      'http://localhost/api/tickets/UT-EDIT-101?token=qr-secret-edit-101',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactMobile: '9765432109',
          pickupName: 'Kotla Stand',
        }),
      }
    )
    const tokenRes = await patchScopedTicket(tokenReq, {
      params: Promise.resolve({ ticketNo: 'UT-EDIT-101' }),
    })
    expect(tokenRes.status).toBe(200)
    const tokenJson = await tokenRes.json()
    expect(tokenJson.ticket.contactMobile).toBe('9765432109')
    expect(tokenJson.ticket.pickup.name).toBe('Kotla Stand')

    const persisted = await TicketsRepository.getTicket('UT-EDIT-101')
    expect(persisted?.contactMobile).toBe('9765432109')
    expect(persisted?.pickup?.name).toBe('Kotla Stand')
  })

  it('renders Driver Access quick button, Section 6 Driver Access, and Section 7 App UI & Contacts inside AdminPage without breaking Sections 1-5', () => {
    const adminHtml = renderToString(<AdminPage />)
    expect(adminHtml).toContain('Driver Access')
    expect(adminHtml).toContain('6. Driver Access')
    expect(adminHtml).toContain('7. App UI &amp; Contacts')
    expect(adminHtml).toContain('1. Manual Office Booking')
    expect(adminHtml).toContain('2. Bus Schedule &amp; Seat Patterns')
    expect(adminHtml).toContain('3. Route, Seats &amp; Revenue')

    const driverSectionHtml = renderToString(<DriverAccessSection />)
    expect(driverSectionHtml).toContain('Single Reusable Driver Link')
    expect(driverSectionHtml).toContain('Authorize Number')

    const settingsHtml = renderToString(<SiteSettingsEditorSection />)
    expect(settingsHtml).toContain('App Numbers, Support Contacts')
    expect(settingsHtml).toContain('Main Page Numbers View')

    const statsHtml = renderToString(<DarkThemeStatsSection />)
    expect(statsHtml).toContain('Passengers per month')

    const modalHtml = renderToString(
      <EditTicketDetailsModal
        mode="admin"
        ticket={{
          ticketNo: 'UT-100',
          contactMobile: '9890066580',
          pickupName: 'Maliwada',
          dropName: 'Swargate',
          busNumber: 'MH 16 AB 1234',
          passengers: [{ seat: '1', name: 'Test User', age: 25, gender: 'male' }],
        }}
        onClose={() => {}}
        onSaved={() => {}}
      />
    )
    expect(modalHtml).toContain('Edit Details')
    expect(modalHtml).toContain('UT-100')
    expect(modalHtml).toContain('Save Changes')
  })
})
