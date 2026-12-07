import { describe, it, expect } from 'vitest'
import { buildWhatsAppTicketLinks } from '@/lib/client/whatsapp-share'

describe('WhatsApp PDF Ticket Sharing Helper', () => {
  it('builds token-authenticated PDF & E-Ticket links and targeted wa.me URL for customer mobile', () => {
    const links = buildWhatsAppTicketLinks({
      ticketNo: 'UT-AP-ABC123',
      qrToken: 'signed_qr_tok_987',
      contactMobile: '+91 98900 66580',
      routeName: 'Ahilyanagar → Pune',
      travelDate: '2026-12-25',
      departureTime: '06:00',
      pickupStop: 'Office',
      dropStop: 'Wakadewadi',
      seats: ['A1', 'A2'],
      passengerNames: ['Rahul Deshmukh', 'Sneha Deshmukh'],
      totalInr: 400,
      origin: 'https://udaytravels.in',
    })

    expect(links.formattedMobile).toBe('9890066580')
    expect(links.pdfUrl).toBe(
      'https://udaytravels.in/api/tickets/UT-AP-ABC123/pdf?token=signed_qr_tok_987'
    )
    expect(links.ticketUrl).toBe(
      'https://udaytravels.in/ticket/UT-AP-ABC123?token=signed_qr_tok_987'
    )
    expect(links.whatsappUrl.startsWith('https://wa.me/919890066580?text=')).toBe(true)
    expect(links.messageText).toContain('UT-AP-ABC123')
    expect(links.messageText).toContain('Ahilyanagar → Pune')
    expect(links.messageText).toContain(links.pdfUrl)
    expect(links.messageText).toContain('Amount Paid: ₹400')
  })

  it('falls back to mobile query param when qrToken is omitted', () => {
    const links = buildWhatsAppTicketLinks({
      ticketNo: 'UT-PA-XYZ999',
      contactMobile: '9822098765',
      origin: 'https://udaytravels.in',
    })

    expect(links.pdfUrl).toBe(
      'https://udaytravels.in/api/tickets/UT-PA-XYZ999/pdf?mobile=9822098765'
    )
    expect(links.ticketUrl).toBe(
      'https://udaytravels.in/ticket/UT-PA-XYZ999?mobile=9822098765'
    )
    expect(links.whatsappUrl.startsWith('https://wa.me/919822098765?text=')).toBe(true)
  })
})
