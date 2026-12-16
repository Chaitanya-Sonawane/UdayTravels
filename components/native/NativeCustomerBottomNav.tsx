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
      className="fixed bottom-0 inset-x-0 z-[90] bg-white/95 backdrop-blur-xl border-t border-stone-200/90 shadow-[0_-6px_24px_rgba(17,24,39,0.06)] px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-lg mx-auto grid grid-cols-4 items-center gap-1.5">
        {tabs.map((tab) => {
          const isActive = tab.matchExact
            ? pathname === '/'
            : Boolean(pathname && (pathname === tab.href || pathname.startsWith(`${tab.href}/`)))
          const Icon = tab.icon

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition-all no-underline active:scale-95 ${
                isActive ? 'text-gray-950' : 'text-stone-400 hover:text-stone-700'
              }`}
            >
              <span
                className={`w-12 h-7 rounded-xl flex items-center justify-center transition-colors ${
                  isActive ? 'bg-[#F8B018]/25 text-gray-950' : 'bg-transparent'
                }`}
              >
                <Icon size={18} strokeWidth={isActive ? 2.5 : 2} className={isActive ? 'text-[#B45309]' : ''} />
              </span>
              <span className={`text-[11px] leading-none tracking-tight ${isActive ? 'font-extrabold text-gray-950' : 'font-semibold'}`}>
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
