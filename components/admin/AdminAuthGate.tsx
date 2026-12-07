'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Bus, Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react'
import { getClientAuth } from '@/lib/firebase/client'
import { LoadingSplash } from '@/components/ui/LoadingSplash'

export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true)
  const [authenticated, setAuthenticated] = useState(false)
  const [adminId, setAdminId] = useState<string>('')
  const [passkey, setPasskey] = useState('')
  const [showPasskey, setShowPasskey] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const checkSession = useCallback(async () => {
    setChecking(true)
    try {
      const res = await fetch('/api/admin/auth/session', {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.authenticated) {
        setAuthenticated(true)
        setAdminId(data.adminId || 'admin_panel')
      } else {
        setAuthenticated(false)
      }
    } catch {
      setAuthenticated(false)
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    checkSession()
  }, [checkSession])

  const handlePasskeySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passkey.trim()) {
      setError('Please enter your admin passkey.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ passkey: passkey.trim() }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.authenticated) {
        setError(data?.error?.message || 'Invalid admin passkey.')
        return
      }
      setPasskey('')
      setAuthenticated(true)
      setAdminId(data.adminId || 'admin_passkey')
    } catch {
      setError('Unable to reach gateway authentication service.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleFirebaseAdminVerify = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const auth = getClientAuth()
      const user = auth?.currentUser
      if (!user) {
        setError('Sign in to your authorized admin account on /login first, or use the Admin Passkey.')
        return
      }
      const idToken = await user.getIdToken(true)
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ firebaseIdToken: idToken }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.authenticated) {
        setError(data?.error?.message || 'Signed-in Firebase account does not have verified admin access.')
        return
      }
      setAuthenticated(true)
      setAdminId(data.adminId || user.email || 'firebase_admin')
    } catch {
      setError('Firebase admin verification failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    setAuthenticated(false)
    setAdminId('')
  }

  if (checking) {
    return <LoadingSplash message="Verifying Admin Gateway Session..." />
  }

  if (!authenticated) {
    return (
      <main className="min-h-screen bg-[#F5F6F8] text-gray-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-gray-200 bg-white shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#F8B018] text-gray-950 flex items-center justify-center shadow-xs">
              <Bus className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-gray-950">Uday Travels Admin Gate</h1>
              <p className="text-xs text-gray-500">Protected by Server API Gateway RBAC</p>
            </div>
          </div>

          <form onSubmit={handlePasskeySubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-passkey" className="block text-xs font-bold uppercase tracking-wider text-gray-700">
                Admin Passkey
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-passkey"
                  type={showPasskey ? 'text' : 'password'}
                  value={passkey}
                  onChange={(e) => setPasskey(e.target.value)}
                  placeholder="Enter admin gateway passkey"
                  autoComplete="current-password"
                  className="w-full pl-9 pr-10 py-2.5 rounded-xl bg-gray-50 border border-gray-300 text-sm text-gray-950 placeholder:text-gray-400 focus:outline-none focus:border-[#F8B018] focus:bg-white"
                />
                <button
                  type="button"
                  aria-label={showPasskey ? 'Hide passkey' : 'Show passkey'}
                  onClick={() => setShowPasskey((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-900 cursor-pointer"
                >
                  {showPasskey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-extrabold text-sm transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              Unlock Office Console
            </button>
          </form>

          <div className="pt-3 border-t border-gray-100">
            <button
              type="button"
              disabled={submitting}
              onClick={handleFirebaseAdminVerify}
              className="w-full py-2 px-3 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 transition cursor-pointer"
            >
              Use Signed-In Authorized Google / Firebase Admin Account
            </button>
          </div>
        </div>
      </main>
    )
  }

  return (
    <div className="relative bg-[#F5F6F8] min-h-screen">
      <div className="bg-emerald-50/80 border-b border-emerald-200/80 px-4 sm:px-6 py-1.5 flex items-center justify-between text-[11px] text-emerald-900">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          Gateway Session Active ({adminId})
        </span>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white border border-emerald-200 hover:bg-emerald-100 text-emerald-950 font-semibold transition cursor-pointer"
        >
          <LogOut className="w-3 h-3" />
          Lock Console
        </button>
      </div>
      {children}
    </div>
  )
}
