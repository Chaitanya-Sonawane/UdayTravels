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
} from 'lucide-react'
import { subscribeToAuth, signOutUser, fetchCurrentProfile, hasDeviceAccount, isUserLoggedIn } from '@/lib/auth/client-auth'
import { User } from 'firebase/auth'
import { todayIST, getNextDate } from '@/lib/time/ist'
import BlackThemeFooter from '@/components/footer/BlackThemeFooter'
import AlternatingInfoSection from '@/components/home/AlternatingInfoSection'
import DarkThemeStatsSection from '@/components/home/DarkThemeStatsSection'
import UdayHeroSearchBar from '@/components/home/UdayHeroSearchBar'
import HomeAvailableBuses from '@/components/home/HomeAvailableBuses'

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

  // Default dates
  const todayStr = useMemo(() => todayIST(), [])
  const tomorrowStr = useMemo(() => getNextDate(todayStr, 1), [todayStr])

  // Search state for in-place available buses dropdown on the homepage
  const [searchParams, setSearchParams] = useState<{
    route: 'AHM_PUN' | 'PUN_AHM'
    fromCity: 'AHILYANAGAR' | 'PUNE'
    toCity: 'AHILYANAGAR' | 'PUNE'
    date: string
    passengerCount: number
    isSearched: boolean
  }>({
    route: 'AHM_PUN',
    fromCity: 'AHILYANAGAR',
    toCity: 'PUNE',
    date: tomorrowStr,
    passengerCount: 1,
    isSearched: false,
  })

  useEffect(() => {
    setIsMounted(true)
    setDeviceHasAccount(hasDeviceAccount())
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToAuth(async (user) => {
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
    setSearchParams({
      ...params,
      isSearched: true,
    })

    // Smooth scroll down to the available buses section
    setTimeout(() => {
      const el = document.getElementById('available-buses-section')
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 120)
  }

  return (
    <main className="min-h-screen w-full max-w-full overflow-x-hidden bg-white text-slate-900">
      {/* ------------------------------------------------------------- */}
      {/* FULL-SCREEN HERO SECTION ENCOMPASSING SEARCH & BUS CARDS       */}
      {/* ------------------------------------------------------------- */}
      <section
        id="top"
        className="hero-section relative isolate min-h-screen w-full overflow-hidden bg-[#0B0F19] flex flex-col justify-between"
      >
        {/* Background Image: Scenic Highway with lush mountain trees & purple luxury coach taking over full screen */}
        <img
          src={heroImage}
          alt="Purple luxury coach travelling along highway between Pune and Ahilyanagar"
          className="hero-image absolute inset-0 h-full w-full object-cover object-[75%_center] sm:object-[70%_center] md:object-center select-none"
        />

        {/* Full Image Black Fade: +5% increase (approx 11% to 12% total across full image) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0, 0, 0, 0.12) 0%, rgba(0, 0, 0, 0.10) 50%, rgba(0, 0, 0, 0.12) 100%)',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to right, rgba(0, 0, 0, 0.11) 0%, rgba(0, 0, 0, 0.07) 60%, rgba(0, 0, 0, 0.05) 100%)',
          }}
        />

        {/* TOP NAVIGATION / NAVBAR */}
        <header className="home-header absolute inset-x-0 top-0 z-40 flex items-center justify-between px-4 sm:px-8 md:px-12 xl:px-16 py-3.5 sm:py-4.5">
          {/* Left: Yellow UT Badge + UDAY TRAVELS */}
          <Link
            href="/"
            className="flex items-center gap-2.5 sm:gap-3 text-white no-underline group shrink-0"
            aria-label="Uday Travels Home"
          >
            <span
              className="brand-logo-mark w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#F8B018] text-black font-black flex items-center justify-center font-sans tracking-tight text-sm sm:text-base shadow-md group-hover:scale-105 transition-transform shrink-0"
              style={{ backgroundColor: '#F8B018', color: '#000000', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="font-chakra text-lg sm:text-2xl font-black uppercase tracking-tight text-[#F8B018] leading-none drop-shadow-sm">
              UDAY TRAVELS
            </span>
          </Link>

          {/* Center Links (HOME, ABOUT US, TRAVEL POLICY, CONTACT) */}
          <nav className="hidden md:flex items-center gap-7 lg:gap-10 text-xs sm:text-sm font-black tracking-wider uppercase">
            <Link
              href="/"
              className="relative text-white py-1 transition-colors hover:text-[#F8B018]"
            >
              HOME
              <span className="absolute -bottom-1 left-0 w-full h-[2.5px] bg-[#F8B018] rounded-full" />
            </Link>
            <Link
              href="/about"
              className="text-white/90 hover:text-[#F8B018] py-1 transition-colors"
            >
              ABOUT US
            </Link>
            <Link
              href="/policies"
              className="text-white/90 hover:text-[#F8B018] py-1 transition-colors"
            >
              TRAVEL POLICY
            </Link>
            <Link
              href="/contact"
              className="text-white/90 hover:text-[#F8B018] py-1 transition-colors"
            >
              CONTACT
            </Link>
          </nav>

          {/* Right: Divider + LOGIN / SIGN UP pill button + Hamburger */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <span className="hidden md:block h-5 w-[1.5px] bg-white/30" />

            <Link
              href="/account"
              className="hidden sm:inline-flex items-center gap-2 px-4 sm:px-5 py-1.5 sm:py-2 rounded-full border border-white/60 hover:border-white text-xs sm:text-sm font-bold text-white tracking-wider uppercase transition-all hover:bg-white/10 cursor-pointer"
            >
              <UserRound size={15} className="text-white" strokeWidth={2.4} />
              <span>
                {currentUser && !currentUser.isAnonymous
                  ? userName || currentUser.displayName || 'ACCOUNT'
                  : 'LOGIN / SIGN UP'}
              </span>
            </Link>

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

        {/* Navigation Drawer in Obsidian Black & Gold Theme */}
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
                {/* Clean Navigation Bar Top */}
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

                {/* 1. Header Area: Log in / User Profile */}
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
                        className="font-extrabold underline text-[#F8B018] hover:text-[#ffca58] transition-colors"
                      >
                        Sign up
                      </Link>
                    </p>
                  </div>
                ) : (
                  <div className="pt-4 pb-5">
                    <div className="p-4 bg-[#111827] border border-[#F8B018]/35 rounded-2xl flex items-center gap-3.5 shadow-lg shadow-black/40">
                      <div className="w-11 h-11 rounded-full bg-[#F8B018] text-black font-black text-base flex items-center justify-center shadow-md shadow-[#F8B018]/30 shrink-0">
                        {(userName || currentUser.displayName || 'P')[0]?.toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-extrabold text-sm text-white truncate">
                          {userName || currentUser.displayName || 'Passenger'}
                        </div>
                        <div className="text-xs text-[#F8B018] font-mono font-bold tracking-wide truncate">
                          {currentUser.phoneNumber || currentUser.email || ''}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Section: My details */}
                <div className="space-y-1.5 pt-1">
                  <h3 className="text-xs sm:text-sm font-extrabold tracking-wider uppercase text-[#F8B018] mb-2.5">
                    My details
                  </h3>

                  {/* Bookings -> Go to Availability Page */}
                  <Link
                    href="/availability"
                    onClick={() => setMenuOpen(false)}
                    className="bg-[#F8B018]/15 border border-[#F8B018]/45 hover:bg-[#F8B018]/25 text-white font-bold px-4 py-3 rounded-2xl flex items-center justify-between transition-all group cursor-pointer shadow-sm shadow-[#F8B018]/10"
                  >
                    <div className="flex items-center gap-3.5">
                      <List size={18} className="text-[#F8B018] stroke-[2.4]" />
                      <span className="text-sm font-bold text-white group-hover:text-[#F8B018] transition-colors">
                        Bookings
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  {/* Personal information -> Profile Page */}
                  <Link
                    href="/account"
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
                </div>

                {/* Divider */}
                <hr className="my-3.5 border-white/10" />

                {/* 3. Section: Payments */}
                <div className="space-y-1.5">
                  <h3 className="text-xs sm:text-sm font-extrabold tracking-wider uppercase text-[#F8B018] mb-2.5">
                    Payments
                  </h3>

                  {/* Uday Wallet -> Profile Page */}
                  <Link
                    href="/account"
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

                  {/* Redeem gift card */}
                  <Link
                    href="/gift-cards"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Gift size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Redeem gift card
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>
                </div>

                {/* Divider */}
                <hr className="my-3.5 border-white/10" />

                {/* 4. Section: More */}
                <div className="space-y-1.5">
                  <h3 className="text-xs sm:text-sm font-extrabold tracking-wider uppercase text-[#F8B018] mb-2.5">
                    More
                  </h3>

                  {/* Offers & Discounts */}
                  <Link
                    href="/offers"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Tag size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Offers & Discounts
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  {/* Know about Uday Travels -> About Us Page */}
                  <Link
                    href="/about"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <Info size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Know about Uday Travels
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  {/* Help & FAQs */}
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

                  {/* Cancel Ticket & Refund Status */}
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

                  {/* Travel Policies */}
                  <Link
                    href="/policies"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <FileText size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Policies & Rules
                      </span>
                    </div>
                    <ChevronRight size={18} className="text-white/40 group-hover:text-[#F8B018] group-hover:translate-x-1 transition-transform" />
                  </Link>

                  {/* Contact Us */}
                  <Link
                    href="/contact"
                    onClick={() => setMenuOpen(false)}
                    className="px-4 py-3 rounded-2xl flex items-center justify-between bg-white/[0.03] hover:bg-white/[0.08] hover:border-[#F8B018]/30 border border-white/5 text-white/90 font-medium transition-all group cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5">
                      <PhoneCall size={18} className="text-[#F8B018]" />
                      <span className="text-sm font-medium text-white/90 group-hover:text-white transition-colors">
                        Contact Us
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
                    onClick={handleLogout}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-[#F8B018] bg-[#F8B018]/10 hover:bg-[#F8B018]/20 border border-[#F8B018]/30 transition-all cursor-pointer"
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

        {/* HERO CONTENT: HEADING + SEARCH BAR + AVAILABLE BUS CARDS */}
        <div className="relative z-30 pt-24 sm:pt-28 md:pt-32 pb-12 sm:pb-16 flex-1 flex flex-col justify-center space-y-6 sm:space-y-8">
          {/* HEADING (LEFT SIDE) */}
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-8 md:px-12 xl:px-16">
            <div className="w-full max-w-lg lg:max-w-xl">
              {/* Subtitle badge: — PUNE ⇄ AHILYANAGAR — */}
              <div className="flex items-center gap-2.5 sm:gap-3 text-[#F8B018] text-xs sm:text-sm font-black tracking-[0.2em] uppercase mb-2 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                <span className="w-6 sm:w-8 h-[2px] bg-[#F8B018]" />
                <span className="hidden">Pune → Ahilyanagar</span>
                <span>PUNE ⇄ AHILYANAGAR</span>
                <span className="w-6 sm:w-8 h-[2px] bg-[#F8B018]" />
              </div>

              {/* Reduced length & height headline: MAKE THE ROAD YOURS. */}
              <h1 className="hero-title font-archivo font-black text-2xl sm:text-3xl md:text-4xl lg:text-[2.65rem] xl:text-[3rem] uppercase leading-[0.98] tracking-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
                <span className="text-white block drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">MAKE THE</span>
                <span className="text-[#F8B018] block mt-0.5 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">ROAD YOURS.</span>
              </h1>
            </div>
          </div>

          {/* SEARCH BAR (Directly inside hero section on top of background image) */}
          <div className="w-full">
            <UdayHeroSearchBar
              onSearch={handleHeroSearch}
              initialFrom={searchParams.fromCity}
              initialTo={searchParams.toCity}
              initialDate={searchParams.date}
              initialPax={searchParams.passengerCount}
            />
          </div>

          {/* AVAILABLE BUSES (Only the rectangular cards generated, on top of background image) */}
          <HomeAvailableBuses
            route={searchParams.route}
            date={searchParams.date}
            passengerCount={searchParams.passengerCount}
            fromCity={searchParams.fromCity}
            toCity={searchParams.toCity}
            isSearched={searchParams.isSearched}
            onClose={() => setSearchParams((prev) => ({ ...prev, isSearched: false }))}
          />
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* DARK THEME STATS SECTION - Live Network Metrics              */}
      {/* ------------------------------------------------------------- */}
      <DarkThemeStatsSection />

      {/* ------------------------------------------------------------- */}
      {/* EDITORIAL INFORMATION SECTION - Clean Alternating Layout     */}
      {/* ------------------------------------------------------------- */}
      <section className="w-full bg-white border-t border-gray-100">
        <AlternatingInfoSection />
      </section>

      {/* ------------------------------------------------------------- */}
      {/* AUTHENTIC BLACK THEME FOOTER WITH 4 COLUMNS & DOT MATRIX    */}
      {/* ------------------------------------------------------------- */}
      <BlackThemeFooter />
    </main>
  )
}
