'use client'

import React, { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Menu, UserRound, ChevronDown } from 'lucide-react'
import { CancellationModal } from '@/components/cancellation/CancellationModal'
import { subscribeToAuth, signOutUser, fetchCurrentProfile } from '@/lib/auth/client-auth'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { User } from 'firebase/auth'
import NavDrawer from '@/components/navigation/NavDrawer'

export default function CancelTicketPage() {
  const params = useParams<{ ticketNo: string }>()
  const router = useRouter()
  const ticketNo = params?.ticketNo ? String(params.ticketNo) : ''

  const [sheet, setSheet] = useState(false)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [userName, setUserName] = useState<string>('')
  const [accessDenied, setAccessDenied] = useState(false)

  useEffect(() => {
    let active = true
    const unsub = subscribeToAuth(async (user) => {
      if (!active) return
      if (user && !user.isAnonymous) {
        setCurrentUser(user)
        try {
          const { profile } = await fetchCurrentProfile()
          if (active && profile?.name) setUserName(profile.name)
        } catch {}
      } else {
        setCurrentUser(null)
        setUserName('')
      }
    })
    return () => {
      active = false
      unsub()
    }
  }, [])

  useEffect(() => {
    if (!ticketNo) return
    let active = true
    const verifyAccess = async () => {
      try {
        const headers = await getApiAuthHeaders()
        const search = typeof window !== 'undefined' ? window.location.search : ''
        const res = await fetch(`/api/tickets/${encodeURIComponent(ticketNo)}${search}`, {
          headers,
          credentials: 'include',
          cache: 'no-store',
        })
        if (active && (res.status === 401 || res.status === 403)) {
          setAccessDenied(true)
        } else if (active && res.ok) {
          setAccessDenied(false)
        }
      } catch {}
    }
    void verifyAccess()
    return () => {
      active = false
    }
  }, [ticketNo, currentUser])

  const handleLogout = async () => {
    await signOutUser()
    setCurrentUser(null)
    setUserName('')
    setSheet(false)
  }

  return (
    <main className="min-h-screen bg-gray-50 flex flex-col justify-between font-jakarta">
      <div>
        {/* Availability Header */}
        <header className="availability-header sticky top-0 z-50 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shadow-xs font-jakarta">
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href={`/ticket/${ticketNo}`}
              aria-label="Back to ticket"
              className="ticket-header-back p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl transition-colors cursor-pointer"
              title="Back to ticket"
            >
              <ArrowLeft size={18} />
            </Link>
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0" aria-label="Uday Travels Home">
              <span
                className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
                UDAY <span className="text-[#F8B018]">TRAVELS</span>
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
              <button
                type="button"
                onClick={() => setSheet(true)}
                className="!flex items-center gap-2 px-3.5 py-1.5 rounded-none bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-sm cursor-pointer !w-auto !h-9"
              >
                <UserRound size={14} className="stroke-[2.2]" />
                <span>{currentUser ? (userName || 'My Account') : 'Account'}</span>
                <ChevronDown size={13} className="opacity-75" />
              </button>
            </nav>
            <button
              onClick={() => setSheet(true)}
              aria-label="Open menu"
              className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
            >
              <Menu size={24} />
            </button>
          </div>
        </header>

        <div className="max-w-2xl lg:max-w-6xl mx-auto py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
          {accessDenied ? (
            <div className="max-w-md mx-auto bg-white border border-gray-200 rounded-2xl p-6 text-center shadow-xs space-y-3">
              <h1 className="text-lg font-bold text-gray-900">Verification required for {ticketNo}</h1>
              <p className="text-xs text-gray-500">
                Sign in with the booking account to manage or cancel this ticket.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <Link
                  href={`/login?redirect=${encodeURIComponent(`/ticket/${ticketNo}/cancel`)}`}
                  className="py-2.5 px-4 rounded-xl bg-[#F8B018] text-[#0B0F19] font-bold text-xs flex-1 text-center"
                >
                  Sign In
                </Link>
                <Link
                  href="/"
                  className="py-2.5 px-4 rounded-xl bg-gray-100 text-gray-700 font-bold text-xs flex-1 text-center"
                >
                  Back to Home
                </Link>
              </div>
            </div>
          ) : (
            <CancellationModal
              ticketNo={ticketNo}
              isOpen={true}
              onClose={() => router.push(`/ticket/${ticketNo}`)}
              onSuccess={() => {
                setTimeout(() => {
                  router.push(`/ticket/${ticketNo}`)
                }, 1800)
              }}
              isStandalonePage={true}
            />
          )}
        </div>
      </div>

      <footer className="text-center text-xs text-gray-400 py-6">
        Need assistance? Call Uday Travels Helpdesk at <a href="tel:+919890066580" className="text-gray-600 font-semibold">+91 98900 66580</a>
      </footer>

      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={userName}
        userPhone={currentUser?.phoneNumber || ''}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}
