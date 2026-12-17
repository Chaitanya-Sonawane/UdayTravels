'use client'

import { useEffect, useMemo, useState, Suspense } from 'react'
import Link from 'next/link'
import { formatTitleCaseWhileTyping, formatTitleCaseClean } from '@/lib/format/text'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  LockKeyhole,
  UserRound,
  Users,
  Plus,
  Trash2,
  LogOut,
  Mail,
  Phone,
  Ticket,
  Sparkles,
  Menu,
  Wallet,
  RefreshCw,
  BusFront,
  Calendar,
  Clock,
  Pencil,
  Settings,
  Armchair,
  XCircle,
  Eye,
  EyeOff,
} from 'lucide-react'
import { todayIST } from '@/lib/time/ist'
import { LoadingSplash } from '@/components/ui/LoadingSplash'
import {
  subscribeToAuth,
  signUpUser,
  signInUser,
  signOutUser,
  fetchCurrentProfile,
  hasDeviceAccount,
  syncAccountToBookingStore,
  syncServerSessionCookie,
  sanitizeRedirectPath,
} from '@/lib/auth/client-auth'
import { User } from 'firebase/auth'
import { UserProfile, SavedPassenger } from '@/lib/schema/account'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { recoverPendingPaymentsClient } from '@/lib/payments/recovery'
import { parseAuthError, UdayAuthError, type FormattedAuthError } from '@/lib/auth/auth-errors'
import { ThemedErrorBanner } from '@/components/ui/ThemedErrorBanner'
import { ThemedDropdown } from '@/components/ui/ThemedDropdown'
import NavDrawer from '@/components/navigation/NavDrawer'
import { CancelBookingButton } from '@/components/ui/CancelBookingButton'
import { EmptyBookingsState } from '@/components/bookings/EmptyBookingsState'
import { BookingOptionsMenu } from '@/components/bookings/BookingOptionsMenu'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

function formatDisplayMobile(val: string | null | undefined): string {
  if (!val) return '—'
  const digits = val.replace(/\D/g, '')
  if (digits.length >= 10) {
    return `+91 ${digits.slice(-10)}`
  }
  return val
}

function getUserInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'U'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase()
  }
  return parts[0]!.charAt(0).toUpperCase()
}

function formatAccountJourneyDate(dateStr?: string): string {
  if (!dateStr) return '—'
  try {
    return new Date(`${dateStr}T12:00:00+05:30`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return dateStr
  }
}

function format12hClock(timeStr?: string): string {
  if (!timeStr) return '05:30 AM'
  const trimmed = timeStr.trim()
  if (/AM|PM/i.test(trimmed)) return trimmed.toUpperCase()
  const parts = trimmed.split(':')
  let hh = parseInt(parts[0] ?? '5', 10)
  const mm = (parts[1] || '30').slice(0, 2).padStart(2, '0')
  if (isNaN(hh)) return trimmed
  const period = hh >= 12 ? 'PM' : 'AM'
  hh = hh % 12 || 12
  return `${String(hh).padStart(2, '0')}:${mm} ${period}`
}

function computeArrivalClock(depStr?: string, durationMin = 195): string {
  if (!depStr) return '08:45 AM'
  const clean = depStr.trim()
  let hh = 5
  let mm = 30
  if (/AM|PM/i.test(clean)) {
    const m = clean.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i)
    if (m) {
      hh = parseInt(m[1]!, 10)
      mm = parseInt(m[2]!, 10)
      if (m[3]!.toUpperCase() === 'PM' && hh !== 12) hh += 12
      if (m[3]!.toUpperCase() === 'AM' && hh === 12) hh = 0
    }
  } else {
    const parts = clean.split(':')
    hh = parseInt(parts[0] ?? '5', 10) || 0
    mm = parseInt(parts[1] ?? '30', 10) || 0
  }
  const total = hh * 60 + mm + durationMin
  const arrH = Math.floor(total / 60) % 24
  const arrM = total % 60
  return format12hClock(`${String(arrH).padStart(2, '0')}:${String(arrM).padStart(2, '0')}`)
}

function isTicketCancelledStatus(ticket: any): boolean {
  const s = String(ticket?.status || '').toUpperCase()
  if (s === 'CANCELLED' || s === 'CANCELED') return true
  if (Array.isArray(ticket?.passengers) && ticket.passengers.length > 0) {
    const active = ticket.passengers.filter(
      (p: any) => String(p?.status || '').toUpperCase() !== 'CANCELLED'
    )
    if (active.length === 0) return true
  }
  return false
}

const INDIAN_STATES = [
  'Maharashtra',
  'Karnataka',
  'Gujarat',
  'Goa',
  'Delhi',
  'Telangana',
  'Tamil Nadu',
  'Rajasthan',
  'Madhya Pradesh',
  'Uttar Pradesh',
  'West Bengal',
  'Kerala',
  'Punjab',
  'Haryana',
  'Bihar',
  'Odisha',
  'Assam',
  'Jharkhand',
  'Chhattisgarh',
  'Uttarakhand',
  'Himachal Pradesh',
]

function deriveAgeFromDob(dob: string): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null
  const [y = 0, m = 0, d = 0] = dob.split('-').map(Number)
  if (!y || !m || !d) return null
  const birth = new Date(y, m - 1, d)
  if (Number.isNaN(birth.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - birth.getFullYear()
  const monthDiff = now.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) {
    age--
  }
  return age >= 1 && age <= 120 ? age : null
}

type AccountSection = 'overview' | 'bookings' | 'wallet' | 'passengers' | 'settings'
const VALID_SECTIONS: AccountSection[] = ['overview', 'bookings', 'wallet', 'passengers', 'settings']

export function AccountPageContent({
  initialUser = null,
  initialLoadingAuth = true,
  initialWallet = null,
  initialAuthMode,
  initialSection,
}: {
  initialUser?: User | null
  initialLoadingAuth?: boolean
  initialWallet?: {
    balancePaise: number
    availablePaise: number
    balanceDisplay: string
    availableDisplay: string
  } | null
  initialAuthMode?: 'register' | 'login'
  initialSection?: AccountSection
} = {}) {
  const { isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
  const searchParams = useSearchParams()
  const router = useRouter()
  const redirectUrl = sanitizeRedirectPath(searchParams.get('redirect'))
  const modeParam = searchParams.get('mode')
  const reauthRequired = searchParams.get('reauth') === '1'
  const tabParam = searchParams.get('tab') as AccountSection | null

  const [currentUser, setCurrentUser] = useState<User | null>(initialUser)
  const [loadingAuth, setLoadingAuth] = useState(initialLoadingAuth)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [savedPassengers, setSavedPassengers] = useState<SavedPassenger[]>([])
  const [wallet, setWallet] = useState<{
    balancePaise: number
    availablePaise: number
    balanceDisplay: string
    availableDisplay: string
  } | null>(initialWallet)
  const [loadingWallet, setLoadingWallet] = useState(false)
  const [walletTransactions, setWalletTransactions] = useState<any[]>([])

  // Account Dashboard Tabs & Bookings
  const [activeSection, setActiveSection] = useState<AccountSection>(() => {
    if (initialSection && VALID_SECTIONS.includes(initialSection)) return initialSection
    if (tabParam && VALID_SECTIONS.includes(tabParam)) return tabParam
    return 'overview'
  })
  const [bookings, setBookings] = useState<any[]>([])
  const [loadingBookings, setLoadingBookings] = useState(false)

  // Profile Edit State
  const [editName, setEditName] = useState(() => initialUser?.displayName || '')
  const [editAge, setEditAge] = useState('')
  const [editDob, setEditDob] = useState('')
  const [editGender, setEditGender] = useState<'Male' | 'Female'>('Male')
  const [editState, setEditState] = useState('')
  const [editEmail, setEditEmail] = useState(() => initialUser?.email || '')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileNotice, setProfileNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null)

  useEffect(() => {
    if (tabParam && VALID_SECTIONS.includes(tabParam)) {
      setActiveSection(tabParam)
    }
  }, [tabParam])

  // Auth Mode: 'register' | 'login'
  const [authMode, setAuthMode] = useState<'register' | 'login'>(() => {
    if (initialAuthMode) return initialAuthMode
    if (modeParam === 'login' || modeParam === 'register') return modeParam
    return 'register'
  })

  useEffect(() => {
    if (modeParam === 'login' || modeParam === 'register') {
      setAuthMode(modeParam)
    } else if (hasDeviceAccount()) {
      setAuthMode('login')
    }
  }, [modeParam])

  // If a major refresh / expired session required re-auth (?reauth=1), force sign out cleanly instead of bouncing back;
  // otherwise if already authenticated and redirected here, sync session cookie & continue safely
  useEffect(() => {
    if (reauthRequired && currentUser && !currentUser.isAnonymous) {
      let active = true
      void signOutUser().finally(() => {
        if (!active) return
        setCurrentUser(null)
        setProfile(null)
        setAuthMode('login')
        setErrorMessage('Session refreshed. Please sign in to continue.')
      })
      return () => {
        active = false
      }
    }
    if (!reauthRequired && !loadingAuth && currentUser && !currentUser.isAnonymous && redirectUrl) {
      let active = true
      void syncServerSessionCookie(currentUser).finally(() => {
        if (active) router.push(redirectUrl)
      })
      return () => {
        active = false
      }
    }
  }, [reauthRequired, loadingAuth, currentUser, redirectUrl, router])

  // Register form fields
  const [regName, setRegName] = useState('')
  const [regGender, setRegGender] = useState<'Male' | 'Female' | ''>('')
  const [regAge, setRegAge] = useState('')
  const [regMobile, setRegMobile] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [showRegPassword, setShowRegPassword] = useState(false)
  const [regIdentityConsent, setRegIdentityConsent] = useState(false)
  const [regTermsConsent, setRegTermsConsent] = useState(false)

  // Login form fields
  const [loginIdentifier, setLoginIdentifier] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)

  // Add passenger modal / form
  const [showAddPassenger, setShowAddPassenger] = useState(false)
  const [newPassName, setNewPassName] = useState('')
  const [newPassAge, setNewPassAge] = useState('25')
  const [newPassGender, setNewPassGender] = useState<'Male' | 'Female'>('Female')
  const [savingPass, setSavingPass] = useState(false)

  // Delete passenger confirmation state
  const [passengerToDelete, setPassengerToDelete] = useState<SavedPassenger | null>(null)
  const [isDeletingPassenger, setIsDeletingPassenger] = useState(false)

  // UI state
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [authError, setAuthError] = useState<FormattedAuthError | null>(null)
  const [passengerNotice, setPassengerNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null)
  const [sheet, setSheet] = useState(false)

  // Clear errors when switching tabs
  const handleSwitchTab = (tab: 'login' | 'register') => {
    setAuthMode(tab)
    setErrorMessage('')
    setAuthError(null)
  }

  // Handle Action Button from Error Banner (e.g. switch to login when mobile already exists)
  const handleAuthAction = () => {
    if (!authError?.action) return
    if (authError.action.type === 'switch_to_login') {
      setAuthMode('login')
      const targetIdent = regMobile.trim() || regEmail.trim()
      if (targetIdent) {
        setLoginIdentifier(targetIdent)
      }
      setAuthError(null)
      setErrorMessage('')
      setTimeout(() => {
        document.getElementById('loginPassword')?.focus()
      }, 100)
    } else if (authError.action.type === 'switch_to_register') {
      setAuthMode('register')
      const cleanIdent = loginIdentifier.replace(/\D/g, '')
      if (cleanIdent.length === 10) {
        setRegMobile(cleanIdent)
      } else if (loginIdentifier.includes('@')) {
        setRegEmail(loginIdentifier.trim())
      }
      setAuthError(null)
      setErrorMessage('')
      setTimeout(() => {
        document.getElementById('regName')?.focus()
      }, 100)
    } else if (authError.action.type === 'contact_support') {
      window.location.href = 'tel:+919890066580'
    } else if (authError.action.type === 'retry') {
      setAuthError(null)
      setErrorMessage('')
    }
  }

  const fetchWallet = async () => {
    setLoadingWallet(true)
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/wallet', { headers })
      if (res.ok) {
        const data = await res.json()
        setWallet({
          balancePaise: Number(data.balancePaise) || 0,
          availablePaise: Number(data.availablePaise) || 0,
          balanceDisplay: data.balanceDisplay || '₹0.00',
          availableDisplay: data.availableDisplay || '₹0.00',
        })
        if (Array.isArray(data.transactions)) {
          setWalletTransactions(data.transactions)
        }
      } else {
        setWallet({
          balancePaise: 0,
          availablePaise: 0,
          balanceDisplay: '₹0.00',
          availableDisplay: '₹0.00',
        })
      }
    } catch {
      // Safe catch for wallet fetch
      setWallet({
        balancePaise: 0,
        availablePaise: 0,
        balanceDisplay: '₹0.00',
        availableDisplay: '₹0.00',
      })
    } finally {
      setLoadingWallet(false)
    }
  }

  const fetchUserBookings = async (uid?: string) => {
    setLoadingBookings(true)
    let fetched: any[] = []
    try {
      await recoverPendingPaymentsClient().catch(() => null)
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/bookings', { headers })
      if (res.ok) {
        const data = await res.json()
        if (Array.isArray(data.tickets)) {
          fetched = data.tickets
        }
      }
    } catch {
      // Safe catch for bookings fetch
    }

    if (typeof window !== 'undefined' && uid) {
      try {
        const localRaw = JSON.parse(localStorage.getItem('uday_my_tickets') || '[]')
        if (Array.isArray(localRaw)) {
          for (const localT of localRaw) {
            const ownerUid = localT?.uid || localT?.userId
            if (
              ownerUid === uid &&
              localT?.ticketNo &&
              !fetched.some((ft) => ft.ticketNo === localT.ticketNo)
            ) {
              fetched.push(localT)
            }
          }
        }
      } catch {}
    }

    const reconciled = fetched
      .map((item) => (isTicketCancelledStatus(item) ? { ...item, status: 'CANCELLED' } : item))
      .sort((a, b) => String(b.travelDate || '').localeCompare(String(a.travelDate || '')))

    setBookings(reconciled)
    setLoadingBookings(false)
  }

  // Sync profile edit fields whenever profile updates
  useEffect(() => {
    if (profile) {
      setEditName(profile.name || '')
      setEditAge(profile.age ? String(profile.age) : '')
      setEditDob(profile.dob || '')
      setEditGender(
        profile.gender?.toLowerCase() === 'female' || profile.gender?.toLowerCase() === 'woman'
          ? 'Female'
          : 'Male'
      )
      setEditState(profile.state || '')
      setEditEmail(profile.email || '')
    }
  }, [profile])

  const openProfileSettings = () => {
    setProfileNotice(null)
    if (profile) {
      setEditName(profile.name || '')
      setEditAge(profile.age ? String(profile.age) : '')
      setEditDob(profile.dob || '')
      setEditGender(
        profile.gender?.toLowerCase() === 'female' || profile.gender?.toLowerCase() === 'woman'
          ? 'Female'
          : 'Male'
      )
      setEditState(profile.state || '')
      setEditEmail(profile.email || '')
    }
    setActiveSection('settings')
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileNotice(null)
    if (!editName.trim() || editName.trim().length < 2) {
      return setProfileNotice({ type: 'error', message: 'Please enter a valid full name (at least 2 characters).' })
    }
    const derivedFromDob = deriveAgeFromDob(editDob)
    const parsedAge = parseInt(editAge, 10)
    const ageNum =
      derivedFromDob ?? (!isNaN(parsedAge) && parsedAge >= 1 && parsedAge <= 120 ? parsedAge : profile?.age || 25)

    setSavingProfile(true)
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/account', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          name: editName.trim(),
          age: ageNum,
          gender: editGender,
          email: editEmail.trim() || '',
          dob: editDob || '',
          state: editState || '',
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.error?.message || 'Failed to update profile')
      }

      const patchJson = await res.json().catch(() => null)
      const nextSavedPassengers: SavedPassenger[] = Array.isArray(patchJson?.savedPassengers)
        ? patchJson.savedPassengers
        : savedPassengers.map((p) =>
            p.isSelf
              ? { ...p, name: editName.trim(), age: ageNum, gender: editGender }
              : p
          )

      const updatedProfile: UserProfile = {
        ...(profile as UserProfile),
        name: editName.trim(),
        age: ageNum,
        gender: editGender,
        email: editEmail.trim() || '',
        dob: editDob || '',
        state: editState || '',
        savedPassengers: nextSavedPassengers,
        updatedAt: new Date().toISOString(),
      }
      setProfile(updatedProfile)
      setSavedPassengers(nextSavedPassengers)
      setEditAge(String(ageNum))
      syncAccountToBookingStore(updatedProfile)
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('uday_user_profile', JSON.stringify(updatedProfile))
        } catch {}
      }
      setProfileNotice({ type: 'success', message: 'Your personal information has been saved.' })
    } catch (err: any) {
      setProfileNotice({ type: 'error', message: err.message || 'Could not update profile.' })
    } finally {
      setSavingProfile(false)
    }
  }

  // 1. Subscribe to Firebase Auth
  useEffect(() => {
    let lastHandledUid: string | null = null

    // Safety timeout in case Firebase auth client takes time to initialize
    const safetyTimer = setTimeout(() => {
      setLoadingAuth(false)
    }, 800)

    const unsub = subscribeToAuth(async (user) => {
      clearTimeout(safetyTimer)
      if (user && !user.isAnonymous) {
        if (lastHandledUid === user.uid) {
          setLoadingAuth(false)
          return
        }
        lastHandledUid = user.uid
        setCurrentUser(user)
        if (typeof window !== 'undefined') {
          try {
            const raw = localStorage.getItem('uday_user_profile')
            if (raw) {
              const p = JSON.parse(raw)
              if (p) {
                setProfile(p)
                if (Array.isArray(p.savedPassengers)) setSavedPassengers(p.savedPassengers)
              }
            }
          } catch {}
        }
        setLoadingAuth(false)
        try {
          const data = await fetchCurrentProfile()
          if (data.profile) {
            setProfile(data.profile)
            syncAccountToBookingStore(data.profile)
          }
          if (data.savedPassengers) setSavedPassengers(data.savedPassengers)
        } catch {
          // Safe catch for profile fetch
        }
        await Promise.all([fetchWallet(), fetchUserBookings(user.uid)])
      } else {
        lastHandledUid = null
        setCurrentUser(null)
        setProfile(null)
        setSavedPassengers([])
        setWallet(null)
        setWalletTransactions([])
        setBookings([])
      }
      setLoadingAuth(false)
    })
    return () => {
      clearTimeout(safetyTimer)
      unsub()
    }
  }, [])

  // Refresh wallet & bookings whenever returning to the page/tab or switching to Overview
  useEffect(() => {
    if (!currentUser || currentUser.isAnonymous || typeof window === 'undefined') return
    const handleRefresh = () => {
      if (document.visibilityState === 'hidden') return
      fetchWallet()
      fetchUserBookings(currentUser.uid)
    }
    window.addEventListener('focus', handleRefresh)
    window.addEventListener('pageshow', handleRefresh)
    document.addEventListener('visibilitychange', handleRefresh)
    return () => {
      window.removeEventListener('focus', handleRefresh)
      window.removeEventListener('pageshow', handleRefresh)
      document.removeEventListener('visibilitychange', handleRefresh)
    }
  }, [currentUser])

  // 2. Handle Registration
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setAuthError(null)
    setSuccessMessage('')

    if (!regName.trim() || regName.trim().length < 2) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_NAME',
        title: 'Full Name Required',
        message: 'Please enter your full name as per government ID proof.',
        suggestion: 'This name will appear on your bus boarding ticket and manifest.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!regGender) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_GENDER',
        title: 'Gender Selection Required',
        message: 'Please select your gender (Male or Female).',
        suggestion: 'Gender is required for passenger manifest and ID verification.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!regAge.trim()) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_AGE',
        title: 'Age Required',
        message: 'Please enter your age.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    const ageNum = parseInt(regAge, 10)
    if (isNaN(ageNum) || ageNum < 18 || ageNum > 100) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_AGE_RESTRICTION',
        title: 'Age Requirement Notice',
        message: 'Primary account holder must be 18 years or above.',
        suggestion: 'Children or seniors travelling with you can be added as co-passengers.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!/^[6-9]\d{9}$/.test(regMobile.trim())) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_MOBILE',
        title: 'Invalid Mobile Number',
        message: 'Enter a valid 10-digit Indian mobile number (e.g. 9890066580).',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!regPassword || regPassword.length < 6) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_PASSWORD',
        title: 'Password Too Short',
        message: 'Password must be at least 6 characters long.',
        suggestion: 'Use a secure password with a combination of letters and digits.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!regIdentityConsent) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_CONSENT_IDENTITY',
        title: 'Identity Confirmation Required',
        message: 'Please confirm that your gender and name are accurate as per ID proof.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!regTermsConsent) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_CONSENT_TERMS',
        title: 'Policy Acceptance Required',
        message: 'Please accept the Terms and Conditions and Cancellation Policy to proceed.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }

    setSubmitting(true)
    try {
      const { profile: createdProfile } = await signUpUser(regMobile, regPassword, {
        name: regName.trim(),
        mobile: regMobile.trim(),
        age: ageNum,
        gender: regGender,
        email: regEmail.trim() || undefined,
      })

      setProfile(createdProfile)
      setSavedPassengers(createdProfile?.savedPassengers || [])
      syncAccountToBookingStore(createdProfile)
      setBookings([])
      setWalletTransactions([])
      await Promise.all([fetchWallet(), fetchUserBookings(createdProfile?.uid)])
      if (redirectUrl) {
        setSuccessMessage('Opening bus availability...')
        setTimeout(() => {
          router.push(redirectUrl)
        }, 350)
      } else {
        setSuccessMessage('')
      }
    } catch (err: unknown) {
      const formatted =
        err instanceof UdayAuthError
          ? {
              code: err.code,
              title: err.title,
              message: err.message,
              suggestion: err.suggestion,
              action: err.action,
            }
          : parseAuthError(err, { identifier: regMobile, mode: 'register' })

      setAuthError(formatted)
      setErrorMessage(formatted.message)
    } finally {
      setSubmitting(false)
    }
  }

  // 3. Handle Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')
    setAuthError(null)
    setSuccessMessage('')

    if (!loginIdentifier.trim()) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_LOGIN_IDENTIFIER',
        title: 'Mobile or Email Required',
        message: 'Please enter your registered mobile number or email.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }
    if (!loginPassword) {
      const err: FormattedAuthError = {
        code: 'VALIDATION_LOGIN_PASSWORD',
        title: 'Password Required',
        message: 'Please enter your account password.',
      }
      setAuthError(err)
      return setErrorMessage(err.message)
    }

    setSubmitting(true)
    try {
      await signInUser(loginIdentifier.trim(), loginPassword)
      const data = await fetchCurrentProfile()
      if (data.profile) {
        setProfile(data.profile)
        syncAccountToBookingStore(data.profile)
      }
      if (data.savedPassengers) setSavedPassengers(data.savedPassengers)
      await Promise.all([fetchWallet(), fetchUserBookings(data.profile?.uid)])
      setSuccessMessage(
        redirectUrl
          ? 'Logged in successfully! Opening bus availability...'
          : 'Logged in successfully!'
      )
      if (redirectUrl) {
        setTimeout(() => {
          router.push(redirectUrl)
        }, 350)
      }
    } catch (err: unknown) {
      const formatted =
        err instanceof UdayAuthError
          ? {
              code: err.code,
              title: err.title,
              message: err.message,
              suggestion: err.suggestion,
              action: err.action,
            }
          : parseAuthError(err, { identifier: loginIdentifier, mode: 'login' })

      setAuthError(formatted)
      setErrorMessage(formatted.message)
    } finally {
      setSubmitting(false)
    }
  }

  // 4. Handle Logout
  const handleLogout = async () => {
    await signOutUser()
    syncAccountToBookingStore(null)
    setCurrentUser(null)
    setProfile(null)
    setSavedPassengers([])
    setWallet(null)
    setWalletTransactions([])
    setBookings([])
    setEditName('')
    setEditAge('')
    setEditDob('')
    setEditState('')
    setEditEmail('')
    setProfileNotice(null)
    setPassengerNotice(null)
    setErrorMessage('')
    setAuthError(null)
    setSuccessMessage('')
    setShowAddPassenger(false)
    setPassengerToDelete(null)
    setSheet(false)
    setActiveSection('overview')
    setAuthMode('login')
    setLoadingAuth(false)
    router.replace('/account?mode=login')
  }

  // Computed booking & profile metrics for Account Overview
  const todayStr = useMemo(() => todayIST(), [])
  const upcomingBookings = useMemo(() => {
    return bookings
      .filter((b) => !isTicketCancelledStatus(b) && (!b.travelDate || String(b.travelDate) >= todayStr))
      .sort((a, b) => String(a.travelDate || '').localeCompare(String(b.travelDate || '')))
  }, [bookings, todayStr])

  const nextUpcomingTrip = upcomingBookings[0] || null
  const displayFullName = profile?.name || currentUser?.displayName || regName || 'Passenger'
  const displayMobile = formatDisplayMobile(
    profile?.mobile ||
      currentUser?.phoneNumber ||
      (currentUser?.email ? currentUser.email.split('@')[0] : '—')
  )
  const displayInitials = getUserInitials(displayFullName)

  // 5. Add Saved Passenger
  const handleAddPassenger = async (e: React.FormEvent) => {
    e.preventDefault()
    setPassengerNotice(null)
    if (!newPassName.trim() || newPassName.trim().length < 2) {
      return setPassengerNotice({
        type: 'error',
        message: 'Please enter a valid passenger name as per government ID proof.',
      })
    }
    const ageNum = parseInt(newPassAge, 10)
    if (isNaN(ageNum) || ageNum < 1 || ageNum > 120) {
      return setPassengerNotice({
        type: 'error',
        message: 'Please enter a valid age between 1 and 120.',
      })
    }

    setSavingPass(true)
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/account/passengers', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: newPassName.trim(),
          age: ageNum,
          gender: newPassGender,
        }),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.error?.message || 'Failed to save co-passenger')
      }
      const data = await res.json()
      setSavedPassengers(data.savedPassengers || [])
      const savedName = newPassName.trim()
      setNewPassName('')
      setNewPassAge('25')
      setShowAddPassenger(false)
      setPassengerNotice({
        type: 'success',
        message: `${savedName} saved to your travellers directory.`,
      })
    } catch (err: any) {
      setPassengerNotice({
        type: 'error',
        message: err.message || 'Failed to save co-passenger. Please check your connection.',
      })
    } finally {
      setSavingPass(false)
    }
  }

  // 6. Delete Saved Passenger with Confirmation
  const confirmDeletePassenger = async () => {
    if (!passengerToDelete) return
    const targetId = passengerToDelete.id
    const targetName = passengerToDelete.name
    setIsDeletingPassenger(true)
    setPassengerNotice(null)

    // Optimistic removal from UI state
    setSavedPassengers((prev) => prev.filter((p) => p.id !== targetId))

    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch(`/api/account/passengers/${targetId}`, {
        method: 'DELETE',
        headers,
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => null)
        throw new Error(errJson?.error?.message || 'Could not delete passenger')
      }
      const data = await res.json()
      if (data.savedPassengers) {
        setSavedPassengers(data.savedPassengers)
      }
      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem('uday_user_profile')
          if (raw) {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed.savedPassengers)) {
              parsed.savedPassengers = parsed.savedPassengers.filter((p: any) => p.id !== targetId)
              localStorage.setItem('uday_user_profile', JSON.stringify(parsed))
            }
          }
        } catch {}
      }
      setPassengerNotice({
        type: 'success',
        message: `${targetName} removed from saved travellers.`,
      })
    } catch (err: any) {
      setPassengerNotice({
        type: 'error',
        message: err.message || 'Could not remove passenger. Please try again.',
      })
      // Rollback on error
      try {
        const data = await fetchCurrentProfile()
        if (data.savedPassengers) setSavedPassengers(data.savedPassengers)
      } catch {}
    } finally {
      setIsDeletingPassenger(false)
      setPassengerToDelete(null)
    }
  }

  // Backwards compatibility if called directly
  const handleDeletePassenger = async (passengerId: string) => {
    const found = savedPassengers.find((p) => p.id === passengerId)
    if (found) {
      setPassengerToDelete(found)
    }
  }

  return (
    <main className={`availability-page account-page font-jakarta min-h-screen ${nativeAppMode ? '!bg-[#F7F7F5]' : '!bg-white'}`}>
      {nativeAppMode ? (
        <NativeAppHeader
          backHref="/"
          showNotification
          rightSlot={null}
        />
      ) : (
        <>
          {/* Header matching availability brand standard */}
          <header className="availability-header account-header sticky top-0 z-50 bg-white border-b border-gray-200 shadow-xs flex items-center justify-between px-3 sm:px-6">
            <div className="flex items-center gap-2 sm:gap-3">
              <Link href="/" className="account-back" aria-label="Back to home">
                <ArrowLeft size={18} />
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
                <button
                  type="button"
                  onClick={() => setSheet(true)}
                  className="!flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-50 border border-[#F8B018]/50 text-[#B45309] hover:bg-[#F8B018] hover:text-black font-semibold text-xs tracking-wider transition-all duration-200 shadow-sm cursor-pointer !w-auto !h-9"
                >
                  <UserRound size={14} className="stroke-[2.2]" />
                  <span>{currentUser ? (profile?.name || currentUser.displayName || (isMr ? 'माझे खाते' : 'My Account')) : (isMr ? 'खाते' : 'Account')}</span>
                  <ChevronDown size={13} className="opacity-75" />
                </button>
              </nav>
              <LanguageToggle variant="light" compact />
              <button
                type="button"
                onClick={() => setSheet((prev) => !prev)}
                aria-label={isMr ? 'मेनू उघडा' : 'Open menu'}
                className="p-2 text-gray-700 hover:text-[#D97706] hover:bg-amber-50 rounded-xl cursor-pointer bg-transparent border-0 transition-colors"
              >
                <Menu size={22} />
              </button>
            </div>
          </header>

          {/* Hero Section with Purple Coach, yellow eyebrow and two-tone bold typography matching Availability Page */}
          <section className="availability-hero">
            <div className="availability-hero-overlay" />
            <div className="availability-hero-copy">
              <h1 suppressHydrationWarning>
                {currentUser ? (
                  isMr ? (
                    <>
                      माझे
                      <br />
                      <span>खाते.</span>
                    </>
                  ) : (
                    <>
                      MY
                      <br />
                      <span>ACCOUNT.</span>
                    </>
                  )
                ) : authMode === 'register' ? (
                  isMr ? (
                    <>
                      नवीन खाते
                      <br />
                      <span>तयार करा.</span>
                    </>
                  ) : (
                    <>
                      CREATE YOUR
                      <br />
                      <span>ACCOUNT.</span>
                    </>
                  )
                ) : isMr ? (
                  <>
                    पुन्हा स्वागत
                    <br />
                    <span>आहे.</span>
                  </>
                ) : (
                  <>
                    WELCOME
                    <br />
                    <span>BACK.</span>
                  </>
                )}
              </h1>
            </div>
          </section>
        </>
      )}

      {/* Main Form & Profile Content Stack */}
      <div className={`account-form w-full max-w-[390px] sm:max-w-[460px] md:max-w-none lg:max-w-none mx-auto relative z-[1] ${nativeAppMode ? 'px-4 pt-3 pb-28 space-y-3' : 'px-3 sm:px-6 md:px-8 lg:px-12 -mt-6 space-y-5 pb-24'}`}>
        {/* Loading Spinner */}
        {loadingAuth && (
          <div className="text-center py-12 bg-white rounded-2xl border border-gray-200 shadow-sm max-w-[460px] mx-auto">
            <span className="spinner inline-block !border-gray-300 !border-t-[#F8B018] w-6 h-6" />
            <p className="text-xs text-gray-500 mt-2 font-medium">{isMr ? 'खाते तपासत आहे...' : 'Checking session...'}</p>
          </div>
        )}

        {/* LOGGED IN: MY ACCOUNT DASHBOARD */}
        {!loadingAuth && currentUser && (
          <>
            {successMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm flex items-center gap-2 shadow-sm">
                <Check size={18} className="text-emerald-600 flex-shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Mobile Section Switcher Pills + Red Logout Button */}
            <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {[
                { id: 'overview', label: isMr ? 'खात्याची माहिती' : 'Account Overview', icon: UserRound },
                { id: 'bookings', label: isMr ? 'माझी तिकिटे' : 'My Bookings', icon: Ticket },
                { id: 'wallet', label: isMr ? 'वॉलेट व शिल्लक' : 'Wallet & Transactions', icon: Wallet },
                { id: 'passengers', label: isMr ? 'जतन प्रवासी' : 'Saved Passengers', icon: Users },
                { id: 'settings', label: isMr ? 'प्रोफाइल सेटिंग' : 'Profile Settings', icon: Settings },
              ].map((item) => {
                const TabIcon = item.icon
                const active = activeSection === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id as typeof activeSection)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer shrink-0 border ${
                      active
                        ? 'bg-[#F8B018] border-[#F8B018] text-gray-950 font-bold shadow-xs'
                        : 'bg-white border-gray-200 text-gray-700 font-semibold hover:bg-gray-50'
                    }`}
                  >
                    <TabIcon size={14} />
                    <span>{item.label}</span>
                  </button>
                )
              })}
              <button
                type="button"
                onClick={handleLogout}
                style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer shrink-0 font-bold text-white bg-red-600 hover:bg-red-700 shadow-xs"
              >
                <LogOut size={14} />
                <span>{isMr ? 'लॉगआउट' : 'Logout'}</span>
              </button>
            </div>

            {/* 2-Column Responsive Dashboard Layout Matching Screenshot (Sidebar Left, Content Stack Right) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* LEFT SIDEBAR NAVIGATION */}
              <aside className="hidden md:block md:col-span-4 lg:col-span-3">
                <div className="bg-white border border-gray-200/90 shadow-sm rounded-2xl p-3 space-y-1">
                  <button
                    type="button"
                    onClick={() => setActiveSection('overview')}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all cursor-pointer ${
                      activeSection === 'overview'
                        ? 'bg-[#F8B018] text-gray-950 font-bold shadow-xs'
                        : 'text-gray-700 hover:bg-gray-50 font-medium'
                    }`}
                  >
                    <UserRound size={17} />
                    <span>{isMr ? 'खात्याची माहिती' : 'Account Overview'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('bookings')}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all cursor-pointer ${
                      activeSection === 'bookings'
                        ? 'bg-[#F8B018] text-gray-950 font-bold shadow-xs'
                        : 'text-gray-700 hover:bg-gray-50 font-medium'
                    }`}
                  >
                    <Ticket size={17} />
                    <span>{isMr ? 'माझी तिकिटे' : 'My Bookings'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('wallet')}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all cursor-pointer ${
                      activeSection === 'wallet'
                        ? 'bg-[#F8B018] text-gray-950 font-bold shadow-xs'
                        : 'text-gray-700 hover:bg-gray-50 font-medium'
                    }`}
                  >
                    <Wallet size={17} />
                    <span>{isMr ? 'वॉलेट व व्यवहार' : 'Wallet & Transactions'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveSection('passengers')}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all cursor-pointer ${
                      activeSection === 'passengers'
                        ? 'bg-[#F8B018] text-gray-950 font-bold shadow-xs'
                        : 'text-gray-700 hover:bg-gray-50 font-medium'
                    }`}
                  >
                    <Users size={17} />
                    <span>{isMr ? 'जतन केलेले प्रवासी' : 'Saved Passengers'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={openProfileSettings}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm transition-all cursor-pointer ${
                      activeSection === 'settings'
                        ? 'bg-[#F8B018] text-gray-950 font-bold shadow-xs'
                        : 'text-gray-700 hover:bg-gray-50 font-medium'
                    }`}
                  >
                    <Settings size={17} />
                    <span>{isMr ? 'प्रोफाइल सेटिंग' : 'Profile Settings'}</span>
                  </button>

                  <div className="border-t border-gray-100 my-2 pt-3">
                    <button
                      type="button"
                      onClick={handleLogout}
                      data-testid="account-logout-button"
                      style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
                      className="w-full h-11 flex items-center justify-center gap-2 px-4 rounded-xl text-sm font-bold text-white bg-red-600 hover:bg-red-700 active:scale-[0.98] shadow-md shadow-red-600/20 border border-red-700/80 transition-all cursor-pointer"
                    >
                      <LogOut size={16} />
                      <span>{isMr ? 'लॉगआउट करा' : 'Logout'}</span>
                    </button>
                  </div>
                </div>
              </aside>

              {/* RIGHT CONTENT STACK */}
              <div className="md:col-span-8 lg:col-span-9 space-y-5">
                {/* ---------------------------------------------------------- */}
                {/* TAB 1: ACCOUNT OVERVIEW (DEFAULT)                         */}
                {/* ---------------------------------------------------------- */}
                {activeSection === 'overview' && (
                  <>
                    {/* 1. User Greeting & Edit Profile Card */}
                    <section className="profile-card !p-4 sm:!p-5 md:!p-6 bg-white border border-gray-200/90 shadow-sm rounded-2xl">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#FEF3C7] text-gray-950 font-black text-xl sm:text-2xl flex items-center justify-center shrink-0 border border-amber-200/80 shadow-2xs">
                            {displayInitials}
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-medium text-gray-500 block">
                              Hello,
                            </span>
                            <strong className="block text-lg sm:text-xl text-gray-900 font-extrabold truncate">
                              {displayFullName}
                            </strong>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5 text-xs sm:text-sm text-gray-600 font-medium">
                              <span>{displayMobile}</span>
                              <span className="sr-only">Personal Profile</span>
                              {profile?.email && (
                                <span className="text-gray-400 text-xs truncate max-w-[210px]">
                                  · {profile.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 self-start sm:self-center">
                          <button
                            type="button"
                            onClick={openProfileSettings}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 bg-white hover:bg-gray-50 hover:border-gray-300 text-xs sm:text-sm font-semibold text-gray-800 shadow-2xs transition-all cursor-pointer"
                          >
                            <Pencil size={14} className="text-gray-600" />
                            <span>Edit Profile</span>
                          </button>
                        </div>
                      </div>
                    </section>

                    {/* 2. 3-Metric Quick Summary Strip (NO Reward Points) */}
                    <section className="bg-white border border-gray-200/90 shadow-sm rounded-2xl p-3.5 sm:p-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        {/* Total Bookings */}
                        <div className="rounded-xl bg-[#FAF5FF] border border-purple-100/80 p-3.5 sm:p-4 flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-purple-100/80 text-purple-700 flex items-center justify-center shrink-0">
                            <Ticket size={20} />
                          </div>
                          <div>
                            <span className="text-xs font-medium text-gray-600 block">
                              Total Bookings
                            </span>
                            <strong className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-tight block mt-0.5">
                              {loadingBookings ? '...' : bookings.length}
                            </strong>
                          </div>
                        </div>

                        {/* Upcoming Trips */}
                        <div className="rounded-xl bg-[#FFFBEB] border border-amber-100/80 p-3.5 sm:p-4 flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-amber-100/90 text-amber-600 flex items-center justify-center shrink-0">
                            <Calendar size={20} />
                          </div>
                          <div>
                            <span className="text-xs font-medium text-gray-600 block">
                              Upcoming Trips
                            </span>
                            <strong className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-tight block mt-0.5">
                              {loadingBookings ? '...' : upcomingBookings.length}
                            </strong>
                          </div>
                        </div>

                        {/* Wallet Balance */}
                        <div className="rounded-xl bg-[#FAF5FF] border border-purple-100/80 p-3.5 sm:p-4 flex items-center gap-3.5">
                          <div className="w-11 h-11 rounded-xl bg-purple-100/80 text-purple-700 flex items-center justify-center shrink-0">
                            <Wallet size={20} />
                          </div>
                          <div>
                            <span className="text-xs font-medium text-gray-600 block">
                              Wallet Balance
                            </span>
                            <strong className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-tight block mt-0.5">
                              {loadingWallet ? '...' : wallet ? wallet.availableDisplay : '₹0.00'}
                            </strong>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 3. Upcoming Journey Card */}
                    <section className="bg-white border border-gray-200/90 shadow-sm rounded-2xl p-4 sm:p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Calendar size={18} className="text-[#F8B018]" />
                          <h2 className="text-sm sm:text-base font-bold text-gray-900 m-0">
                            Upcoming Journey
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSection('bookings')}
                          className="text-xs sm:text-sm font-bold text-[#B45309] hover:text-[#92400E] hover:underline flex items-center gap-1 cursor-pointer bg-transparent border-0"
                        >
                          <span>View All Bookings</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>

                      {loadingBookings ? (
                        <div className="py-8 text-center text-xs text-gray-500">
                          Loading your upcoming journeys...
                        </div>
                      ) : nextUpcomingTrip ? (
                        (() => {
                          const fromCity =
                            nextUpcomingTrip.route?.from ||
                            (String(nextUpcomingTrip.routeId || '').toUpperCase().startsWith('PUN') ? 'Pune' : 'Ahilyanagar')
                          const toCity =
                            nextUpcomingTrip.route?.to ||
                            (String(nextUpcomingTrip.routeId || '').toUpperCase().startsWith('PUN') ? 'Ahilyanagar' : 'Pune')
                          const depRaw =
                            nextUpcomingTrip.pickup?.pickupTime ||
                            nextUpcomingTrip.pickup?.time ||
                            nextUpcomingTrip.departureTime ||
                            '05:30'
                          const depClock = format12hClock(depRaw)
                          const arrClock = nextUpcomingTrip.arrivalTime
                            ? format12hClock(nextUpcomingTrip.arrivalTime)
                            : computeArrivalClock(depRaw)
                          const seatList = Array.isArray(nextUpcomingTrip.passengers)
                            ? nextUpcomingTrip.passengers
                                .map((p: any) => p.seat || p.seatId)
                                .filter(Boolean)
                            : []
                          const paxCount = Array.isArray(nextUpcomingTrip.passengers)
                            ? nextUpcomingTrip.passengers.length
                            : 1
                          return (
                            <div className="border border-gray-200/90 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white">
                              {/* Route & Passenger Info */}
                              <div className="space-y-2 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] px-2.5 py-0.5 rounded-full border border-amber-200/80">
                                    <BusFront size={12} />
                                    {nextUpcomingTrip.ticketNo}
                                  </span>
                                  <span className="inline-flex items-center text-[11px] font-bold bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full border border-emerald-200/80">
                                    Confirmed
                                  </span>
                                </div>

                                <div className="text-base sm:text-lg font-extrabold text-gray-900 flex items-center gap-2">
                                  <span>{fromCity}</span>
                                  <ArrowRight size={15} className="text-gray-400" />
                                  <span>{toCity}</span>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
                                  <span className="flex items-center gap-1">
                                    <Calendar size={13} className="text-gray-400" />
                                    {formatAccountJourneyDate(nextUpcomingTrip.travelDate)}
                                  </span>
                                  <span className="flex items-center gap-1">
                                    <Users size={13} className="text-gray-400" />
                                    {paxCount} Passenger{paxCount > 1 ? 's' : ''}
                                  </span>
                                  {seatList.length > 0 && (
                                    <span className="flex items-center gap-1 font-semibold text-gray-800">
                                      <Armchair size={13} className="text-gray-400" />
                                      {seatList.join(', ')}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Departure / Arrival Timeline */}
                              <div className="flex items-center gap-2.5 sm:gap-4 lg:border-l lg:border-gray-100 lg:pl-5">
                                <div className="text-center bg-gray-50 border border-gray-100 rounded-xl px-3 py-2">
                                  <span className="text-[10px] text-gray-500 flex items-center justify-center gap-1">
                                    <Clock size={10} /> Departure
                                  </span>
                                  <strong className="text-sm font-extrabold text-gray-900 block mt-0.5">
                                    {depClock}
                                  </strong>
                                </div>

                                <div className="flex items-center gap-1.5 text-gray-400">
                                  <span className="w-2 h-2 rounded-full border-2 border-[#F8B018]" />
                                  <span className="text-[11px] font-bold bg-[#FAF5FF] text-gray-700 px-2 py-0.5 rounded-full border border-purple-100">
                                    3h 15m
                                  </span>
                                  <span className="w-2 h-2 rounded-full border-2 border-[#F8B018]" />
                                </div>

                                <div className="text-center bg-gray-50 border border-gray-100 rounded-xl px-3 py-2">
                                  <span className="text-[10px] text-gray-500 flex items-center justify-center gap-1">
                                    <Clock size={10} /> Arrival
                                  </span>
                                  <strong className="text-sm font-extrabold text-gray-900 block mt-0.5">
                                    {arrClock}
                                  </strong>
                                </div>
                              </div>

                              {/* Ticket Actions */}
                              <div className="flex sm:flex-row lg:flex-col gap-2 shrink-0">
                                <Link
                                  href={`/ticket/${nextUpcomingTrip.ticketNo}`}
                                  className="h-[44px] px-4 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-colors"
                                >
                                  <Ticket size={14} />
                                  <span>View Ticket</span>
                                </Link>
                                <CancelBookingButton
                                  size="sm"
                                  href={`/ticket/${nextUpcomingTrip.ticketNo}/cancel`}
                                />
                              </div>
                            </div>
                          )
                        })()
                      ) : (
                        <div className="border border-dashed border-gray-200 rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50/50">
                          <div className="text-center sm:text-left">
                            <p className="text-sm font-bold text-gray-800 m-0">
                              No upcoming journeys scheduled
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              Book a seat along our daily Ahilyanagar ⇄ Pune corridor at flat ₹200.
                            </p>
                          </div>
                          <Link
                            href="/availability"
                            className="px-4 py-2.5 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-bold text-xs flex items-center gap-1.5 shadow-xs whitespace-nowrap"
                          >
                            <BusFront size={14} />
                            <span>Book a Seat &rarr;</span>
                          </Link>
                        </div>
                      )}
                    </section>

                    {/* 4. Quick Saved Travellers + Uday Travels Wallet Strip */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      {/* Saved Travellers Directory */}
                      <section className="lg:col-span-7 profile-card !p-4 sm:!p-5 bg-white border border-gray-200/90 shadow-sm rounded-2xl">
                        <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Users size={18} className="text-[#F8B018] shrink-0" />
                            <h2 className="text-sm sm:text-base font-bold text-gray-900 m-0 truncate">
                              Saved Travellers{' '}
                              <span className="text-gray-500 font-mono text-xs font-normal">
                                ({savedPassengers.length})
                              </span>
                            </h2>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAddPassenger(true)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#92400E] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-amber-300/80 px-2.5 sm:px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
                          >
                            <Plus size={14} className="text-[#B45309]" />
                            <span>Add Co-Passenger</span>
                          </button>
                        </div>

                        <p className="text-xs text-gray-500 mb-1">
                          Travellers saved here are available for 1-click selection during booking.
                        </p>

                        {passengerNotice && (
                          <div className="pt-1">
                            <ThemedErrorBanner
                              variant={passengerNotice.type === 'success' ? 'success' : 'error'}
                              message={passengerNotice.message}
                              onDismiss={() => setPassengerNotice(null)}
                              compact
                            />
                          </div>
                        )}

                        <div className="space-y-2.5 pt-1">
                          {savedPassengers.length === 0 ? (
                            <div className="text-center py-6 px-4 bg-gray-50/60 rounded-xl border border-dashed border-gray-200">
                              <Users size={24} className="mx-auto text-gray-400 mb-2" />
                              <p className="text-xs text-gray-600 font-medium">No saved co-passengers yet.</p>
                              <p className="text-[11px] text-gray-400 mt-0.5">
                                Click &quot;Add Co-Passenger&quot; to save frequent travellers.
                              </p>
                            </div>
                          ) : (
                            savedPassengers.map((pass) => {
                              const isFemale =
                                pass.gender?.toLowerCase() === 'woman' ||
                                pass.gender?.toLowerCase() === 'female'
                              return (
                                <div
                                  key={pass.id}
                                  className="flex items-center justify-between p-3.5 border border-gray-200 rounded-xl bg-gray-50/70 hover:bg-white hover:border-amber-300/60 hover:shadow-2xs transition-all"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span
                                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                        isFemale
                                          ? 'bg-pink-100 text-pink-700'
                                          : 'bg-blue-100 text-blue-700'
                                      }`}
                                    >
                                      {isFemale ? '♀' : '♂'}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <strong className="text-sm text-gray-900 truncate">
                                          {pass.name}
                                        </strong>
                                        {pass.isSelf && (
                                          <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-semibold shrink-0">
                                            Self
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-xs text-gray-500 block truncate">
                                        {pass.age} years · {isFemale ? 'Female' : 'Male'}
                                      </span>
                                    </div>
                                  </div>

                                  {!pass.isSelf && (
                                    <button
                                      type="button"
                                      onClick={() => setPassengerToDelete(pass)}
                                      className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                                      title="Delete passenger"
                                      aria-label={`Delete ${pass.name}`}
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  )}
                                </div>
                              )
                            })
                          )}
                        </div>

                        {showAddPassenger && (
                          <form
                            onSubmit={handleAddPassenger}
                            className="mt-3 p-4 border border-amber-200 bg-amber-50/60 rounded-xl space-y-3.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
                              <strong className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                                Add New Co-Passenger
                              </strong>
                              <button
                                type="button"
                                onClick={() => setShowAddPassenger(false)}
                                className="text-xs text-gray-500 hover:text-gray-800 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="sm:col-span-2">
                                <label className="account-label">Full Name</label>
                                <input
                                  type="text"
                                  value={newPassName}
                                  onChange={(e) => setNewPassName(formatTitleCaseWhileTyping(e.target.value))}
                                  onBlur={() => setNewPassName(formatTitleCaseClean(newPassName))}
                                  placeholder="As per ID proof"
                                  required
                                />
                              </div>
                              <div>
                                <label className="account-label">Age</label>
                                <input
                                  type="number"
                                  min={1}
                                  max={120}
                                  value={newPassAge}
                                  onChange={(e) => setNewPassAge(e.target.value)}
                                  required
                                />
                              </div>
                              <div>
                                <label className="account-label">Gender</label>
                                <ThemedDropdown
                                  id="newPassGender"
                                  value={newPassGender}
                                  onChange={(val) => setNewPassGender(val as 'Male' | 'Female')}
                                  placeholder="Select"
                                  required
                                  icon={null}
                                  options={[
                                    { value: 'Male', label: 'Male' },
                                    { value: 'Female', label: 'Female' },
                                  ]}
                                />
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="submit"
                                disabled={savingPass}
                                className="account-primary text-xs py-2.5 !min-h-[40px] flex-1 cursor-pointer"
                              >
                                {savingPass ? 'Saving...' : 'Save Passenger'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowAddPassenger(false)}
                                className="px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-300 transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}
                      </section>

                      {/* Uday Travels In-Wallet Amount Card */}
                      <section className="lg:col-span-5 profile-card !p-4 sm:!p-5 border border-amber-200/90 bg-gradient-to-br from-[#FFFDF5] via-[#FEF3C7]/40 to-white shadow-sm overflow-hidden !gap-3 rounded-2xl">
                        <div className="flex items-center justify-between gap-2 border-b border-amber-100/80 pb-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-[#F8B018] to-[#F59E0B] flex items-center justify-center text-white shadow-xs shrink-0">
                              <Wallet size={15} />
                            </div>
                            <span className="text-xs font-bold uppercase tracking-wider text-[#92400E] truncate">
                              Uday Travels Wallet
                            </span>
                          </div>
                          <span className="inline-flex items-center text-[10px] font-extrabold uppercase tracking-wide text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded-full border border-amber-300/80 whitespace-nowrap shrink-0">
                            Remaining Balance
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between pt-0.5">
                          <div>
                            <span className="text-[11px] text-gray-500 font-medium block">
                              Available in Wallet
                            </span>
                            <div className="text-2xl font-black text-gray-900 font-mono tracking-tight mt-0.5">
                              {loadingWallet ? '...' : wallet ? wallet.availableDisplay : '₹0.00'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => fetchWallet()}
                            disabled={loadingWallet}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
                            title="Refresh wallet balance"
                            aria-label="Refresh wallet balance"
                          >
                            <RefreshCw size={12} className={loadingWallet ? 'animate-spin' : ''} />
                            <span>Refresh</span>
                          </button>
                        </div>

                        {wallet && wallet.balancePaise !== wallet.availablePaise && (
                          <div className="text-xs text-amber-800 bg-amber-100/60 rounded-lg px-2.5 py-1.5 flex items-center justify-between border border-amber-200/60">
                            <span>
                              Total Balance: <strong>{wallet.balanceDisplay}</strong>
                            </span>
                            <span className="text-gray-500 text-[10px]">Active Seat Hold</span>
                          </div>
                        )}

                        <div className="pt-2.5 border-t border-amber-100/80 flex items-center justify-between gap-2 text-xs text-gray-600">
                          <p className="text-[11px] text-gray-500 m-0 leading-tight">
                            Automatically applies toward your next bus booking.
                          </p>
                          <Link
                            href="/availability"
                            className="text-xs font-bold text-[#B45309] hover:text-[#92400E] hover:underline flex items-center gap-0.5 whitespace-nowrap ml-2 shrink-0"
                          >
                            Book Bus &rarr;
                          </Link>
                        </div>
                      </section>
                    </div>
                  </>
                )}

                {/* ---------------------------------------------------------- */}
                {/* TAB 2: MY BOOKINGS                                         */}
                {/* ---------------------------------------------------------- */}
                {activeSection === 'bookings' && (
                  <section className="bg-white border border-gray-200/90 shadow-sm rounded-2xl p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                      <div className="flex items-center gap-2">
                        <Ticket size={18} className="text-[#F8B018]" />
                        <h2 className="text-base font-bold text-gray-900 m-0">
                          My Bookings ({bookings.length})
                        </h2>
                      </div>
                      <Link
                        href="/bookings"
                        className="text-xs font-bold text-[#B45309] hover:underline flex items-center gap-1"
                      >
                        <span>Full Bookings History</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>

                    {loadingBookings ? (
                      <div className="py-10 text-center text-xs text-gray-500">
                        Loading bookings...
                      </div>
                    ) : bookings.length === 0 ? (
                      <EmptyBookingsState />
                    ) : (
                      <div className="space-y-4">
                        {bookings.map((b) => {
                          const cancelled = isTicketCancelledStatus(b)
                          const canCancelTicket =
                            !cancelled && (!b.travelDate || String(b.travelDate) >= todayStr)
                          const fromCity =
                            b.route?.from ||
                            (String(b.routeId || '').toUpperCase().startsWith('PUN') ? 'Pune' : 'Ahilyanagar')
                          const toCity =
                            b.route?.to ||
                            (String(b.routeId || '').toUpperCase().startsWith('PUN') ? 'Ahilyanagar' : 'Pune')
                          const depRaw = b.pickup?.pickupTime || b.pickup?.time || b.departureTime || '05:30'
                          const seatList = Array.isArray(b.passengers)
                            ? b.passengers.map((p: any) => p.seat || p.seatId).filter(Boolean)
                            : []
                          return (
                            <article
                              key={b.ticketNo}
                              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm space-y-3"
                            >
                              {/* Top Row: PNR + Status + Corner 3-Dot Menu */}
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <span className="text-xs font-mono font-bold text-gray-800">
                                    {b.ticketNo}
                                  </span>
                                  <span
                                    className={`text-[11px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full ${
                                      cancelled
                                        ? 'bg-rose-50 text-rose-700'
                                        : 'bg-emerald-50 text-emerald-700'
                                    }`}
                                  >
                                    {cancelled ? 'Cancelled' : 'Confirmed'}
                                  </span>
                                </div>

                                <BookingOptionsMenu
                                  ticketNo={b.ticketNo}
                                  canCancel={canCancelTicket}
                                  cancelHref={`/ticket/${b.ticketNo}/cancel`}
                                />
                              </div>

                              {/* Essential Route & Summary Line */}
                              <div className="space-y-1">
                                <div className="text-base font-extrabold text-gray-950 flex items-center gap-2">
                                  <span>{fromCity}</span>
                                  <span className="text-[#D97706]">&rarr;</span>
                                  <span>{toCity}</span>
                                </div>
                                <div className="text-xs text-gray-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span>{formatAccountJourneyDate(b.travelDate)}</span>
                                  <span className="text-gray-300">&bull;</span>
                                  <span className="font-mono font-semibold text-gray-800">
                                    {format12hClock(depRaw)}
                                  </span>
                                  {seatList.length > 0 && (
                                    <>
                                      <span className="text-gray-300">&bull;</span>
                                      <span>Seats: {seatList.join(', ')}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {/* Clean Action */}
                              <div className="pt-1">
                                <Link
                                  href={`/ticket/${b.ticketNo}`}
                                  className="inline-flex items-center justify-center gap-1.5 h-[40px] px-5 rounded-xl bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-bold text-xs shadow-2xs transition-colors"
                                >
                                  <span>View Ticket</span>
                                  <ArrowRight size={14} />
                                </Link>
                              </div>
                            </article>
                          )
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* ---------------------------------------------------------- */}
                {/* TAB 3: WALLET & TRANSACTIONS                               */}
                {/* ---------------------------------------------------------- */}
                {activeSection === 'wallet' && (
                  <div className="space-y-5">
                    <section className="profile-card !p-5 border border-amber-200/90 bg-gradient-to-br from-[#FFFDF5] via-[#FEF3C7]/40 to-white shadow-sm rounded-2xl space-y-3">
                      <div className="flex items-center justify-between gap-2 border-b border-amber-100/80 pb-2.5">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-[#F8B018] text-gray-950 flex items-center justify-center">
                            <Wallet size={16} />
                          </div>
                          <div>
                            <h2 className="text-sm font-bold text-gray-900 m-0">
                              Uday Travels Wallet
                            </h2>
                            <span className="text-[11px] text-gray-500">
                              Remaining Balance · Instant refund credits
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => fetchWallet()}
                          disabled={loadingWallet}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg cursor-pointer"
                        >
                          <RefreshCw size={12} className={loadingWallet ? 'animate-spin' : ''} />
                          <span>Refresh</span>
                        </button>
                      </div>

                      <div className="text-3xl font-black text-gray-900 font-mono tracking-tight">
                        {loadingWallet ? '...' : wallet ? wallet.availableDisplay : '₹0.00'}
                      </div>
                      <p className="text-xs text-gray-600 m-0">
                        Automatically applies toward your next bus booking with zero expiry.
                      </p>
                    </section>

                    <section className="bg-white border border-gray-200/90 shadow-sm rounded-2xl p-4 sm:p-5 space-y-3">
                      <h3 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2.5 m-0">
                        Wallet Transactions
                      </h3>
                      {walletTransactions.length === 0 ? (
                        <p className="text-xs text-gray-500 py-6 text-center m-0">
                          No wallet transactions recorded yet. Cancellations and wallet payments will appear here.
                        </p>
                      ) : (
                        <div className="divide-y divide-gray-100">
                          {walletTransactions.map((tx: any) => {
                            const isCredit = Number(tx.amountPaise) >= 0
                            const amountRupees = (Math.abs(Number(tx.amountPaise) || 0) / 100).toFixed(2)
                            return (
                              <div
                                key={tx.entryId}
                                className="py-3 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <strong className="text-xs sm:text-sm text-gray-900 block truncate">
                                    {tx.description || tx.type}
                                  </strong>
                                  <span className="text-[11px] text-gray-500 block">
                                    Ref: {tx.referenceId || '—'} ·{' '}
                                    {tx.createdAt
                                      ? new Date(tx.createdAt).toLocaleDateString('en-IN', {
                                          day: '2-digit',
                                          month: 'short',
                                          year: 'numeric',
                                        })
                                      : ''}
                                  </span>
                                </div>
                                <span
                                  className={`text-sm font-mono font-bold shrink-0 ${
                                    isCredit ? 'text-emerald-600' : 'text-rose-600'
                                  }`}
                                >
                                  {isCredit ? '+' : '-'}₹{amountRupees}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                )}

                {/* ---------------------------------------------------------- */}
                {/* TAB 4: SAVED PASSENGERS                                    */}
                {/* ---------------------------------------------------------- */}
                {activeSection === 'passengers' && (
                  <section className="profile-card !p-4 sm:!p-6 bg-white border border-gray-200/90 shadow-sm rounded-2xl">
                    <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Users size={18} className="text-[#F8B018] shrink-0" />
                        <h2 className="text-base font-bold text-gray-900 m-0 truncate">
                          Saved Travellers{' '}
                          <span className="text-gray-500 font-mono text-xs font-normal">
                            ({savedPassengers.length})
                          </span>
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddPassenger(true)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#92400E] bg-[#FEF3C7] hover:bg-[#FDE68A] border border-amber-300/80 px-3 py-1.5 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
                      >
                        <Plus size={14} className="text-[#B45309]" />
                        <span>Add Co-Passenger</span>
                      </button>
                    </div>

                    <p className="text-xs text-gray-500 mb-2">
                      Manage co-passengers saved to your account for instant 1-click booking.
                    </p>

                    {passengerNotice && (
                      <div className="pt-1 mb-2">
                        <ThemedErrorBanner
                          variant={passengerNotice.type === 'success' ? 'success' : 'error'}
                          message={passengerNotice.message}
                          onDismiss={() => setPassengerNotice(null)}
                          compact
                        />
                      </div>
                    )}

                    <div className="space-y-2.5 pt-1">
                      {savedPassengers.length === 0 ? (
                        <div className="text-center py-8 px-4 bg-gray-50/60 rounded-xl border border-dashed border-gray-200">
                          <Users size={24} className="mx-auto text-gray-400 mb-2" />
                          <p className="text-xs text-gray-600 font-medium">No saved co-passengers yet.</p>
                          <p className="text-[11px] text-gray-400 mt-0.5">
                            Click &quot;Add Co-Passenger&quot; to save frequent travellers.
                          </p>
                        </div>
                      ) : (
                        savedPassengers.map((pass) => {
                          const isFemale =
                            pass.gender?.toLowerCase() === 'woman' ||
                            pass.gender?.toLowerCase() === 'female'
                          return (
                            <div
                              key={pass.id}
                              className="flex items-center justify-between p-3.5 border border-gray-200 rounded-xl bg-gray-50/70 hover:bg-white hover:border-amber-300/60 transition-all"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isFemale
                                      ? 'bg-pink-100 text-pink-700'
                                      : 'bg-blue-100 text-blue-700'
                                  }`}
                                >
                                  {isFemale ? '♀' : '♂'}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <strong className="text-sm text-gray-900 truncate">{pass.name}</strong>
                                    {pass.isSelf && (
                                      <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-semibold shrink-0">
                                        Self
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-xs text-gray-500 block truncate">
                                    {pass.age} years · {isFemale ? 'Female' : 'Male'}
                                  </span>
                                </div>
                              </div>

                              {!pass.isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setPassengerToDelete(pass)}
                                  className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                                  title="Delete passenger"
                                  aria-label={`Delete ${pass.name}`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          )
                        })
                      )}
                    </div>

                    {showAddPassenger && (
                      <form
                        onSubmit={handleAddPassenger}
                        className="mt-4 p-4 border border-amber-200 bg-amber-50/60 rounded-xl space-y-3.5 shadow-2xs"
                      >
                        <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
                          <strong className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                            Add New Co-Passenger
                          </strong>
                          <button
                            type="button"
                            onClick={() => setShowAddPassenger(false)}
                            className="text-xs text-gray-500 hover:text-gray-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="sm:col-span-2">
                            <label className="account-label">Full Name</label>
                            <input
                              type="text"
                              value={newPassName}
                              onChange={(e) => setNewPassName(formatTitleCaseWhileTyping(e.target.value))}
                              onBlur={() => setNewPassName(formatTitleCaseClean(newPassName))}
                              placeholder="As per ID proof"
                              required
                            />
                          </div>
                          <div>
                            <label className="account-label">Age</label>
                            <input
                              type="number"
                              min={1}
                              max={120}
                              value={newPassAge}
                              onChange={(e) => setNewPassAge(e.target.value)}
                              required
                            />
                          </div>
                          <div>
                            <label className="account-label">Gender</label>
                            <ThemedDropdown
                              id="newPassGenderTab"
                              value={newPassGender}
                              onChange={(val) => setNewPassGender(val as 'Male' | 'Female')}
                              placeholder="Select"
                              required
                              icon={null}
                              options={[
                                { value: 'Male', label: 'Male' },
                                { value: 'Female', label: 'Female' },
                              ]}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="submit"
                            disabled={savingPass}
                            className="account-primary text-xs py-2.5 !min-h-[40px] flex-1 cursor-pointer"
                          >
                            {savingPass ? 'Saving...' : 'Save Passenger'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddPassenger(false)}
                            className="px-4 py-2.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-300 transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </section>
                )}

                {/* ---------------------------------------------------------- */}
                {/* TAB 5: PERSONAL INFORMATION (EDITABLE WINDOW)              */}
                {/* ---------------------------------------------------------- */}
                {activeSection === 'settings' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg sm:text-xl font-black text-gray-950 m-0">
                        Personal information
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveSection('overview')}
                        className="text-xs font-bold text-gray-600 hover:text-gray-950 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition-colors cursor-pointer"
                      >
                        Back to Overview
                      </button>
                    </div>

                    <section className="bg-white border border-amber-100/90 shadow-sm rounded-3xl p-5 sm:p-7 space-y-6">
                      {profileNotice && (
                        <ThemedErrorBanner
                          variant={profileNotice.type === 'success' ? 'success' : 'error'}
                          message={profileNotice.message}
                          onDismiss={() => setProfileNotice(null)}
                          compact
                        />
                      )}

                      <form onSubmit={handleSaveProfile} className="space-y-6">
                        {/* Personal details block */}
                        <div className="space-y-4">
                          <h3 className="text-base sm:text-lg font-extrabold text-gray-950 m-0">
                            Personal details
                          </h3>

                          {/* Name Floating Label Box */}
                          <div className="rounded-2xl border border-gray-800/80 focus-within:border-[#F8B018] focus-within:ring-2 focus-within:ring-[#F8B018]/20 px-4 py-2.5 bg-white transition-all">
                            <label
                              htmlFor="personal-info-name"
                              className="block text-[11px] font-medium text-gray-500 mb-0.5"
                            >
                              Name
                            </label>
                            <input
                              id="personal-info-name"
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(formatTitleCaseWhileTyping(e.target.value))}
                              onBlur={() => setEditName(formatTitleCaseClean(editName))}
                              placeholder="Enter your name"
                              required
                              className="personal-info-input w-full bg-transparent border-0 outline-none text-sm sm:text-base font-bold text-gray-950 p-0 focus:ring-0"
                            />
                          </div>

                          {/* Date of Birth Floating Label Box */}
                          <div className="rounded-2xl border border-gray-800/80 focus-within:border-[#F8B018] focus-within:ring-2 focus-within:ring-[#F8B018]/20 px-4 py-2.5 bg-white transition-all">
                            <label
                              htmlFor="personal-info-dob"
                              className="block text-[11px] font-medium text-gray-500 mb-0.5"
                            >
                              Date of birth
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                id="personal-info-dob"
                                type="date"
                                value={editDob}
                                max={todayIST()}
                                onChange={(e) => {
                                  const nextDob = e.target.value
                                  setEditDob(nextDob)
                                  const computedAge = deriveAgeFromDob(nextDob)
                                  if (computedAge !== null) setEditAge(String(computedAge))
                                }}
                                className="personal-info-input w-full bg-transparent border-0 outline-none text-sm sm:text-base font-bold text-gray-950 p-0 focus:ring-0"
                              />
                            </div>
                          </div>

                          {/* Gender Radio Pills */}
                          <div className="space-y-2">
                            <span className="block text-[11px] font-bold text-gray-500">
                              Gender
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {(['Male', 'Female'] as const).map((g) => {
                                const selected = editGender === g
                                return (
                                  <button
                                    key={g}
                                    type="button"
                                    onClick={() => setEditGender(g)}
                                    aria-pressed={selected}
                                    className={`w-full rounded-2xl px-4 py-3 flex items-center justify-between text-sm font-semibold transition-all cursor-pointer ${
                                      selected
                                        ? 'border border-gray-900 bg-white text-gray-950 shadow-2xs'
                                        : 'border border-amber-100 bg-amber-50/20 text-gray-700 hover:border-amber-200 hover:bg-white'
                                    }`}
                                  >
                                    <span>{g}</span>
                                    <span
                                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${
                                        selected ? 'border-[#F59E0B]' : 'border-gray-400'
                                      }`}
                                    >
                                      {selected && (
                                        <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                                      )}
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        </div>

                        <hr className="border-amber-100/80" />

                        {/* Contact details block */}
                        <div className="space-y-3.5">
                          <h3 className="text-base sm:text-lg font-extrabold text-gray-950 m-0">
                            Contact details
                          </h3>

                          <div>
                            <div className="rounded-2xl border border-gray-800/80 focus-within:border-[#F8B018] focus-within:ring-2 focus-within:ring-[#F8B018]/20 px-4 py-2.5 bg-white transition-all relative">
                              <label
                                htmlFor="personal-info-state"
                                className="block text-[11px] font-medium text-gray-500 mb-0.5"
                              >
                                State of residence
                              </label>
                              <select
                                id="personal-info-state"
                                value={editState}
                                onChange={(e) => setEditState(e.target.value)}
                                className="personal-info-input w-full bg-transparent border-0 outline-none text-sm sm:text-base font-bold text-gray-950 p-0 focus:ring-0 cursor-pointer"
                              >
                                <option value="">Select state</option>
                                {INDIAN_STATES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <p className="text-xs text-gray-500 mt-1.5 mb-0 pl-1">
                              Required for GST tax invoicing
                            </p>
                          </div>

                          {/* Warm Cream Mobile Card */}
                          <div className="rounded-2xl bg-[#F5EFE2] px-4 py-3 grid grid-cols-[auto_1fr] gap-5 items-center">
                            <div>
                              <span className="block text-[11px] font-medium text-gray-500">
                                Country code
                              </span>
                              <span className="text-sm font-bold text-gray-900">+91 (IND)</span>
                            </div>
                            <div>
                              <span className="block text-[11px] font-medium text-gray-500">
                                Mobile number
                              </span>
                              <span className="text-sm font-bold text-gray-900 font-mono">
                                {displayMobile || 'Not linked'}
                              </span>
                            </div>
                          </div>

                          {/* Warm Cream Email Card */}
                          <div className="rounded-2xl bg-[#F5EFE2] px-4 py-3">
                            <label
                              htmlFor="personal-info-email"
                              className="block text-[11px] font-medium text-gray-500 mb-0.5"
                            >
                              Email
                            </label>
                            <input
                              id="personal-info-email"
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="personal-info-input w-full bg-transparent border-0 outline-none text-sm font-bold text-gray-900 placeholder:text-gray-400 p-0 focus:ring-0"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={savingProfile}
                          className="w-full h-12 rounded-full bg-[#F8B018] hover:bg-[#e5a212] text-gray-950 font-extrabold text-sm sm:text-base shadow-sm transition-all cursor-pointer disabled:opacity-60"
                        >
                          {savingProfile ? 'Saving changes...' : 'Save changes'}
                        </button>
                      </form>
                    </section>
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Priority Downside Dock for Mobile */}
            <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200 py-3 px-4 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] md:hidden">
              <div className="max-w-[460px] mx-auto flex items-center gap-2.5">
                <Link
                  href="/availability"
                  data-testid="sticky-account-book-now"
                  className="flex-1 min-h-[48px] bg-[#F8B018] hover:bg-[#E09E14] text-gray-950 font-black text-sm rounded-xl flex items-center justify-center gap-2 shadow-md shadow-[#F8B018]/30 transition-transform active:scale-[0.99] border border-[#E09E14]/40"
                >
                  <BusFront size={19} />
                  <span>Book Now</span>
                  <ArrowRight size={17} />
                </Link>
                <Link
                  href="/bookings"
                  className="w-12 h-12 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-800 transition-colors shrink-0"
                  title="View My Bookings"
                  aria-label="View My Bookings"
                >
                  <Ticket size={20} />
                </Link>
              </div>
            </div>
          </>
        )}

        {/* LOGGED OUT: TABBED LOGIN / CREATE ACCOUNT FORM */}
        {!loadingAuth && !currentUser && (
          <div className="w-full max-w-[460px] md:max-w-none mx-auto md:grid md:grid-cols-12 md:gap-8 lg:gap-12 items-center">
            {/* Left side on laptop/desktop: Large Account Illustration spanning left half cleanly */}
            <div className="hidden md:flex md:col-span-6 lg:col-span-6 md:sticky md:top-24 items-center justify-center">
              <img
                src="/images/account-hero-illustration.png"
                alt="Uday Travels Account Features"
                style={{
                  WebkitMaskImage:
                    'radial-gradient(ellipse 84% 82% at 50% 48%, #000000 62%, transparent 98%)',
                  maskImage:
                    'radial-gradient(ellipse 84% 82% at 50% 48%, #000000 62%, transparent 98%)',
                }}
                className="w-full h-auto max-h-[680px] object-contain mix-blend-multiply select-none pointer-events-none"
              />
            </div>

            {/* Right side (Mobile: 100%, Laptop/Desktop: Full Right Half): Mode Tabs + Auth Form */}
            <div className={`w-full md:col-span-6 lg:col-span-6 ${nativeAppMode ? 'space-y-3' : 'space-y-3.5'}`}>
              {redirectUrl && (
                <div className="rounded-xl border border-[#F8B018]/40 bg-[#F8B018]/10 p-3 text-xs text-[#8c5900] flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 flex-shrink-0 text-[#F8B018]" />
                  <div>
                    <strong className="block text-gray-900 font-semibold mb-0.5">
                      {authMode === 'register' ? 'Create an account to continue' : 'Sign in to continue'}
                    </strong>
                    <span className="text-gray-700">
                      {authMode === 'register'
                        ? 'Create your account to view live bus availability and book your journey.'
                        : 'Sign in to view live bus availability and proceed with your journey.'}
                    </span>
                  </div>
                </div>
              )}

              {successMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-sm flex items-center gap-2">
                  <Check size={18} className="text-emerald-600" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* Mode Tabs Card */}
              <div className="bg-white rounded-xl border border-stone-200 p-1 flex h-11 items-stretch">
                <button
                  type="button"
                  onClick={() => handleSwitchTab('register')}
                  className={`flex-1 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer border-0 ${
                    authMode === 'register'
                      ? 'bg-[#F8B018] text-gray-950'
                      : 'bg-transparent text-stone-600 hover:text-gray-950'
                  }`}
                >
                  {isMr ? 'नवीन खाते' : 'Create Account'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchTab('login')}
                  className={`flex-1 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer border-0 ${
                    authMode === 'login'
                      ? 'bg-[#F8B018] text-gray-950'
                      : 'bg-transparent text-stone-600 hover:text-gray-950'
                  }`}
                >
                  {isMr ? 'लॉगिन' : 'Log In'}
                </button>
              </div>

              {/* Theme-matched Error Banner for Auth / Validation Issues */}
              {(authError || errorMessage) && (
                <div>
                  <ThemedErrorBanner
                    title={authError?.title || (isMr ? 'सूचना' : 'Notice')}
                    message={authError?.message || errorMessage}
                    suggestion={authError?.suggestion}
                    actionLabel={authError?.action?.label}
                    onAction={handleAuthAction}
                    onDismiss={() => {
                      setAuthError(null)
                      setErrorMessage('')
                    }}
                    variant={authError?.code === 'auth/email-already-in-use' ? 'warning' : 'error'}
                  />
                </div>
              )}

              {/* TAB 1: CREATE ACCOUNT FORM */}
              {authMode === 'register' && (
                <form onSubmit={handleRegister} noValidate className={nativeAppMode ? 'space-y-2.5' : 'space-y-3'}>
                  <section className={`profile-card ${nativeAppMode ? '!p-3.5 !gap-2.5' : ''}`}>
                    {!nativeAppMode && (
                      <div className="profile-card-title">
                        <div>
                          <UserRound size={18} />
                          <h2>{isMr ? 'प्रवाशाची माहिती' : 'Passenger details'}</h2>
                        </div>
                        <span>{isMr ? '* आवश्यक' : '* Required'}</span>
                      </div>
                    )}

                    <div className={nativeAppMode ? 'space-y-2.5' : 'space-y-3'}>
                      <div>
                        <label htmlFor="regName" className="account-label">
                          {isMr ? 'पूर्ण नाव' : 'Full name'} <i>*</i>
                        </label>
                        <input
                          id="regName"
                          value={regName}
                          onChange={(e) => setRegName(formatTitleCaseWhileTyping(e.target.value))}
                          onBlur={() => setRegName(formatTitleCaseClean(regName))}
                          placeholder={nativeAppMode ? '' : isMr ? 'ओळखपत्राप्रमाणे नाव' : 'As per ID proof'}
                          required
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="regGender" className="account-label">
                            {isMr ? 'लिंग' : 'Gender'} <i>*</i>
                          </label>
                          <ThemedDropdown
                            id="regGender"
                            value={regGender}
                            onChange={(val) => setRegGender(val as 'Male' | 'Female' | '')}
                            placeholder={isMr ? 'निवडा' : 'Select'}
                            required
                            icon={null}
                            options={[
                              { value: 'Male', label: isMr ? 'पुरुष' : 'Male' },
                              { value: 'Female', label: isMr ? 'महिला' : 'Female' },
                            ]}
                          />
                        </div>

                        <div>
                          <label htmlFor="regAge" className="account-label">
                            {isMr ? 'वय' : 'Age'} <i>*</i>
                          </label>
                          <input
                            id="regAge"
                            type="number"
                            min={18}
                            max={100}
                            value={regAge}
                            onChange={(e) => setRegAge(e.target.value)}
                            placeholder={nativeAppMode ? '' : isMr ? 'वय' : 'Age'}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="regMobile" className="account-label">
                          {isMr ? 'मोबाईल नंबर' : 'Mobile number'} <i>*</i>
                        </label>
                        <div className="phone-field">
                          <span>+91</span>
                          <input
                            id="regMobile"
                            autoComplete="tel"
                            inputMode="numeric"
                            maxLength={10}
                            value={regMobile}
                            onChange={(e) => setRegMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder={nativeAppMode ? '10-digit number' : '98XXXXXXXX'}
                            required
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="regEmail" className="account-label">
                          {isMr ? 'ईमेल पत्ता' : 'Email address'}{' '}
                          <span>{isMr ? '(ऐच्छिक)' : '(Optional)'}</span>
                        </label>
                        <input
                          id="regEmail"
                          type="email"
                          autoComplete="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder={nativeAppMode ? 'name@example.com' : 'you@example.com'}
                        />
                      </div>

                      <div>
                        <label htmlFor="regPassword" className="account-label">
                          {isMr ? 'पासवर्ड तयार करा' : 'Create password'} <i>*</i>
                        </label>
                        <div className="relative">
                          <input
                            id="regPassword"
                            type={showRegPassword ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder={isMr ? 'किमान ६ अक्षरे' : 'Min. 6 characters'}
                            style={{ paddingRight: '2.75rem' }}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowRegPassword((prev) => !prev)}
                            aria-label={showRegPassword ? (isMr ? 'पासवर्ड लपवा' : 'Hide password') : (isMr ? 'पासवर्ड पहा' : 'Show password')}
                            title={showRegPassword ? (isMr ? 'पासवर्ड लपवा' : 'Hide password') : (isMr ? 'पासवर्ड पहा' : 'Show password')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-200/70 transition-colors cursor-pointer bg-transparent border-0"
                          >
                            {showRegPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  <div className={`consent-card ${nativeAppMode ? '!p-3 !gap-2' : ''}`}>
                    <label>
                      <input
                        type="checkbox"
                        required
                        checked={regIdentityConsent}
                        onChange={(e) => setRegIdentityConsent(e.target.checked)}
                      />
                      <span>
                        {isMr ? 'माझे नाव आणि लिंग ओळखपत्राप्रमाणे बरोबर आहे.' : 'My name and gender match my ID proof.'} <b>*</b>
                      </span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        required
                        checked={regTermsConsent}
                        onChange={(e) => setRegTermsConsent(e.target.checked)}
                      />
                      <span>
                        {isMr ? (
                          <>
                            मला <a href="/policies" target="_blank" rel="noopener noreferrer">नियम</a> व <a href="/policies" target="_blank" rel="noopener noreferrer">तिकीट रद्द अटी</a> मान्य आहेत.
                          </>
                        ) : (
                          <>
                            I accept the <a href="/policies" target="_blank" rel="noopener noreferrer">Terms</a> and <a href="/policies" target="_blank" rel="noopener noreferrer">Cancellation Policy</a>.
                          </>
                        )}{' '}
                        <b>*</b>
                      </span>
                    </label>
                  </div>

                  <div className="space-y-2 pt-0.5">
                    <button type="submit" className="account-primary cursor-pointer" disabled={submitting}>
                      {submitting ? (
                        <>
                          <span className="spinner" /> {isMr ? 'खाते तयार होत आहे...' : 'Creating account...'}
                        </>
                      ) : (
                        <>
                          <LockKeyhole size={16} /> {isMr ? 'खाते तयार करा व पुढे जा' : 'Create account & Continue'}
                        </>
                      )}
                    </button>
                    <p className="text-center text-xs text-stone-500">
                      {isMr ? 'आधीच खाते आहे का?' : 'Already have an account?'}{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchTab('login')}
                        className="font-semibold text-[#B45309] hover:underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        {isMr ? 'येथे लॉगिन करा' : 'Log in here'}
                      </button>
                    </p>
                  </div>
                </form>
              )}

              {/* TAB 2: LOG IN FORM */}
              {authMode === 'login' && (
                <form onSubmit={handleLogin} noValidate className={nativeAppMode ? 'space-y-2.5' : 'space-y-3'}>
                  <section className={`profile-card ${nativeAppMode ? '!p-3.5 !gap-2.5' : ''}`}>
                    {!nativeAppMode && (
                      <div className="profile-card-title">
                        <div>
                          <LockKeyhole size={18} />
                          <h2>{isMr ? 'खात्यात लॉगिन करा' : 'Account Login'}</h2>
                        </div>
                        <span>{isMr ? 'नोंदणीकृत प्रवासी' : 'Returning Traveller'}</span>
                      </div>
                    )}

                    <div className={nativeAppMode ? 'space-y-2.5' : 'space-y-3'}>
                      <div>
                        <label htmlFor="loginIdentifier" className="account-label">
                          {isMr ? 'मोबाईल नंबर किंवा ईमेल' : 'Mobile number or email'} <i>*</i>
                        </label>
                        <input
                          id="loginIdentifier"
                          type="text"
                          autoComplete="username"
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder={nativeAppMode ? '10-digit mobile or email' : isMr ? '९८XXXXXXXX किंवा ईमेल' : '98XXXXXXXX or email'}
                          required
                        />
                      </div>

                      <div>
                        <label htmlFor="loginPassword" className="account-label">
                          {isMr ? 'पासवर्ड' : 'Password'} <i>*</i>
                        </label>
                        <div className="relative">
                          <input
                            id="loginPassword"
                            type={showLoginPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder={nativeAppMode ? '' : isMr ? 'तुमचा पासवर्ड लिहा' : 'Enter your password'}
                            style={{ paddingRight: '2.75rem' }}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((prev) => !prev)}
                            aria-label={showLoginPassword ? (isMr ? 'पासवर्ड लपवा' : 'Hide password') : (isMr ? 'पासवर्ड पहा' : 'Show password')}
                            title={showLoginPassword ? (isMr ? 'पासवर्ड लपवा' : 'Hide password') : (isMr ? 'पासवर्ड पहा' : 'Show password')}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-gray-200/70 transition-colors cursor-pointer bg-transparent border-0"
                          >
                            {showLoginPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  <div className="space-y-2 pt-0.5">
                    <button type="submit" className="account-primary cursor-pointer" disabled={submitting}>
                      {submitting ? (
                        <>
                          <span className="spinner" /> {isMr ? 'लॉगिन होत आहे...' : 'Signing in...'}
                        </>
                      ) : (
                        <>
                          <LockKeyhole size={16} /> {isMr ? 'माझ्या खात्यात लॉगिन करा' : 'Log in to My Account'}
                        </>
                      )}
                    </button>
                    <p className="text-center text-xs text-stone-500">
                      {isMr ? 'अजून खाते नाही का?' : "Don't have an account yet?"}{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchTab('register')}
                        className="font-semibold text-[#B45309] hover:underline cursor-pointer bg-transparent border-0 p-0"
                      >
                        {isMr ? 'येथे नवीन खाते तयार करा' : 'Create account here'}
                      </button>
                    </p>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {passengerToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 font-jakarta"
        >
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 sm:p-6 shadow-2xl border border-gray-100 text-center space-y-4 animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 size={24} />
            </div>
            <div className="space-y-1.5">
              <h3 id="delete-modal-title" className="text-base sm:text-lg font-bold text-gray-900">
                Delete Passenger?
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
                Are you sure you want to remove <strong className="text-gray-900 font-semibold">{passengerToDelete.name}</strong> from your saved travellers?
              </p>
              <div className="text-[11px] text-gray-500 bg-gray-50 rounded-lg py-1.5 px-2.5 inline-block border border-gray-100">
                {passengerToDelete.gender} · {passengerToDelete.age} years
              </div>
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isDeletingPassenger}
                onClick={() => setPassengerToDelete(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-gray-300 text-xs sm:text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingPassenger}
                onClick={confirmDeletePassenger}
                className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-red-600/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeletingPassenger ? (
                  <span className="spinner w-4 h-4 !border-white !border-t-transparent inline-block" />
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Drawer matching User's Mockup in Light Theme */}
      <NavDrawer
        open={sheet}
        onClose={() => setSheet(false)}
        currentUser={currentUser}
        userName={profile?.name || ''}
        userPhone={profile?.mobile || ''}
        onLogout={handleLogout}
        theme="light"
      />
    </main>
  )
}

export default function AccountPage() {
  return (
    <Suspense fallback={<LoadingSplash message="Loading your account..." />}>
      <AccountPageContent />
    </Suspense>
  )
}
