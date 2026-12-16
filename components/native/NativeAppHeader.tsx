'use client'

import React, { useLayoutEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Bell, UserRound } from 'lucide-react'
import { isCustomerAppContext } from '@/lib/native/capacitor-bridge'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'

export function useNativeCustomerAppMode(): boolean {
  const [nativeApp, setNativeApp] = useState(false)

  useLayoutEffect(() => {
    if (isCustomerAppContext()) {
      setNativeApp(true)
    }
  }, [])

  return nativeApp
}

export interface NativeAppHeaderProps {
  backHref?: string
  onBack?: () => void
  title?: string
  subtitle?: string
  showNotification?: boolean
  showProfile?: boolean
  profileInitial?: string | null
  rightSlot?: React.ReactNode
}

export function NativeAppHeader({
  backHref,
  onBack,
  title,
  subtitle,
  showNotification = false,
  showProfile = false,
  profileInitial,
  rightSlot,
}: NativeAppHeaderProps) {
  const { isMr } = useUserLanguage()

  return (
    <header
      data-testid="native-app-header"
      className="native-app-header sticky top-0 z-50 w-full bg-white border-b border-stone-200 pt-[env(safe-area-inset-top)] font-sans"
    >
      <div className="h-[58px] px-4 flex items-center justify-between gap-2 max-w-2xl mx-auto">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {backHref ? (
            <Link
              href={backHref}
              aria-label={isMr ? 'मागे जा' : 'Go back'}
              className="-ml-2 w-11 h-11 rounded-xl text-gray-900 hover:bg-stone-100 flex items-center justify-center no-underline shrink-0 active:scale-95 transition-colors"
            >
              <ArrowLeft size={20} strokeWidth={2.2} />
            </Link>
          ) : onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label={isMr ? 'मागे जा' : 'Go back'}
              className="-ml-2 w-11 h-11 rounded-xl text-gray-900 hover:bg-stone-100 flex items-center justify-center shrink-0 active:scale-95 transition-colors cursor-pointer bg-transparent border-0"
            >
              <ArrowLeft size={20} strokeWidth={2.2} />
            </button>
          ) : null}

          {title ? (
            <div className="min-w-0 flex-1">
              <div className="text-[16px] font-semibold text-gray-950 truncate leading-tight">
                {title}
              </div>
              {subtitle && (
                <div className="text-[12px] font-normal text-stone-500 truncate leading-tight mt-0.5">
                  {subtitle}
                </div>
              )}
            </div>
          ) : (
            <Link
              href="/"
              aria-label="Uday Travels Home"
              className="flex items-center gap-2 no-underline shrink-0"
            >
              <span
                className="w-7 h-7 rounded-lg bg-[#F8B018] text-gray-950 font-bold flex items-center justify-center text-[11px] tracking-tight shrink-0"
                style={{ backgroundColor: '#F8B018', color: '#111827' }}
              >
                UT
              </span>
              <span className="text-[15px] font-bold tracking-tight uppercase leading-none whitespace-nowrap">
                <span className="text-gray-950">UDAY</span>{' '}
                <span className="text-[#F8B018]">TRAVELS</span>
              </span>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {rightSlot}
          <LanguageToggle variant="light" compact />
          {showNotification && (
            <Link
              href="/bookings"
              aria-label={isMr ? 'सूचना व तिकिटे' : 'Notifications'}
              className="w-10 h-10 rounded-xl text-gray-800 hover:bg-stone-100 flex items-center justify-center no-underline shrink-0 active:scale-95 transition-colors"
            >
              <Bell size={19} strokeWidth={2} />
            </Link>
          )}
          {showProfile && (
            <Link
              href="/account"
              aria-label={isMr ? 'माझे खाते' : 'Account'}
              className="w-9 h-9 rounded-full bg-[#F8B018] text-gray-950 font-semibold text-xs flex items-center justify-center no-underline shrink-0 active:scale-95"
            >
              {profileInitial ? profileInitial : <UserRound size={17} strokeWidth={2.2} />}
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
