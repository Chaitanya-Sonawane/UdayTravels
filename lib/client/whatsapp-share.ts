'use client'

import { getApiAuthHeaders } from '@/lib/firebase/client'
import {
  isNativeCapacitor,
  openExternalUrlNative,
  saveAndSharePdfNative,
} from '@/lib/native/capacitor-bridge'

export interface ShareTicketWhatsAppInput {
  ticketNo: string
  qrToken?: string
  contactMobile?: string
  routeName?: string
  travelDate?: string
  departureTime?: string
  seats?: string[]
  pickupStop?: string
  dropStop?: string
  totalInr?: number
  passengerNames?: string[]
  origin?: string
}

export interface WhatsAppShareLinks {
  pdfPath: string
  pdfUrl: string
  ticketUrl: string
  whatsappUrl: string
  messageText: string
  formattedMobile: string
}

function normalizeTenDigits(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : digits
}

/**
 * Builds authenticated ticket PDF / e-ticket URLs and pre-filled WhatsApp share link.
 */
export function buildWhatsAppTicketLinks(input: ShareTicketWhatsAppInput): WhatsAppShareLinks {
  const origin =
    input.origin ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '')

  const tenDigits = normalizeTenDigits(input.contactMobile)
  const accessParam = input.qrToken
    ? `?token=${encodeURIComponent(input.qrToken)}`
    : tenDigits.length === 10
    ? `?mobile=${encodeURIComponent(tenDigits)}`
    : ''

  const encodedNo = encodeURIComponent(input.ticketNo)
  const pdfPath = `/api/tickets/${encodedNo}/pdf${accessParam}`
  const ticketPath = `/ticket/${encodedNo}${accessParam}`
  const pdfUrl = origin ? `${origin}${pdfPath}` : pdfPath
  const ticketUrl = origin ? `${origin}${ticketPath}` : ticketPath

  const lines: string[] = [
    '*Uday Travels — Confirmed E-Ticket*',
    `Ticket No: *${input.ticketNo}*`,
  ]
  if (input.routeName) lines.push(`Route: ${input.routeName}`)
  if (input.travelDate) {
    lines.push(
      `Journey: ${input.travelDate}${input.departureTime ? ` · ${input.departureTime}` : ''}`
    )
  }
  if (input.pickupStop || input.dropStop) {
    lines.push(`Boarding / Drop: ${input.pickupStop || '-'} → ${input.dropStop || '-'}`)
  }
  if (input.seats && input.seats.length > 0) {
    lines.push(`Seat(s): ${input.seats.join(', ')}`)
  }
  if (input.passengerNames && input.passengerNames.length > 0) {
    lines.push(`Passenger(s): ${input.passengerNames.join(', ')}`)
  }
  if (typeof input.totalInr === 'number' && !Number.isNaN(input.totalInr)) {
    lines.push(`Amount Paid: ₹${input.totalInr}`)
  }
  lines.push('', `Download Ticket PDF:`, pdfUrl, '', `View E-Ticket:`, ticketUrl)

  const messageText = lines.join('\n')
  const whatsappUrl =
    tenDigits.length === 10
      ? `https://wa.me/91${tenDigits}?text=${encodeURIComponent(messageText)}`
      : `https://wa.me/?text=${encodeURIComponent(messageText)}`

  return {
    pdfPath,
    pdfUrl,
    ticketUrl,
    whatsappUrl,
    messageText,
    formattedMobile: tenDigits,
  }
}

export type WhatsAppShareOutcome =
  | { mode: 'native_file'; message: string }
  | { mode: 'whatsapp_web'; message: string }
  | { mode: 'cancelled'; message: string }

/**
 * Shares the generated ticket PDF directly via Web Share (WhatsApp app on mobile/supported browsers)
 * or opens the passenger's WhatsApp chat with the direct authenticated PDF link and downloads the PDF locally
 * for quick attachment on desktop browsers.
 */
export async function shareTicketPdfToWhatsApp(
  input: ShareTicketWhatsAppInput
): Promise<WhatsAppShareOutcome> {
  const links = buildWhatsAppTicketLinks(input)

  let pdfBlob: Blob | null = null
  try {
    const headers = await getApiAuthHeaders()
    const res = await fetch(links.pdfPath, {
      headers,
      credentials: 'include',
    })
    if (res.ok) {
      pdfBlob = await res.blob()
    }
  } catch {
    // Proceed with direct authenticated link in WhatsApp message if pre-fetch fails
  }

  // Native Android Capacitor flow: write PDF via Filesystem and trigger Android Share / WhatsApp
  if (pdfBlob && isNativeCapacitor()) {
    const shared = await saveAndSharePdfNative({
      blob: pdfBlob,
      fileName: `UdayTravels-${input.ticketNo}.pdf`,
      title: `Uday Travels Ticket ${input.ticketNo}`,
      text: links.messageText,
      preferShareSheet: true,
    })
    if (shared.ok) {
      return { mode: 'native_file', message: 'Ticket PDF shared via Android share sheet.' }
    }
  }

  if (pdfBlob && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const pdfFile = new File([pdfBlob], `UdayTravels-${input.ticketNo}.pdf`, {
        type: 'application/pdf',
      })
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [pdfFile] })
      if (canShareFiles) {
        await navigator.share({
          title: `Uday Travels Ticket ${input.ticketNo}`,
          text: links.messageText,
          files: [pdfFile],
        })
        return { mode: 'native_file', message: 'PDF shared directly via device share sheet.' }
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { mode: 'cancelled', message: 'Share cancelled.' }
      }
    }
  }

  // Desktop / fallback flow: trigger PDF download so staff can drag-drop attach if desired, and open WhatsApp chat
  if (pdfBlob && typeof document !== 'undefined') {
    try {
      const blobUrl = URL.createObjectURL(pdfBlob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = `UdayTravels-${input.ticketNo}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500)
    } catch {}
  }

  if (typeof window !== 'undefined') {
    if (isNativeCapacitor()) {
      await openExternalUrlNative(links.whatsappUrl)
    } else {
      window.open(links.whatsappUrl, '_blank', 'noopener,noreferrer')
    }
  }

  return {
    mode: 'whatsapp_web',
    message:
      links.formattedMobile.length === 10
        ? `WhatsApp opened for +91 ${links.formattedMobile} with PDF link (and PDF downloaded for quick attachment).`
        : 'WhatsApp opened with ticket PDF link (and PDF downloaded for quick attachment).',
  }
}
