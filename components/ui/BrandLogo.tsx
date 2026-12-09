'use client'

import React from 'react'
import Link from 'next/link'

interface BrandLogoProps {
  theme?: 'dark' | 'light'
  size?: 'sm' | 'md' | 'lg'
  href?: string
  className?: string
  showText?: boolean
}

export function BrandLogo({
  theme = 'light',
  size = 'md',
  href = '/',
  className = '',
  showText = true,
}: BrandLogoProps) {
  const isDark = theme === 'dark'

  const markSize =
    size === 'sm'
      ? 'w-7 h-7 text-[11px] rounded-lg'
      : size === 'lg'
      ? 'w-10 h-10 text-sm rounded-xl'
      : 'w-7 h-7 sm:w-9 sm:h-9 text-[11px] sm:text-sm rounded-lg'

  const textSize =
    size === 'sm'
      ? 'text-sm'
      : size === 'lg'
      ? 'text-base sm:text-2xl'
      : 'text-sm sm:text-xl'

  const content = (
    <span className={`inline-flex items-center gap-2 sm:gap-2.5 group cursor-pointer select-none shrink-0 ${className}`}>
      {/* Solid Golden Yellow Mark with Deep Black 'UT' — matches main page header (UDAY TRAVELS) */}
      <span
        className={`brand-logo-mark ${markSize} bg-[#F8B018] text-black font-black flex items-center justify-center font-sans tracking-tight shadow-md transition-transform group-hover:scale-105 shrink-0`}
        aria-hidden="true"
        style={{
          backgroundColor: '#F8B018',
          color: '#0B0F19',
          fontWeight: 900,
        }}
      >
        UT
      </span>
      {showText && (
        <span
          className={`brand-logo-name font-chakra ${textSize} font-black uppercase tracking-tight leading-none whitespace-nowrap transition-colors ${
            isDark ? 'text-white' : 'text-gray-950'
          }`}
        >
          UDAY <span className="text-[#F8B018]">TRAVELS</span>
        </span>
      )}
    </span>
  )

  if (href) {
    return (
      <Link href={href} aria-label="Uday Travels Home" className="inline-flex items-center text-inherit no-underline shrink-0">
        {content}
      </Link>
    )
  }

  return content
}

export default BrandLogo
