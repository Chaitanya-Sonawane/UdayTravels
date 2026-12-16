'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  BusFront,
  Clock,
  KeyRound,
  Loader2,
  LogOut,
  Phone,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import { DriverPortalClient } from '@/app/driver/[token]/page'
import {
  getNativePref,
  registerNativePushNotifications,
  removeNativePref,
  saveNativePref,
} from '@/lib/native/capacitor-bridge'

const STORAGE_KEY = 'uday_driver_phone'

interface LoginResolutionState {
  phone: string
  driverName: string
  status: 'ACTIVE' | 'TOO_EARLY' | 'NO_TRIPS'
  driverToken: string | null
  tripInfo?: {
    tripId: string
    routeId: string
    routeName: string
    travelDate: string
    departureTime: string
    busNumber: string
  } | null
}

export default function DriverPortalRestrictedPage() {
  const [phoneInput, setPhoneInput] = useState('')
  const [checking, setChecking] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [session, setSession] = useState<LoginResolutionState | null>(null)

  const performLogin = useCallback(async (rawPhone: string, silent = false) => {
    const digits = rawPhone.replace(/\D/g, '').slice(-10)
    if (digits.length !== 10) {
      if (!silent) setErrorMsg('Please enter your 10-digit mobile number.')
      return
    }
    if (!silent) {
      setChecking(true)
      setErrorMsg('')
    }

    try {
      const res = await fetch('/api/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits }),
        cache: 'no-store',
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        if (typeof window !== 'undefined' && res.status === 403) {
          void removeNativePref(STORAGE_KEY)
        }
        setSession(null)
        if (!silent) {
          setErrorMsg(
            json?.error?.message ||
              'This mobile number is not authorized. Please ask Admin to authorize your number.'
          )
        }
        return
      }

      const persistedPhone = json.phone || digits
      void saveNativePref(STORAGE_KEY, persistedPhone)
      if (json.driverToken) {
        void registerNativePushNotifications({
          role: 'driver',
          driverToken: json.driverToken,
        })
      }
      setSession({
        phone: json.phone || digits,
        driverName: json.driverName || 'Assigned Driver',
        status: json.status,
        driverToken: json.driverToken || null,
        tripInfo: json.tripInfo || null,
      })
    } catch (err: any) {
      if (!silent) {
        setErrorMsg(err?.message || 'Network error verifying driver mobile number.')
      }
    } finally {
      if (!silent) setChecking(false)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    void getNativePref(STORAGE_KEY).then((saved) => {
      if (saved && /^\d{10}$/.test(saved)) {
        setPhoneInput(saved)
        void performLogin(saved, false)
      }
    })
  }, [performLogin])

  // If logged in with NO_TRIPS or waiting for the 1h pre-departure unlock (TOO_EARLY),
  // periodically re-resolve the driver session so Admin schedule/timing updates take effect automatically
  useEffect(() => {
    if (!session || session.status === 'ACTIVE') return
    const timer = setInterval(() => {
      void performLogin(session.phone, true)
    }, 10_000)
    return () => clearInterval(timer)
  }, [session, performLogin])

  const handleLogout = () => {
    void removeNativePref(STORAGE_KEY)
    setSession(null)
    setPhoneInput('')
    setErrorMsg('')
  }

  // Logged in and matched a trip (either ACTIVE boarding manifest or TOO_EARLY 1h countdown auto-unlock)
  if (session?.driverToken) {
    return (
      <div className="min-h-screen bg-[#F8FAFC]">
        <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Phone size={13} className="text-[#F8B018] shrink-0" />
            <span className="font-bold truncate">
              {session.driverName} (+91 {session.phone})
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void performLogin(session.phone, false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer"
            >
              <RefreshCw size={12} />
              <span>Re-check Route</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-bold cursor-pointer"
            >
              <LogOut size={12} />
              <span>Switch Number</span>
            </button>
          </div>
        </div>
        <DriverPortalClient token={session.driverToken} />
      </div>
    )
  }

  // Authorized driver number, waiting for next scheduled trip on their route
  if (session && !session.driverToken) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] text-gray-950 flex items-center justify-center p-4 font-jakarta">
        <div className="w-full max-w-md bg-white border border-amber-200 rounded-3xl p-7 shadow-sm text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-[#D97706] flex items-center justify-center mx-auto">
            <BusFront size={28} />
          </div>
          <div>
            <span className="inline-block text-[10px] font-black uppercase tracking-widest text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              Authorized Driver · +91 {session.phone}
            </span>
            <h1 className="text-xl font-black text-gray-950 mt-2">
              No Upcoming Trip Active Right Now
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed">
              Your route passenger list unlocks automatically <strong>1 hour before departure</strong>. Keep this page open or tap Refresh below.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void performLogin(session.phone, false)}
              disabled={checking}
              className="flex-1 h-11 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {checking ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              <span>Check Assigned Route</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-11 px-4 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-xs font-bold text-gray-700 cursor-pointer"
            >
              Switch Number
            </button>
          </div>
        </div>
      </main>
    )
  }

  // Initial Login Screen on the single reusable /driver portal URL
  return (
    <main className="min-h-screen bg-[#F8FAFC] text-gray-950 flex items-center justify-center p-4 font-jakarta">
      <div className="w-full max-w-md bg-white border border-amber-200 rounded-3xl p-7 sm:p-8 shadow-sm space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-[#D97706] flex items-center justify-center mx-auto">
            <ShieldAlert size={28} />
          </div>
          <span className="inline-block text-[10px] font-black uppercase tracking-widest text-[#B45309] bg-amber-50 px-2.5 py-0.5 rounded-full">
            Uday Travels · Driver Panel
          </span>
          <h1 className="text-xl font-black text-gray-950 m-0">
            Driver Mobile Number Login
          </h1>
          <p className="text-xs sm:text-sm text-gray-600 m-0 leading-relaxed">
            Enter the mobile number added by Admin to open your route&apos;s live passenger list.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void performLogin(phoneInput, false)
          }}
          className="space-y-3"
        >
          <div>
            <label
              htmlFor="driver-phone-login"
              className="block text-xs font-bold text-gray-700 mb-1.5"
            >
              Authorized 10-Digit Mobile Number
            </label>
            <div className="relative">
              <Phone
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-amber-600"
              />
              <input
                id="driver-phone-login"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="e.g. 9890066580"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="w-full h-12 pl-10 pr-4 rounded-xl border-2 border-gray-200 bg-gray-50 font-mono text-base font-black text-gray-950 tracking-wider focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={checking || phoneInput.length < 10}
            className="w-full h-12 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            {checking ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
            <span>Open My Route List</span>
          </button>
        </form>

        <div className="rounded-2xl bg-gray-50 border border-gray-200 p-3.5 text-xs text-gray-600 flex items-center justify-center gap-2 text-center">
          <Clock size={14} className="text-[#D97706] shrink-0" />
          <span>
            Unlocks automatically <strong>1 hour before departure</strong> (or via direct Admin Dispatch Link Required token).
          </span>
        </div>
      </div>
    </main>
  )
}
