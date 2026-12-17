'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Menu,
  RefreshCw,
  Ticket,
  User,
  Wallet,
} from 'lucide-react'
import { User as FirebaseUser } from 'firebase/auth'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { subscribeToAuth, signOutUser, fetchCurrentProfile, waitForClientAuthReady, isUserLoggedIn } from '@/lib/auth/client-auth'
import NavDrawer from '@/components/navigation/NavDrawer'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

interface WalletData {
  balancePaise: number
  availablePaise: number
  balanceDisplay: string
  availableDisplay: string
}

export function WalletPageContent({
  initialUser = null,
  initialLoadingAuth = true,
  initialWallet = null,
}: {
  initialUser?: FirebaseUser | null
  initialLoadingAuth?: boolean
  initialWallet?: WalletData | null
} = {}) {
  const router = useRouter()
  const { isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(initialUser)
  const [loadingAuth, setLoadingAuth] = useState(initialLoadingAuth)
  const [userName, setUserName] = useState('')
  const [userPhone, setUserPhone] = useState('')
  const [wallet, setWallet] = useState<WalletData | null>(initialWallet)
  const [loadingWallet, setLoadingWallet] = useState(false)
  const [walletError, setWalletError] = useState('')
  const [sheet, setSheet] = useState(false)

  const fetchWalletData = async () => {
    setLoadingWallet(true)
    setWalletError('')
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/wallet', { headers })
      if (!res.ok) {
        throw new Error('Unable to load wallet balance right now.')
      }
      const data = await res.json()
      setWallet({
        balancePaise: Number(data.balancePaise) || 0,
        availablePaise: Number(data.availablePaise) || 0,
        balanceDisplay: data.balanceDisplay || '₹0.00',
        availableDisplay: data.availableDisplay || '₹0.00',
      })
    } catch (err: any) {
      setWalletError(err?.message || 'Unable to load wallet balance right now.')
    } finally {
      setLoadingWallet(false)
    }
  }

  useEffect(() => {
    if (initialUser && !initialLoadingAuth) return

    let active = true
    let authResolved = false

    void waitForClientAuthReady().then((restored) => {
      authResolved = true
      if (!active) return
      if (!restored && !isUserLoggedIn(null)) {
        setLoadingAuth(false)
        router.replace('/account?mode=login&redirect=%2Fwallet')
      }
    })

    const unsub = subscribeToAuth(async (user) => {
      if (!active) return
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        setUserPhone(user.phoneNumber || '')
        setLoadingAuth(false)
        await Promise.all([
          fetchCurrentProfile()
            .then((prof) => {
              if (!active) return
              if (prof?.profile?.name) setUserName(prof.profile.name)
              if (prof?.profile?.mobile) setUserPhone(prof.profile.mobile)
            })
            .catch(() => {}),
          fetchWalletData(),
        ])
      } else if (authResolved && !isUserLoggedIn(null)) {
        setCurrentUser(null)
        setWallet(null)
        setLoadingAuth(false)
        router.replace('/account?mode=login&redirect=%2Fwallet')
      }
    })

    return () => {
      active = false
      unsub()
    }
  }, [initialUser, initialLoadingAuth])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setWallet(null)
    setSheet(false)
    router.push('/')
  }

  return (
    <main className={`hub-page min-h-screen text-gray-900 font-jakarta ${nativeAppMode ? 'bg-[#F7F7F5] pb-24' : 'bg-[#F8FAFC] pb-14'}`}>
      {nativeAppMode ? (
        <NativeAppHeader backHref="/" title={isMr ? 'उदय वॉलेट' : 'Uday Wallet'} />
      ) : (
        <header className="availability-header hub-header sticky top-0 z-50 bg-white border-b border-gray-200 shadow-xs flex items-center justify-between px-3 sm:px-6 h-16">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/"
              aria-label="Back home"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-600 hover:text-gray-950 hover:bg-gray-100 transition-colors"
            >
              <ArrowLeft size={19} />
            </Link>
            <Link
              href="/"
              className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0"
              aria-label="Uday Travels Home"
              title="Uday Travels Home"
            >
              <span
                className="brand-logo-mark bg-[#F8B018] font-black rounded-lg w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
                UDAY <span className="text-[#F8B018]">TRAVELS</span>
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <nav className="hidden items-center gap-5 text-xs uppercase tracking-[0.14em] text-gray-700 md:flex">
              <Link href="/availability" className="font-bold text-[#D97706] hover:text-[#B45309]">
                {isMr ? 'सीट बुक करा' : 'Book a seat'}
              </Link>
              <Link href="/about" className="hover:text-[#D97706] transition-colors">
                {isMr ? 'आमची माहिती' : 'About Us'}
              </Link>
              <Link href="/policies" className="hover:text-[#D97706] transition-colors">
                {isMr ? 'नियम' : 'Policies'}
              </Link>
              <Link href="/contact" className="hover:text-[#D97706] transition-colors">
                {isMr ? 'संपर्क' : 'Contact Us'}
              </Link>
              <Link
                href="/account"
                aria-label={isMr ? 'माझे खाते' : 'My Account'}
                className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-2xs"
              >
                <User size={14} className="stroke-[2.2]" />
                <span>{currentUser ? userName || (isMr ? 'माझे खाते' : 'My Account') : (isMr ? 'खाते' : 'Account')}</span>
              </Link>
            </nav>

            <LanguageToggle variant="light" compact />
            <button
              type="button"
              onClick={() => setSheet(true)}
              aria-label={isMr ? 'मेनू उघडा' : 'Open menu'}
              className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
            >
              <Menu size={22} />
            </button>
          </div>
        </header>
      )}

      {/* Clean Title Ribbon */}
      <section className="bg-white border-b border-gray-200/80 py-5 sm:py-6 px-4 sm:px-6 lg:px-8 shadow-2xs">
        <div className="max-w-xl lg:max-w-4xl mx-auto">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#F8B018]" />
            <span className="text-[10px] font-black uppercase tracking-widest text-[#B45309]">
              {isMr ? 'पेमेंट आणि वॉलेट शिल्लक' : 'PAYMENTS & CREDITS'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-gray-950 tracking-tight mt-0.5 mb-0">
            {isMr ? 'उदय वॉलेट' : 'Uday Wallet'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 mb-0">
            {isMr
              ? 'तुमच्या उदय वॉलेटमधील शिल्लक रक्कम आणि रद्द तिकिटांचे पैसे येथे पहा.'
              : 'View your available wallet value and instant cancellation credits.'}
          </p>
        </div>
      </section>

      <div className="max-w-xl lg:max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {loadingAuth && <LoadingSplash message={isMr ? 'वॉलेट तपासत आहे...' : 'Checking wallet session...'} />}

        {!loadingAuth && !currentUser && (
          <section className="bg-white border border-amber-100/90 shadow-xs rounded-3xl p-7 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-100/80 text-[#B45309] flex items-center justify-center mx-auto">
              <Wallet size={28} />
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-black text-gray-950 font-mono">₹0.00</div>
              <h2 className="text-base sm:text-lg font-extrabold text-gray-900 m-0">
                {isMr ? 'तुमचे उदय वॉलेट पाहण्यासाठी लॉगिन करा' : 'Sign in to view your Uday Wallet'}
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto m-0">
                {isMr
                  ? 'वॉलेटमधील शिल्लक रक्कम आणि रद्द केलेल्या तिकिटांचे पैसे पाहण्यासाठी लॉगिन करा.'
                  : 'Log in to view your live wallet value and instant refund credits.'}
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/account?mode=login&redirect=/wallet"
                className="inline-flex items-center justify-center gap-2 px-7 h-11 rounded-full bg-[#F8B018] hover:bg-[#e5a212] text-gray-950 font-extrabold text-sm shadow-xs transition-all"
              >
                <span>{isMr ? 'उदय वॉलेटमध्ये लॉगिन करा' : 'Log in to Uday Wallet'}</span>
                <ArrowRight size={15} />
              </Link>
              <Link
                href="/availability"
                className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 font-bold text-sm transition-colors"
              >
                <span>{isMr ? 'सीट बुक करा' : 'Book a seat'}</span>
              </Link>
            </div>
          </section>
        )}

        {!loadingAuth && currentUser && (
          <>
            {walletError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-medium">
                {walletError}
              </div>
            )}

            {/* Wallet Value Card */}
            <section className="bg-gradient-to-br from-amber-50/90 via-white to-amber-50/60 border border-amber-200/90 shadow-sm rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#F8B018] text-gray-950 flex items-center justify-center shadow-xs shrink-0">
                    <Wallet size={22} />
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-amber-800">
                      {isMr ? 'उपलब्ध वॉलेट शिल्लक' : 'Available Wallet Value'}
                    </span>
                    <h2 className="text-base sm:text-lg font-extrabold text-gray-950 m-0">
                      {isMr ? 'उदय ट्रॅव्हल्स वॉलेट' : 'Uday Travels Wallet'}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => fetchWalletData()}
                  disabled={loadingWallet}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 bg-white hover:bg-amber-50 border border-amber-200 px-3.5 py-2 rounded-full cursor-pointer transition-colors shadow-2xs disabled:opacity-60"
                >
                  <RefreshCw size={13} className={loadingWallet ? 'animate-spin' : ''} />
                  <span>{isMr ? 'ताजे करा' : 'Refresh'}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div
                  data-testid="wallet-value-display"
                  className="text-4xl sm:text-5xl font-black text-gray-950 font-mono tracking-tight"
                >
                  {loadingWallet && !wallet ? '...' : wallet ? wallet.availableDisplay : '₹0.00'}
                </div>
                <p className="text-xs sm:text-sm text-gray-600 m-0">
                  {isMr
                    ? 'तिकीट रद्द केल्यावर जमा झालेले पैसे पुढील तिकीट बुक करताना आपोआप वापरले जातात (मुदत नाही).'
                    : 'Instant cancellation credits · Automatically applies toward your next booking with zero expiry.'}
                </p>
              </div>

              {wallet && wallet.balancePaise > wallet.availablePaise && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs text-amber-900 font-semibold">
                  <span>{isMr ? `एकूण शिल्लक: ${wallet.balanceDisplay}` : `Total Balance: ${wallet.balanceDisplay}`}</span>
                  <span className="text-gray-400">·</span>
                  <span>{isMr ? `वापरण्यासाठी उपलब्ध: ${wallet.availableDisplay}` : `Available: ${wallet.availableDisplay}`}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/availability"
                  className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-full bg-[#F8B018] hover:bg-[#e5a212] text-gray-950 font-extrabold text-xs sm:text-sm shadow-xs transition-all"
                >
                  <span>{isMr ? 'आता तिकीट बुक करा' : 'Book now'}</span>
                  <ArrowRight size={15} />
                </Link>
                <Link
                  href="/bookings"
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-full bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 font-bold text-xs sm:text-sm transition-colors"
                >
                  <Ticket size={15} className="text-[#D97706]" />
                  <span>{isMr ? 'माझी तिकिटे' : 'My Bookings'}</span>
                </Link>
              </div>
            </section>
          </>
        )}
      </div>

      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={userName}
        userPhone={userPhone}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}

export default function WalletPage() {
  return <WalletPageContent />
}
