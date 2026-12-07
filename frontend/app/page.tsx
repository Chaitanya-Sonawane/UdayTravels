'use client'

import { useEffect, useState, useTransition, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Menu,
  X,
  UserRound,
  FileText,
  PhoneCall,
  Info,
  LogOut,
  List,
  ChevronRight,
  Gift,
  Tag,
  HelpCircle,
  Wallet,
  RotateCcw,
  Bus,
} from 'lucide-react'
import { subscribeToAuth, signOutUser, fetchCurrentProfile, hasDeviceAccount, isUserLoggedIn } from '@/lib/auth/client-auth'
import { User } from 'firebase/auth'
import { todayIST, getNextDate } from '@/lib/time/ist'
import BlackThemeFooter from '@/components/footer/BlackThemeFooter'
import AlternatingInfoSection from '@/components/home/AlternatingInfoSection'
import DarkThemeStatsSection from '@/components/home/DarkThemeStatsSection'
import HomeBookingCard from '@/components/home/HomeBookingCard'
import PremiumTravelExperienceSection from '@/components/home/PremiumTravelExperienceSection'

const heroImage =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/uday-travels-homepage-background%20%281%29-zMwZmyD7R7O8ItfYIMzzIrrJEy2TQT.png'

export default function Page() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [menuOpen, setMenuOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [userName, setUserName] = useState<string>('')
  const [deviceHasAccount, setDeviceHasAccount] = useState<boolean>(false)
  const [scrolled, setScrolled] = useState<boolean>(false)

  // Default dates
  const todayStr = useMemo(() => todayIST(), [])
  const tomorrowStr = useMemo(() => getNextDate(todayStr, 1), [todayStr])

  // Search state for in-place available buses on the homepage
  const [searchParams, setSearchParams] = useState<{
    route: 'AHM_PUN' | 'PUN_AHM'
    fromCity: 'AHILYANAGAR' | 'PUNE'
    toCity: 'AHILYANAGAR' | 'PUNE'
    date: string
    passengerCount: number
  }>({
    route: 'AHM_PUN',
    fromCity: 'AHILYANAGAR',
    toCity: 'PUNE',
    date: tomorrowStr,
    passengerCount: 1,
  })
  const [searchTrigger, setSearchTrigger] = useState(0)

  useEffect(() => {
    setIsMounted(true)
    setDeviceHasAccount(hasDeviceAccount())

    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()

    // Read URL search params if navigated with query params
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search)
      const r = urlParams.get('route')
      const d = urlParams.get('date')
      const p = urlParams.get('pax')
      if (r === 'AHM_PUN' || r === 'PUN_AHM') {
        const fromCity = r === 'AHM_PUN' ? 'AHILYANAGAR' : 'PUNE'
        const toCity = r === 'AHM_PUN' ? 'PUNE' : 'AHILYANAGAR'
        setSearchParams((prev) => ({
          ...prev,
          route: r,
          fromCity,
          toCity,
          date: d || prev.date,
          passengerCount: p ? Number(p) || prev.passengerCount : prev.passengerCount,
        }))
        setSearchTrigger((prev) => prev + 1)
      }
    }

    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToAuth(async (user) => {
      // Ignore anonymous sessions for "logged in" display
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        try {
          const { profile } = await fetchCurrentProfile()
          if (profile?.name) setUserName(profile.name)
        } catch {}
      } else {
        setCurrentUser(null)
        setUserName('')
      }
    })
    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>('.scroll-reveal')
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.16, rootMargin: '0px 0px -8% 0px' })
    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!menuOpen || typeof document === 'undefined') return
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
  }, [menuOpen])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setMenuOpen(false)
  }

  const handleHeroSearch = (params: {
    route: 'AHM_PUN' | 'PUN_AHM'
    fromCity: 'AHILYANAGAR' | 'PUNE'
    toCity: 'AHILYANAGAR' | 'PUNE'
    date: string
    passengerCount: number
  }) => {
    setSearchParams(params)
  }

  return (
    <main className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0B0F19] text-white">
      {/* ------------------------------------------------------------- */}
      {/* FULL-SCREEN HERO SECTION WITH BLACK FADE & FULL BG IMAGE      */}
      {/* ------------------------------------------------------------- */}
      <section
        id="top"
        className="hero-section relative isolate min-h-screen w-full overflow-hidden bg-[#0B0F19] flex flex-col justify-between"
      >
        {/* Full Screen Background Image: Purple coach travelling along highway */}
        <img
          src={heroImage}
          alt="Purple coach travelling along a mountain highway"
          className="hero-image absolute inset-0 h-full w-full object-cover object-[center_36%] sm:object-center select-none"
        />

        {/* Full-screen vertical black fade overlay (top vignette, clear mid bus, deep bottom fade) */}
        <div
          aria-hidden="true"
          className="hero-black-fade absolute inset-0 z-10 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(0, 0, 0, 0.44) 0%, rgba(0, 0, 0, 0.16) 20%, rgba(0, 0, 0, 0.24) 44%, rgba(0, 0, 0, 0.56) 68%, rgba(0, 0, 0, 0.84) 86%, rgba(0, 0, 0, 0.96) 100%)',
          }}
        />

        {/* TOP NAVIGATION / NAVBAR (FIXED FOR WHOLE MAIN PAGE) */}
        <header
          className={`home-header fixed inset-x-0 top-0 z-[60] flex items-center justify-between px-4 py-3.5 sm:px-6 md:px-10 xl:px-16 transition-all duration-300 ${
            scrolled
              ? 'bg-[#0B0F19]/90 backdrop-blur-md border-b border-white/10 shadow-lg shadow-black/25 py-3 sm:py-3.5'
              : 'bg-gradient-to-b from-black/70 via-black/25 to-transparent sm:py-5'
          }`}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 text-white no-underline group"
            aria-label="Uday Travels Home"
          >
            <span
              className="brand-logo-mark w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-black font-black flex items-center justify-center font-sans tracking-tight text-xs sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
              style={{ backgroundColor: '#F8B018', color: '#000000', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="font-chakra text-lg sm:text-xl font-black uppercase tracking-tight text-white leading-none">
              UDAY <span className="text-[#F8B018]">TRAVELS</span>
            </span>
          </Link>

          {/* Center Desktop Navbar Links */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-extrabold uppercase tracking-wider">
            <Link href="/availability" className="text-white/90 hover:text-[#F8B018] transition-colors">
              Daily Buses
            </Link>
            <Link href="/hire" className="inline-flex items-center gap-1.5 text-[#F8B018] hover:text-white transition-colors">
              <Bus size={14} />
              <span>Bus Hire</span>
            </Link>
            <Link href="/bookings" className="text-white/90 hover:text-[#F8B018] transition-colors">
              My Bookings
            </Link>
            <Link href="/track" className="text-white/90 hover:text-[#F8B018] transition-colors">
              Track Bus
            </Link>
          </nav>

          {/* Top Header Actions: Bus Hire shortcut + Hamburger */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/hire"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[#F8B018] hover:bg-[#ffbe2e] text-black font-extrabold text-[11px] sm:text-xs uppercase tracking-wide shadow-md transition-all"
            >
              <Bus size={15} />
              <span>Bus Hire</span>
            </Link>

            {/* Navigation Menu Trigger (Clean Hamburger Symbol) */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center justify-center p-2 text-white hover:text-[#F8B018] bg-transparent border-0 cursor-pointer transition-colors shadow-none"
              aria-label="Open navigation menu"
            >
              <Menu size={28} className="text-white hover:text-[#F8B018] stroke-[2.5] transition-colors" />
            </button>
          </div>
        </header>

        {/* Navigation Drawer matching User's Mockup in Yellow & Black Theme */}
        {menuOpen && (
          <div
            className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex justify-end animate-in fade-in duration-200"
            onClick={() => setMenuOpen(false)}
          >
            <aside
              className="w-full max-w-sm sm:max-w-md bg-[#0B0F19] border-l border-[#F8B018]/25 text-white h-full shadow-2xl shadow-black flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-250 p-6 sm:p-7 relative z-[101]"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                {/* Clean Navigation Bar Top without duplicate logo */}
                <div className="flex items-center justify-between pb-4 border-b border-white/10">
                  <span className="text-xs uppercase font-extrabold tracking-widest text-[#F8B018] font-mono">
                    Menu
                  </span>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    className="p-1.5 -mr-1 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                    aria-label="Close menu"
                  >
                    <X size={20} />
                  </button>
                </div>

                {/* 1. Header Area: Log in to manage your bookings OR Profile */}
                {!currentUser ? (
                  <div className="pt-4 pb-5 space-y-3">
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight leading-snug">
                      Log in to manage your bookings
                    </h2>
                    <Link
                      href="/account"
                      onClick={() => setMenuOpen(false)}
                      className="w-full py-3.5 rounded-none bg-[#F8B018] hover:bg-[#ffbe2e] text-black font-extrabold text-sm sm:text-base shadow-lg shadow-[#F8B018]/25 hover:shadow-[#F8B018]/40 transition-all text-center block cursor-pointer active:scale-[0.99]"
                    >
                      Log in
                    </Link>
                    <p className="text-xs sm:text-sm text-white/70">
                      Don&apos;t have an account?{' '}
                      <Link
                        href="/account"
                        onClick={() => setMenuOpen(false)}
                        className="text-[#F8B018] font-bold hover:underline"
                      >
                        Sign up
                      </Link>
                    </p>
                  </div>
                ) : (
                  <div className="pt-4 pb-5">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-[#F8B018] text-black flex items-center justify-center font-bold text-base shadow-md">
                        {userName ? userName.charAt(0).toUpperCase() : (currentUser.displayName ? currentUser.displayName.charAt(0).toUpperCase() : 'U')}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs uppercase tracking-wider text-[#F8B018] font-bold">
                          Welcome
                        </div>
                        <div className="text-base font-extrabold text-white truncate">
                          {userName || currentUser.displayName || currentUser.phoneNumber || 'Valued Passenger'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Primary Navigation Links */}
                <div className="space-y-1 pt-2">
                  <Link
                    href="/bookings"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <List size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Bookings
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  <Link
                    href="/hire"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Bus size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Bus Hire
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  <Link
                    href="/account?tab=settings"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <UserRound size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Personal information
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  <Link
                    href="/wallet"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Wallet size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Uday Wallet
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>

                {/* 3. Section Divider */}
                <div className="my-5 border-t border-white/10" />

                {/* 4. Secondary Features */}
                <div className="space-y-1">
                  <Link
                    href="/gift-cards"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Gift size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Redeem Gift Card
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  <Link
                    href="/offers"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Tag size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Offers
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  <Link
                    href="/help"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <HelpCircle size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Help & FAQs
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  <Link
                    href="/bookings"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <RotateCcw size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Cancel Ticket & Refund Status
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>
              </div>

              {/* Bottom Footer Area */}
              <div className="pt-5 mt-5 border-t border-white/10">
                {currentUser ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    data-testid="home-logout-button"
                    style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
                    className="w-full h-11 flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 active:scale-[0.98] border border-red-700/80 shadow-md shadow-red-600/25 transition-all cursor-pointer"
                  >
                    <LogOut size={16} /> Logout
                  </button>
                ) : (
                  <div className="text-center text-xs text-white/50 flex items-center justify-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F8B018]" />
                    <span className="font-bold text-white/80">Uday Travels</span>
                    <span>&bull;</span>
                    <span className="text-white/50">Pune &harr; Ahilyanagar</span>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* HERO CONTENT: LEFT TYPOGRAPHY + BOTTOM SEARCH COLUMN (FULL IMAGE PAGE) */}
        <div className="relative z-30 pt-20 sm:pt-28 md:pt-32 pb-4 sm:pb-12 md:pb-16 px-4 sm:px-6 md:px-10 lg:px-14 xl:px-20 flex-1 flex flex-col justify-between max-w-[1440px] mx-auto w-full gap-4 sm:gap-10 md:gap-12">
          {/* LEFT SIDE: MAKE THE ROAD YOURS */}
          <div className="w-full max-w-xl lg:max-w-2xl pt-1 sm:pt-8 md:pt-10">
            {/* Route Accent Subtitle */}
            <div className="flex items-center gap-2 sm:gap-3 text-[#F8B018] text-[10px] sm:text-sm font-black tracking-[0.18em] uppercase mb-1.5 sm:mb-3 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              <span className="w-5 sm:w-10 h-[2px] bg-[#F8B018]" />
              <span className="hidden">Pune → Ahilyanagar</span>
              <span>PUNE ⇄ AHILYANAGAR</span>
              <span className="w-5 sm:w-10 h-[2px] bg-[#F8B018]" />
            </div>

            {/* Main Headline: MAKE THE ROAD YOURS. */}
            <h1 className="hero-title font-chakra font-black text-[28px] sm:text-6xl md:text-7xl lg:text-[5.5rem] xl:text-[6.5rem] uppercase leading-[0.92] sm:leading-[0.88] tracking-[-0.03em] drop-shadow-[0_4px_24px_rgba(0,0,0,0.95)]">
              <span className="hero-title-inner text-white block">
                MAKE THE<br />
                <span className="text-[#F8B018]">ROAD</span>
                <br className="hidden sm:inline" />{' '}
                <span className="text-[#F8B018]">YOURS.</span>
              </span>
            </h1>

            <p className="mt-1.5 sm:mt-4 max-w-md text-xs sm:text-base text-white/85 font-medium drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              Thoughtfully timed, quietly comfortable, always moving.
            </p>
          </div>

          {/* BOTTOM SEARCH COLUMN ("FIND A BUS") DIRECTLY ON THE FULL IMAGE PAGE - RESPONSIVE & LIFTED 12% UPWARD */}
          <div className="w-full pt-1 sm:pt-4 pb-1 sm:pb-4 -translate-y-[12%] sm:-translate-y-[12%] md:-translate-y-[12vh] lg:-translate-y-[12vh] xl:-translate-y-[12vh]">
            <HomeBookingCard />
          </div>
        </div>
      </section>

      {/* PREMIUM TRAVEL EXPERIENCE SECTION (3 CARDS DIRECTLY BELOW THE HERO BACKGROUND IMAGE) */}
      <PremiumTravelExperienceSection />

      {/* DARK THEME STATS SECTION - Live Network Metrics with Count-up Animation */}
      <DarkThemeStatsSection />

      {/* EDITORIAL INFORMATION SECTION - Pure White Theme with Clean Alternating Layout */}
      <section className="w-full bg-white border-t border-gray-100">
        <AlternatingInfoSection />
      </section>

      {/* FOOTER - Authentic Black Theme Footer with 4 Columns & Dot Matrix */}
      <BlackThemeFooter />
    </main>
  )
}
