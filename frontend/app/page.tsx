'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpRight,
  CircleHelp,
  Menu,
  X,
  UserRound,
  FileText,
  PhoneCall,
  Info,
  LogOut,
  CheckCircle2,
  MapPin,
  Bus,
  Shield,
  Users,
  Mail,
  Phone,
  Clock,
  ChevronDown,
  List,
  ChevronRight,
  Gift,
  Tag,
  HelpCircle,
  Wallet,
  RotateCcw,
  Loader2,
} from 'lucide-react'
import { subscribeToAuth, signOutUser, fetchCurrentProfile, hasDeviceAccount, isUserLoggedIn } from '@/lib/auth/client-auth'
import { User } from 'firebase/auth'
import BlackThemeFooter from '@/components/footer/BlackThemeFooter'
import NavDrawer from '@/components/navigation/NavDrawer'
import AlternatingInfoSection from '@/components/home/AlternatingInfoSection'
import DarkThemeStatsSection from '@/components/home/DarkThemeStatsSection'
import HomeHeroSearchBar from '@/components/home/HomeHeroSearchBar'
import RedBusOffersSection from '@/components/home/RedBusOffersSection'

const heroImage = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/uday-travels-homepage-background%20%281%29-zMwZmyD7R7O8ItfYIMzzIrrJEy2TQT.png'

export default function Page() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [menuOpen, setMenuOpen] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [userName, setUserName] = useState<string>('')
  const [deviceHasAccount, setDeviceHasAccount] = useState<boolean>(false)

  useEffect(() => {
    setIsMounted(true)
    setDeviceHasAccount(hasDeviceAccount())
  }, [])

  const handleFindJourney = (e: React.MouseEvent) => {
    e.preventDefault()
    startTransition(() => {
      if ((currentUser && !currentUser.isAnonymous) || isUserLoggedIn(currentUser)) {
        router.push('/availability')
      } else {
        router.push('/account?mode=register&redirect=/availability')
      }
    })
  }

  const findJourneyHref =
    isMounted && ((currentUser && !currentUser.isAnonymous) || isUserLoggedIn(currentUser))
      ? '/availability'
      : '/account?mode=register&redirect=/availability'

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

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setMenuOpen(false)
  }

  return (
    <main className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0B0F19] text-white">

      <section id="top" className="hero-section relative isolate min-h-[820px] overflow-hidden lg:min-h-[920px] xl:min-h-[980px]">
        <img src={heroImage} alt="Purple coach travelling along a mountain highway" className="hero-image absolute inset-0 h-full w-full object-cover object-center" />
        <div className="hero-black-fade absolute inset-0 bg-black/40" />
        <header className="home-header absolute inset-x-0 top-0 z-[60] flex items-center justify-between px-5 py-5 md:px-10 xl:px-16">
          {/* Brand Logo matching Mockup */}
          <Link href="/" className="flex items-center gap-2.5 text-white no-underline group shrink-0" aria-label="Uday Travels Home">
            <span
              className="brand-logo-mark w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-xs sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
              style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="font-chakra text-lg sm:text-xl font-black uppercase tracking-tight text-white leading-none">
              UDAY <span className="text-[#F8B018]">TRAVELS</span>
            </span>
          </Link>

          {/* Desktop Navigation Links matching Mockup */}
          <nav className="hidden lg:flex items-center gap-7 xl:gap-8 text-xs font-black uppercase tracking-wider text-white/90">
            <Link
              href="/"
              className="text-white pb-1 border-b-2 border-[#F8B018] hover:text-[#F8B018] transition-colors"
            >
              HOME
            </Link>
            <Link href="/about" className="hover:text-[#F8B018] transition-colors">
              ABOUT US
            </Link>
            <Link href="/policies" className="hover:text-[#F8B018] transition-colors">
              TRAVEL POLICY
            </Link>
            <Link href="/contact" className="hover:text-[#F8B018] transition-colors">
              CONTACT
            </Link>
          </nav>

          {/* Right Area: Login/Signup Pill Button + Menu Trigger matching Mockup */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden lg:block h-4 w-px bg-white/20" />

            <Link
              href="/account"
              className="hidden sm:inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full border border-white/60 hover:border-[#F8B018] hover:text-[#F8B018] text-white text-xs font-black uppercase tracking-wider transition-all"
            >
              <UserRound size={14} className="stroke-[2.5]" />
              <span>
                {currentUser && !currentUser.isAnonymous ? (userName || 'ACCOUNT') : 'LOGIN / SIGN UP'}
              </span>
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

                  {/* Redeem gift card -> Renders No Gift Card Found */}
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

                  {/* Offers -> Renders No Offers Found */}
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

                  {/* Help -> Help FAQ Page */}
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

        <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-[#0B0F19] to-transparent" />

        <div className="hero-content relative mx-auto flex min-h-[750px] max-w-[1440px] items-end px-5 pb-16 pt-28 md:px-10 md:pb-24 md:pt-36 xl:min-h-[820px] xl:px-16">
          <div className="w-full max-w-4xl">
            {/* Route Accent Subtitle matching Mockup */}
            <div className="mb-4 sm:mb-6 flex items-center gap-3 text-xs sm:text-sm font-extrabold uppercase tracking-[0.2em] text-[#F8B018]">
              <span className="h-[2px] w-8 sm:w-12 bg-[#F8B018]" />
              <span>PUNE ⇄ AHILYANAGAR</span>
              <span className="h-[2px] w-8 sm:w-12 bg-[#F8B018]" />
            </div>

            {/* Main Headline matching Mockup with exact typography */}
            <h1 className="hero-title font-chakra font-black text-[clamp(3.8rem,9.5vw,9.2rem)] uppercase leading-[0.88] tracking-[-0.03em] mb-6">
              <span className="hero-title-inner text-white block">
                MAKE THE<br />
                <span className="text-[#F8B018]">ROAD YOURS.</span>
              </span>
            </h1>

            <p className="max-w-xl text-sm sm:text-base leading-relaxed text-white/80 font-sans font-medium">
              Daily premium intercity coaches between Ahilyanagar and Pune with pushback comfort, verified safety, and transparent flat fares.
            </p>
          </div>
        </div>
      </section>

      {/* FLOATING MULTI-COLUMN SEARCH BAR & 5 PASTEL FEATURE CARDS MATCHING MOCKUP */}
      <section className="relative z-30 -mt-16 sm:-mt-24 mb-14">
        <HomeHeroSearchBar />
      </section>

      {/* REDBUS STYLE OFFERS FOR YOU & COMMUTER PASSES */}
      <RedBusOffersSection />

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

