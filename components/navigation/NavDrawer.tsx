'use client'

import React from 'react'
import Link from 'next/link'
import {
  X,
  List,
  UserRound,
  Wallet,
  Gift,
  Tag,
  Info,
  HelpCircle,
  RotateCcw,
  FileText,
  PhoneCall,
  LogOut,
  ChevronRight,
  Bus,
  Compass,
} from 'lucide-react'
import { User } from 'firebase/auth'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'
import { useOnboardingTour } from '@/components/onboarding/OnboardingTourProvider'

interface NavDrawerProps {
  open: boolean
  onClose: () => void
  currentUser: User | null
  userName?: string
  userPhone?: string
  onLogout: () => Promise<void> | void
  theme?: 'light' | 'dark'
}

function NavReplayTourItem({
  isLight,
  isMr,
  onClose,
}: {
  isLight: boolean
  isMr: boolean
  onClose: () => void
}) {
  const { startTour } = useOnboardingTour()
  return (
    <button
      type="button"
      onClick={() => {
        onClose()
        window.setTimeout(() => startTour(0), 120)
      }}
      className={`w-full px-4 py-3 rounded-2xl flex items-center justify-between border transition-all group cursor-pointer ${
        isLight
          ? 'bg-purple-50/70 hover:bg-purple-100/70 border-purple-200/80 text-purple-950 font-medium'
          : 'bg-purple-500/10 hover:bg-purple-500/20 border-purple-400/25 text-white/90 font-medium'
      }`}
    >
      <div className="flex items-center gap-3.5">
        <Compass size={18} className={isLight ? 'text-[#6D28D9]' : 'text-[#C4B5FD]'} />
        <span className="text-sm font-medium">
          {isMr ? 'बुकिंग मार्गदर्शक पुन्हा पहा' : 'Replay Booking Guide'}
        </span>
      </div>
      <ChevronRight
        size={18}
        className={`${isLight ? 'text-purple-500' : 'text-purple-300/70'} group-hover:translate-x-1 transition-transform`}
      />
    </button>
  )
}

function NavLinkItem({
  href,
  icon: Icon,
  label,
  mrLabel,
  isActive = false,
  isLight,
  onClick,
}: {
  href: string
  icon: React.ComponentType<{ size: number; className?: string }>
  label: string
  mrLabel?: string
  isActive?: boolean
  isLight: boolean
  onClick: () => void
}) {
  const { isMr } = useUserLanguage()
  const displayLabel = isMr && mrLabel ? mrLabel : label
  if (isActive) {
    return (
      <Link
        href={href}
        onClick={onClick}
        className={`px-4 py-3 rounded-2xl flex items-center justify-between transition-all group cursor-pointer shadow-sm ${
          isLight
            ? 'bg-amber-100/70 border border-amber-300 hover:bg-amber-100 text-amber-950 font-bold shadow-amber-200/50'
            : 'bg-[#F8B018]/15 border border-[#F8B018]/45 hover:bg-[#F8B018]/25 text-white font-bold shadow-[#F8B018]/10'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <Icon size={18} className={`${isLight ? 'text-[#D97706]' : 'text-[#F8B018]'} stroke-[2.4]`} />
          <span
            className={`text-sm font-bold transition-colors ${
              isLight ? 'text-amber-950 group-hover:text-black' : 'text-white group-hover:text-[#F8B018]'
            }`}
          >
            {displayLabel}
          </span>
        </div>
        <ChevronRight
          size={18}
          className={`${isLight ? 'text-[#D97706]' : 'text-[#F8B018]'} group-hover:translate-x-1 transition-transform`}
        />
      </Link>
    )
  }

  return (
    <Link
      href={href}
      onClick={onClick}
      className={`px-4 py-3 rounded-2xl flex items-center justify-between border transition-all group cursor-pointer ${
        isLight
          ? 'bg-gray-50/80 hover:bg-amber-50/80 hover:border-amber-300 border-gray-200/90 text-gray-800 font-medium'
          : 'bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border-white/5 text-white/90 font-medium'
      }`}
    >
      <div className="flex items-center gap-3.5">
        <Icon size={18} className={isLight ? 'text-[#D97706]' : 'text-[#F8B018]'} />
        <span
          className={`text-sm font-medium transition-colors ${
            isLight ? 'text-gray-800 group-hover:text-gray-950' : 'text-white/90 group-hover:text-white'
          }`}
        >
          {displayLabel}
        </span>
      </div>
      <ChevronRight
        size={18}
        className={`transition-transform group-hover:translate-x-1 ${
          isLight ? 'text-gray-400 group-hover:text-[#D97706]' : 'text-white/40 group-hover:text-[#F8B018]'
        }`}
      />
    </Link>
  )
}

export default function NavDrawer({
  open,
  onClose,
  currentUser,
  userName = '',
  userPhone = '',
  onLogout,
  theme = 'dark',
}: NavDrawerProps) {
  const [localProfile, setLocalProfile] = React.useState<{ name?: string; phone?: string; mobile?: string } | null>(null)
  const [loggingOut, setLoggingOut] = React.useState(false)

  React.useEffect(() => {
    if (typeof window === 'undefined') return
    const syncLocal = () => {
      try {
        const stored = localStorage.getItem('uday_user_profile')
        if (stored) {
          setLocalProfile(JSON.parse(stored))
        } else {
          setLocalProfile(null)
        }
      } catch {
        setLocalProfile(null)
      }
    }
    syncLocal()
    const handleAuthChanged = (ev: any) => {
      if (!ev?.detail) setLocalProfile(null)
      else syncLocal()
    }
    window.addEventListener('uday_auth_changed', handleAuthChanged)
    return () => window.removeEventListener('uday_auth_changed', handleAuthChanged)
  }, [open])

  React.useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const prevHtmlOverflow = document.documentElement.style.overflow
    const prevBodyOverflow = document.body.style.overflow
    const prevOverscroll = document.body.style.overscrollBehavior
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    document.body.style.overscrollBehavior = 'none'
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow
      document.body.style.overflow = prevBodyOverflow
      document.body.style.overscrollBehavior = prevOverscroll
    }
  }, [open])

  if (!open) return null

  return (
    <NavDrawerInner
      onClose={onClose}
      currentUser={currentUser}
      userName={userName}
      userPhone={userPhone}
      onLogout={onLogout}
      theme={theme}
      localProfile={localProfile}
      setLocalProfile={setLocalProfile}
      loggingOut={loggingOut}
      setLoggingOut={setLoggingOut}
    />
  )
}

function NavDrawerInner({
  onClose,
  currentUser,
  userName,
  userPhone,
  onLogout,
  theme,
  localProfile,
  setLocalProfile,
  loggingOut,
  setLoggingOut,
}: {
  onClose: () => void
  currentUser: User | null
  userName?: string
  userPhone?: string
  onLogout: () => Promise<void> | void
  theme: 'light' | 'dark'
  localProfile: { name?: string; phone?: string; mobile?: string } | null
  setLocalProfile: React.Dispatch<React.SetStateAction<{ name?: string; phone?: string; mobile?: string } | null>>
  loggingOut: boolean
  setLoggingOut: React.Dispatch<React.SetStateAction<boolean>>
}) {
  const { isMr } = useUserLanguage()
  const isLight = theme === 'light'
  const effectiveName = userName || currentUser?.displayName || localProfile?.name || ''
  const effectivePhone = userPhone || currentUser?.phoneNumber || localProfile?.mobile || localProfile?.phone || currentUser?.email || ''
  const hasLocalSessionToken =
    typeof window !== 'undefined' && Boolean(localStorage.getItem('uday_auth_token'))
  const isAuthUser = Boolean(
    (currentUser && !currentUser.isAnonymous) ||
      (hasLocalSessionToken && (effectiveName || effectivePhone))
  )

  const handleLogoutClick = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      setLocalProfile(null)
      await onLogout()
    } finally {
      setLoggingOut(false)
      onClose()
    }
  }

  return (
    <div
      className={`fixed inset-0 z-[140] flex justify-end animate-in fade-in duration-200 ${
        isLight ? 'bg-black/45 backdrop-blur-xs' : 'bg-black/80 backdrop-blur-sm'
      }`}
      onClick={onClose}
    >
      <aside
        data-lenis-prevent
        className={`w-full max-w-sm sm:max-w-md h-full flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-250 p-6 sm:p-7 relative z-[101] ${
          isLight
            ? 'bg-white border-l border-amber-200/90 text-gray-900 shadow-2xl shadow-gray-400/25'
            : 'bg-[#0B0F19] border-l border-[#F8B018]/25 text-white shadow-2xl shadow-black'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          {/* Clean Navigation Bar Top without duplicate logo */}
          <div className={`flex items-center justify-between gap-2 pb-4 ${isLight ? 'border-b border-gray-200' : 'border-b border-white/10'}`}>
            <span className={`text-xs uppercase font-extrabold tracking-widest ${isLight ? 'text-amber-800' : 'text-[#F8B018]'} font-mono`}>
              {isMr ? 'मेनू' : 'Menu'}
            </span>
            <div className="flex items-center gap-2">
              <LanguageToggle variant={isLight ? 'light' : 'dark'} />
              <button
                type="button"
                onClick={onClose}
                className={`p-1.5 -mr-1 rounded-lg transition-colors cursor-pointer ${
                  isLight ? 'text-gray-500 hover:text-gray-900 hover:bg-gray-100' : 'text-white/70 hover:text-white hover:bg-white/10'
                }`}
                aria-label={isMr ? 'मेनू बंद करा' : 'Close menu'}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* 1. Header Area: Log in to manage your bookings OR Profile */}
          {!isAuthUser ? (
            <div className="pt-4 pb-5 space-y-3">
              <h2 className={`text-xl sm:text-2xl font-black tracking-tight leading-snug ${isLight ? 'text-gray-900' : 'text-white'}`}>
                {isMr ? 'तुमची तिकिटे पाहण्यासाठी लॉगिन करा' : 'Log in to manage your bookings'}
              </h2>
              <Link
                href="/account"
                onClick={onClose}
                className="w-full py-3.5 rounded-none bg-[#F8B018] hover:bg-[#ffbe2e] text-black font-extrabold text-sm sm:text-base shadow-lg shadow-[#F8B018]/25 hover:shadow-[#F8B018]/40 transition-all text-center block cursor-pointer active:scale-[0.99]"
              >
                {isMr ? 'लॉगिन करा' : 'Log in'}
              </Link>
              <p className={`text-xs sm:text-sm ${isLight ? 'text-gray-600' : 'text-white/70'}`}>
                {isMr ? 'खाते नाही का?' : "Don't have an account?"}{' '}
                <Link
                  href="/account"
                  onClick={onClose}
                  className={`font-extrabold underline transition-colors ${
                    isLight ? 'text-[#D97706] hover:text-[#B45309]' : 'text-[#F8B018] hover:text-[#ffca58]'
                  }`}
                >
                  {isMr ? 'नवीन खाते तयार करा' : 'Sign up'}
                </Link>
              </p>
            </div>
          ) : (
            <div className="pt-4 pb-5">
              <Link
                href="/account"
                onClick={onClose}
                aria-label={isMr ? 'प्रोफाइल उघडा' : 'Open profile'}
                className={`p-4 rounded-2xl flex items-center gap-3.5 transition-all group cursor-pointer ${
                  isLight
                    ? 'bg-amber-50/80 hover:bg-amber-100/80 border border-amber-200/90 hover:border-amber-400 shadow-sm'
                    : 'bg-[#111827] hover:bg-[#1a2234] border border-[#F8B018]/35 hover:border-[#F8B018] shadow-lg shadow-black/40'
                }`}
              >
                <span className="w-11 h-11 rounded-full bg-[#F8B018] text-black font-black text-base flex items-center justify-center shadow-md shadow-[#F8B018]/30 shrink-0 leading-none select-none">
                  {(effectiveName || 'P')[0]?.toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className={`font-extrabold text-sm truncate ${isLight ? 'text-gray-900' : 'text-white'}`}>
                    {effectiveName || (isMr ? 'प्रवासी' : 'Passenger')}
                  </div>
                  <div className={`text-xs font-mono font-bold tracking-wide truncate ${isLight ? 'text-[#B45309]' : 'text-[#F8B018]'}`}>
                    {effectivePhone}
                  </div>
                </div>
                <ChevronRight
                  size={18}
                  className={`shrink-0 transition-transform group-hover:translate-x-1 ${
                    isLight ? 'text-amber-700' : 'text-[#F8B018]'
                  }`}
                />
              </Link>
            </div>
          )}

          {/* 2. Section: My details */}
          <div className="space-y-1.5 pt-1">
            <h3 className={`text-xs sm:text-sm font-extrabold tracking-wider uppercase mb-2.5 ${isLight ? 'text-[#B45309]' : 'text-[#F8B018]'}`}>
              {isMr ? 'माझी माहिती' : 'My details'}
            </h3>

            {/* Bookings -> My Bookings Page */}
            <NavLinkItem
              href="/bookings"
              icon={List}
              label="Bookings"
              mrLabel="माझी तिकिटे"
              isActive
              isLight={isLight}
              onClick={onClose}
            />

            {/* Bus Hire -> Charter & Group Bus Hire */}
            <NavLinkItem
              href="/hire"
              icon={Bus}
              label={isMr ? 'पूर्ण बस भाड्याने घ्या' : 'Bus Hire'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Personal information -> Editable Personal Information Section */}
            <NavLinkItem
              href="/account?tab=settings"
              icon={UserRound}
              label={isMr ? 'वैयक्तिक माहिती' : 'Personal information'}
              isLight={isLight}
              onClick={onClose}
            />
          </div>

          {/* Divider */}
          <hr className={`my-3.5 ${isLight ? 'border-gray-200' : 'border-white/10'}`} />

          {/* 3. Section: Payments */}
          <div className="space-y-1.5">
            <h3 className={`text-xs sm:text-sm font-extrabold tracking-wider uppercase mb-2.5 ${isLight ? 'text-[#B45309]' : 'text-[#F8B018]'}`}>
              {isMr ? 'पेमेंट आणि वॉलेट' : 'Payments'}
            </h3>

            {/* Uday Wallet -> Dedicated Wallet Page */}
            <NavLinkItem
              href="/wallet"
              icon={Wallet}
              label={isMr ? 'उदय वॉलेट (शिल्लक)' : 'Uday Wallet'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Redeem gift card -> Renders No Gift Card Found */}
            <NavLinkItem
              href="/gift-cards"
              icon={Gift}
              label={isMr ? 'गिफ्ट कार्ड वापरा' : 'Redeem gift card'}
              isLight={isLight}
              onClick={onClose}
            />
          </div>

          {/* Divider */}
          <hr className={`my-3.5 ${isLight ? 'border-gray-200' : 'border-white/10'}`} />

          {/* 4. Section: More */}
          <div className="space-y-1.5">
            <h3 className={`text-xs sm:text-sm font-extrabold tracking-wider uppercase mb-2.5 ${isLight ? 'text-[#B45309]' : 'text-[#F8B018]'}`}>
              {isMr ? 'इतर माहिती' : 'More'}
            </h3>

            {/* Offers & Discounts */}
            <NavLinkItem
              href="/offers"
              icon={Tag}
              label={isMr ? 'सूट आणि ऑफर्स' : 'Offers & Discounts'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Know about Uday Travels */}
            <NavLinkItem
              href="/about"
              icon={Info}
              label={isMr ? 'उदय ट्रॅव्हल्स बद्दल माहिती' : 'Know about Uday Travels'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Help & FAQs */}
            <NavLinkItem
              href="/help"
              icon={HelpCircle}
              label={isMr ? 'मदत आणि प्रश्नोत्तरे' : 'Help & FAQs'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Cancel Ticket & Refund Status */}
            <NavLinkItem
              href="/bookings"
              icon={RotateCcw}
              label={isMr ? 'तिकीट रद्द आणि परतावा' : 'Cancel Ticket & Refund Status'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Policies & Rules */}
            <NavLinkItem
              href="/policies"
              icon={FileText}
              label={isMr ? 'नियम आणि अटी' : 'Policies & Rules'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Contact Us */}
            <NavLinkItem
              href="/contact"
              icon={PhoneCall}
              label={isMr ? 'संपर्क करा' : 'Contact Us'}
              isLight={isLight}
              onClick={onClose}
            />

            {/* Replay Guided Booking Tour */}
            <NavReplayTourItem isLight={isLight} isMr={isMr} onClose={onClose} />
          </div>
        </div>

        {/* Bottom Footer Area */}
        <div className={`pt-5 mt-5 border-t ${isLight ? 'border-gray-200' : 'border-white/10'}`}>
          {isAuthUser ? (
            <button
              type="button"
              onClick={handleLogoutClick}
              disabled={loggingOut}
              data-testid="nav-logout-button"
              style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
              className="w-full h-11 flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 active:scale-[0.98] border border-red-700/80 shadow-md shadow-red-600/25 transition-all cursor-pointer disabled:opacity-60"
            >
              <LogOut size={16} />
              <span>{loggingOut ? (isMr ? 'बाहेर पडत आहे...' : 'Logging out...') : (isMr ? 'लॉगआउट करा' : 'Logout')}</span>
            </button>
          ) : (
          <div className={`text-center text-xs flex items-center justify-center gap-2 ${isLight ? 'text-gray-500' : 'text-white/50'}`}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#F8B018]" />
            <Link href="/" onClick={onClose} className={`font-bold hover:underline ${isLight ? 'text-gray-800' : 'text-white/80'}`}>
              {isMr ? 'उदय ट्रॅव्हल्स' : 'UDAY TRAVELS'}
            </Link>
            <span>&bull;</span>
            <span>{isMr ? 'पुणे ↔ अहिल्यानगर' : 'Pune ↔ Ahilyanagar'}</span>
          </div>
          )}
        </div>
      </aside>
    </div>
  )
}
