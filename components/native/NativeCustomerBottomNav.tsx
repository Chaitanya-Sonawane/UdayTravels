'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Ticket, HelpCircle, UserRound } from 'lucide-react'
import { useUserLanguage } from '@/lib/i18n/user-language'

const HIDE_ON_PREFIXES = [
  '/seats',
  '/passengers',
  '/booking/summary',
  '/payment',
  '/ticket',
  '/login',
  '/driver',
  '/admin',
]

export function shouldShowCustomerBottomNav(pathname: string | null): boolean {
  const path = pathname || '/'
  return !HIDE_ON_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

export function NativeCustomerBottomNav() {
  const pathname = usePathname()
  const { isMr } = useUserLanguage()

  if (!shouldShowCustomerBottomNav(pathname)) return null

  const tabs = [
    { href: '/', label: isMr ? 'होम' : 'Home', icon: Home, matchExact: true },
    { href: '/bookings', label: isMr ? 'तिकिटे' : 'Bookings', icon: Ticket, matchExact: false },
    { href: '/help', label: isMr ? 'मदत' : 'Help', icon: HelpCircle, matchExact: false },
    { href: '/account', label: isMr ? 'खाते' : 'Account', icon: UserRound, matchExact: false },
  ]

  return (
    <nav
      aria-label={isMr ? 'अॅप मुख्य नॅव्हिगेशन' : 'App bottom navigation'}
      data-testid="native-customer-bottom-nav"
      className="fixed bottom-0 inset-x-0 z-[90] bg-white border-t border-stone-200 px-2 pb-[env(safe-area-inset-bottom)] font-sans"
    >
      <div className="max-w-lg mx-auto grid grid-cols-4 items-stretch">
        {tabs.map((tab) => {
          const isActive = tab.matchExact
            ? pathname === '/'
            : Boolean(pathname && (pathname === tab.href || pathname.startsWith(`${tab.href}/`)))
          const Icon = tab.icon

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative min-h-[56px] flex flex-col items-center justify-center gap-1 py-1.5 no-underline transition-colors ${
                isActive ? 'text-[#B45309]' : 'text-stone-500 hover:text-gray-900'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-10 h-[3px] rounded-b-full bg-[#F8B018]"
                />
              )}
              <Icon
                size={20}
                strokeWidth={isActive ? 2.25 : 1.75}
                className={isActive ? 'text-[#F8B018]' : 'text-stone-500'}
              />
              <span
                className={`text-[11.5px] leading-none tracking-tight ${
                  isActive ? 'font-semibold text-gray-950' : 'font-medium text-stone-500'
                }`}
              >
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
