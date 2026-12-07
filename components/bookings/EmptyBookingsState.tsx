'use client'

import React from 'react'
import Link from 'next/link'
import { useUserLanguage } from '@/lib/i18n/user-language'

export interface EmptyBookingsStateProps {
  title?: string
  subtitle?: string
  ctaHref?: string
  ctaLabel?: string
  extraAction?: React.ReactNode
  className?: string
}

/**
 * Shared empty-state card displayed across My Bookings views when the user
 * has no previous, upcoming, completed, or cancelled trips.
 */
export function EmptyBookingsState({
  title,
  subtitle,
  ctaHref = '/availability',
  ctaLabel,
  extraAction,
  className = '',
}: EmptyBookingsStateProps) {
  const { isMr } = useUserLanguage()
  const displayTitle = title ?? (isMr ? 'तुमचे कोणतेही पुढील प्रवास नाहीत.' : 'You have no upcoming trips.')
  const displaySubtitle = subtitle ?? (isMr ? 'आजच तुमचे नवीन तिकीट बुक करा!' : 'Plan your next journey today!')
  const displayCta = ctaLabel ?? (isMr ? 'तिकीट बुक करा' : 'Book now')
  return (
    <div
      className={`bg-white rounded-3xl border border-amber-100/90 p-9 sm:p-14 text-center space-y-4 shadow-xs ${className}`}
    >
      <svg
        width="124"
        height="94"
        viewBox="0 0 124 94"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="mx-auto"
        aria-hidden="true"
      >
        <ellipse cx="64" cy="84" rx="46" ry="5" fill="#EDE9E0" />
        {/* Small plant */}
        <path d="M23 73C19 71 17 65 20 62C23 64 25 69 23 73Z" fill="#10B981" />
        <path d="M25 73C26 67 24 61 27 58C30 61 29 68 25 73Z" fill="#059669" />
        <path d="M27 73C30 70 33 65 31 62C28 64 26 68 27 73Z" fill="#34D399" />
        <path d="M19 73H31L29.5 82H20.5L19 73Z" fill="#F43F5E" />
        {/* Dark suitcase */}
        <rect x="35" y="45" width="58" height="36" rx="8" fill="#1F1918" />
        <rect x="57" y="59" width="14" height="5" rx="2.5" fill="#F8B018" />
        {/* Top gold carry-on bag */}
        <path
          d="M54 20V16C54 13.7909 55.7909 12 58 12H70C72.2091 12 74 13.7909 74 16V20"
          stroke="#F59E0B"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <rect x="40" y="20" width="48" height="27" rx="7" fill="#F8B018" />
        <rect x="57" y="34" width="14" height="4.5" rx="2.25" fill="#FFFFFF" />
      </svg>

      <div className="space-y-1.5">
        <h3 className="text-lg sm:text-xl font-extrabold text-gray-950 m-0">{displayTitle}</h3>
        <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto m-0">{displaySubtitle}</p>
      </div>

      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        {extraAction}
        <Link
          href={ctaHref}
          className="inline-flex items-center justify-center px-8 h-11 rounded-full bg-[#F8B018] hover:bg-[#e5a212] text-gray-950 font-extrabold text-sm shadow-xs transition-all"
        >
          {displayCta}
        </Link>
      </div>
    </div>
  )
}
