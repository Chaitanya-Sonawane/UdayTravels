'use client'

import Link from 'next/link'
import { XCircle } from 'lucide-react'
import { useUserLanguage } from '@/lib/i18n/user-language'

export interface CancelBookingButtonProps {
  href?: string
  onClick?: () => void
  label?: string
  size?: 'sm' | 'md'
  className?: string
  'data-testid'?: string
}

/**
 * Shared light-theme Cancel Booking button used consistently across Ticket Details,
 * My Bookings, and Account Overview/History views.
 */
export function CancelBookingButton({
  href,
  onClick,
  label,
  size = 'md',
  className = '',
  'data-testid': dataTestId,
}: CancelBookingButtonProps) {
  const { isMr } = useUserLanguage()
  const displayLabel = label ?? (isMr ? 'तिकीट रद्द करा' : 'Cancel booking')
  const heightPadding = size === 'sm' ? 'h-[44px] px-3 rounded-xl' : 'w-full h-[50px] px-3.5 rounded-2xl'
  const baseClassName = `group ${heightPadding} bg-white hover:bg-rose-50/80 border border-rose-200 hover:border-rose-300 text-rose-700 font-bold text-xs flex items-center justify-center gap-2 shadow-xs hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap ${className}`

  const innerContent = (
    <>
      <span
        className={`${
          size === 'sm' ? 'w-6 h-6 rounded-md' : 'w-7 h-7 rounded-lg'
        } bg-rose-100/80 text-rose-600 flex items-center justify-center shrink-0`}
      >
        <XCircle size={size === 'sm' ? 13 : 14} className="stroke-[2.2]" />
      </span>
      <span>{displayLabel}</span>
    </>
  )

  if (href) {
    return (
      <Link href={href} data-testid={dataTestId} className={baseClassName}>
        {innerContent}
      </Link>
    )
  }

  return (
    <button type="button" onClick={onClick} data-testid={dataTestId} className={baseClassName}>
      {innerContent}
    </button>
  )
}
