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
import { subscribeToAuth, signOutUser, fetchCurrentProfile } from '@/lib/auth/client-auth'
import NavDrawer from '@/components/navigation/NavDrawer'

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
    const timer = setTimeout(() => {
      if (active) setLoadingAuth(false)
    }, 900)

    const unsub = subscribeToAuth(async (user) => {
      clearTimeout(timer)
      if (!active) return
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        setUserPhone(user.phoneNumber || '')
        setLoadingAuth(false)
        try {
          const prof = await fetchCurrentProfile()
          if (prof?.profile?.name && active) {
            setUserName(prof.profile.name)
          }
          if (prof?.profile?.mobile && active) {
            setUserPhone(prof.profile.mobile)
          }
        } catch {}
        await fetchWalletData()
      } else {
        setCurrentUser(null)
        setWallet(null)
        setLoadingAuth(false)
      }
    })

    return () => {
      active = false
      clearTimeout(timer)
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
    <main className="hub-page min-h-screen bg-[#F8FAFC] text-gray-900 pb-14 font-jakarta">
      {/* Sticky Top Header */}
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
            className="page-brand flex items-center gap-2 group"
            aria-label="Uday Travels Home"
            title="Uday Travels Home"
          >
            <span
              className="page-brand-mark bg-[#F8B018] font-black rounded-lg w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-xs tracking-wider shadow-xs group-hover:scale-105 transition-transform"
              style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="page-brand-name font-black tracking-widest text-xs sm:text-sm text-gray-950 group-hover:text-[#D97706] transition-colors">
              UDAY TRAVELS
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-4">
          <nav className="hidden items-center gap-6 text-xs uppercase tracking-[0.14em] text-gray-700 md:flex">
            <Link href="/availability" className="font-bold text-[#D97706] hover:text-[#B45309]">
              Book a seat
            </Link>
            <Link href="/about" className="hover:text-[#D97706] transition-colors">
              About Us
            </Link>
            <Link href="/policies" className="hover:text-[#D97706] transition-colors">
              Policies
            </Link>
            <Link href="/contact" className="hover:text-[#D97706] transition-colors">
              Contact Us
            </Link>
            <Link
              href="/account"
              aria-label="My Account"
              className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-2xs"
            >
              <User size={14} className="stroke-[2.2]" />
              <span>{currentUser ? userName || 'My Account' : 'Account'}</span>
            </Link>
          </nav>

          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label="Open menu"
            className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
          >
            <Menu size={22} />
          </button>
        </div>
      </header>

      {/* Clean Title Ribbon */}
      <section className="bg-white border-b border-gray-200/80 py-5 sm:py-6 px-4 sm:px-6 lg:px-8 shadow-2xs">
        <div className="max-w-xl lg:max-w-4xl mx-auto">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#F8B018]" />
            <span className="text-[10px] font-black uppercase tracking-widest text-[#B45309]">
              PAYMENTS &amp; CREDITS
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-gray-950 tracking-tight mt-0.5 mb-0">
            Uday Wallet
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 mb-0">
            View your available wallet value and instant cancellation credits.
          </p>
        </div>
      </section>

      <div className="max-w-xl lg:max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {loadingAuth && (
          <div className="py-14 text-center bg-white rounded-3xl border border-amber-100/90 shadow-xs">
            <Loader2 size={26} className="animate-spin text-[#F8B018] mx-auto mb-3" />
            <p className="text-xs font-bold uppercase tracking-widest text-slate-600 font-mono m-0">
              Checking wallet session...
            </p>
          </div>
        )}

        {!loadingAuth && !currentUser && (
          <section className="bg-white border border-amber-100/90 shadow-xs rounded-3xl p-7 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-100/80 text-[#B45309] flex items-center justify-center mx-auto">
              <Wallet size={28} />
            </div>
            <div className="space-y-1">
              <div className="text-3xl font-black text-gray-950 font-mono">₹0.00</div>
              <h2 className="text-base sm:text-lg font-extrabold text-gray-900 m-0">
                Sign in to view your Uday Wallet
              </h2>
              <p className="text-xs sm:text-sm text-gray-500 max-w-md mx-auto m-0">
                Log in to view your live wallet value and instant refund credits.
              </p>
            </div>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/account?mode=login&redirect=/wallet"
                className="inline-flex items-center justify-center gap-2 px-7 h-11 rounded-full bg-[#F8B018] hover:bg-[#e5a212] text-gray-950 font-extrabold text-sm shadow-xs transition-all"
              >
                <span>Log in to Uday Wallet</span>
                <ArrowRight size={15} />
              </Link>
              <Link
                href="/availability"
                className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-full bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 font-bold text-sm transition-colors"
              >
                <span>Book a seat</span>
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
                      Available Wallet Value
                    </span>
                    <h2 className="text-base sm:text-lg font-extrabold text-gray-950 m-0">
                      Uday Travels Wallet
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
                  <span>Refresh</span>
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
                  Instant cancellation credits · Automatically applies toward your next booking with zero expiry.
                </p>
              </div>

              {wallet && wallet.balancePaise > wallet.availablePaise && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-amber-200 text-xs text-amber-900 font-semibold">
                  <span>Total Balance: {wallet.balanceDisplay}</span>
                  <span className="text-gray-400">·</span>
                  <span>Available: {wallet.availableDisplay}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/availability"
                  className="inline-flex items-center justify-center gap-2 px-6 h-11 rounded-full bg-[#F8B018] hover:bg-[#e5a212] text-gray-950 font-extrabold text-xs sm:text-sm shadow-xs transition-all"
                >
                  <span>Book now</span>
                  <ArrowRight size={15} />
                </Link>
                <Link
                  href="/bookings"
                  className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-full bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 font-bold text-xs sm:text-sm transition-colors"
                >
                  <Ticket size={15} className="text-[#D97706]" />
                  <span>My Bookings</span>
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
