'use client'

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Download, MoreVertical, Ticket, XCircle } from 'lucide-react'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { useUserLanguage } from '@/lib/i18n/user-language'

export interface BookingOptionsMenuProps {
  ticketNo: string
  canCancel?: boolean
  cancelHref?: string
  onCancelClick?: () => void
  viewHref?: string
  pdfHref?: string
  defaultOpen?: boolean
}

/**
 * Corner three-dot overflow menu for My Bookings ticket cards.
 * Keeps ticket actions clean while providing quick access to View Ticket, PDF download, and Cancellation.
 */
export function BookingOptionsMenu({
  ticketNo,
  canCancel = false,
  cancelHref,
  onCancelClick,
  viewHref,
  pdfHref,
  defaultOpen = false,
}: BookingOptionsMenuProps) {
  const { isMr } = useUserLanguage()
  const [open, setOpen] = useState(defaultOpen)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  const targetViewHref = viewHref || `/ticket/${ticketNo}`
  const targetPdfHref = pdfHref || `/api/tickets/${ticketNo}/pdf`

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`More options for ${ticketNo}`}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid={`ticket-menu-${ticketNo}`}
        className="w-9 h-9 rounded-xl border border-gray-200/90 bg-white hover:bg-gray-50 hover:border-amber-300 text-gray-600 hover:text-gray-950 flex items-center justify-center shadow-2xs transition-all cursor-pointer"
      >
        <MoreVertical size={17} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label={`Ticket options for ${ticketNo}`}
          className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-2xl bg-white border border-gray-200 shadow-xl py-1.5 animate-in fade-in zoom-in-95 duration-150"
        >
          <Link
            href={targetViewHref}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="px-3.5 py-2.5 text-xs font-bold text-gray-800 hover:bg-amber-50/70 hover:text-gray-950 flex items-center gap-2.5 transition-colors"
          >
            <Ticket size={14} className="text-[#D97706] shrink-0" />
            <span>{isMr ? 'तिकीट पहा' : 'View Ticket'}</span>
          </Link>

          <a
            href={targetPdfHref}
            download={`UdayTravels-${ticketNo}.pdf`}
            role="menuitem"
            onClick={async (e) => {
              e.preventDefault()
              setOpen(false)
              try {
                const headers = await getApiAuthHeaders()
                const res = await fetch(targetPdfHref, { headers })
                if (!res.ok) throw new Error('Download failed')
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = `UdayTravels-${ticketNo}.pdf`
                document.body.appendChild(link)
                link.click()
                link.remove()
                URL.revokeObjectURL(url)
              } catch {
                window.location.href = targetPdfHref
              }
            }}
            className="px-3.5 py-2.5 text-xs font-bold text-gray-800 hover:bg-amber-50/70 hover:text-gray-950 flex items-center gap-2.5 transition-colors"
          >
            <Download size={14} className="text-amber-600 shrink-0" />
            <span>{isMr ? 'तिकीट डाउनलोड करा (PDF)' : 'Download Ticket (PDF)'}</span>
          </a>

          {canCancel && (onCancelClick || cancelHref) && (
            <>
              <div className="my-1 border-t border-gray-100" />
              {onCancelClick ? (
                <button
                  type="button"
                  role="menuitem"
                  data-testid={`cancel-option-${ticketNo}`}
                  onClick={() => {
                    setOpen(false)
                    onCancelClick()
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <span className="w-5 h-5 rounded-md bg-rose-100/90 text-rose-600 flex items-center justify-center shrink-0">
                    <XCircle size={13} className="stroke-[2.2]" />
                  </span>
                  <span>{isMr ? 'तिकीट रद्द करा' : 'Cancellation / Cancel booking'}</span>
                </button>
              ) : (
                <Link
                  href={cancelHref as string}
                  role="menuitem"
                  data-testid={`cancel-option-${ticketNo}`}
                  onClick={() => setOpen(false)}
                  className="w-full px-3.5 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                >
                  <span className="w-5 h-5 rounded-md bg-rose-100/90 text-rose-600 flex items-center justify-center shrink-0">
                    <XCircle size={13} className="stroke-[2.2]" />
                  </span>
                  <span>{isMr ? 'तिकीट रद्द करा' : 'Cancellation / Cancel booking'}</span>
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
