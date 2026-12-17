import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  signOut,
  onAuthStateChanged,
  User,
  type Auth,
  browserLocalPersistence,
  setPersistence,
} from 'firebase/auth'
import { doc, setDoc } from 'firebase/firestore'
import { getClientAuth, getClientDb, getApiAuthHeaders, isClientOfflineMode } from '../firebase/client'
import { UserProfile, AccountCreateInput, SavedPassenger } from '../schema/account'
import { isFirebaseConfigurationError, parseAuthError, UdayAuthError } from './auth-errors'
import { useBookingStore } from '@/lib/booking-store'

let lastSyncedSessionUid: string | null = null
let inFlightSessionSync: Promise<void> | null = null

export function sanitizeRedirectPath(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return null
  }
  try {
    const parsed = new URL(trimmed, 'https://udaytravels.local')
    if (parsed.origin !== 'https://udaytravels.local') return null
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return null
  }
}

export async function syncServerSessionCookie(user: User | null, force = false): Promise<void> {
  if (typeof window === 'undefined' || !user || user.isAnonymous) return
  if (!force && lastSyncedSessionUid === user.uid) return
  if (inFlightSessionSync) return inFlightSessionSync

  inFlightSessionSync = (async () => {
    try {
      const idToken = await user.getIdToken()
      if (!idToken) return
      const storedEpoch = localStorage.getItem('uday_session_epoch') || ''
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ epoch: storedEpoch }),
      })
      const data = await res.json().catch(() => null)
      if (res.status === 401 && data?.forceReauth) {
        await signOutUser()
        return
      }
      if (res.ok) {
        lastSyncedSessionUid = user.uid
        if (data?.epoch) {
          localStorage.setItem('uday_session_epoch', String(data.epoch))
        }
      }
    } catch {
      // Ignore transient network errors during session cookie sync
    } finally {
      inFlightSessionSync = null
    }
  })()

  return inFlightSessionSync
}

let sessionCheckDone = false
let inFlightSessionCheck: Promise<void> | null = null

/**
 * Waits for Firebase IndexedDB restoration or local persistent session before
 * concluding that a visitor is logged out. Eliminates false redirects on page loads.
 */
export async function waitForClientAuthReady(timeoutMs = 2500): Promise<User | null> {
  if (typeof window === 'undefined') return null

  const token = localStorage.getItem('uday_auth_token')
  const uid = localStorage.getItem('uday_current_uid')
  if (token && uid) {
    const profileStr = localStorage.getItem('uday_user_profile')
    let profile: any = null
    try {
      profile = profileStr ? JSON.parse(profileStr) : null
    } catch {}
    return createSyntheticUser(
      {
        uid,
        email: profile?.email || `${profile?.mobile || uid}@udaytravel.in`,
        displayName: profile?.name || 'Passenger',
        phoneNumber: profile?.mobile ? `+91${profile.mobile}` : null,
      },
      token
    )
  }

  const auth = getConfiguredAccountAuth()
  if (!auth) return null

  try {
    if (typeof auth.authStateReady === 'function') {
      await Promise.race([
        auth.authStateReady(),
        new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
      ])
    }
    if (auth.currentUser && !auth.currentUser.isAnonymous) {
      return auth.currentUser
    }
  } catch {}

  return null
}

/**
 * Silently checks rolling 30-day server session status once per browser session,
 * renews Firebase -> cookie session seamlessly, and handles major-refresh reauth bumps.
 */
export async function ensurePersistentSession(): Promise<void> {
  if (typeof window === 'undefined') return
  if (sessionCheckDone) return
  if (inFlightSessionCheck) return inFlightSessionCheck

  inFlightSessionCheck = (async () => {
    try {
      const storedEpoch = localStorage.getItem('uday_session_epoch') || ''
      const headers: Record<string, string> = {}
      const storedToken = localStorage.getItem('uday_auth_token')
      if (storedToken) {
        headers.Authorization = `Bearer ${storedToken}`
      }
      const query = storedEpoch ? `?epoch=${encodeURIComponent(storedEpoch)}` : ''
      const res = await fetch(`/api/auth/session${query}`, {
        method: 'GET',
        credentials: 'include',
        headers,
      })
      const data = await res.json().catch(() => null)
      if (data?.forceReauth) {
        await signOutUser()
        sessionCheckDone = true
        return
      }
      if (data?.epoch && (data.authenticated || !storedEpoch)) {
        // Persist initial/current epoch cleanly if signed in or fresh
        if (data.authenticated) {
          localStorage.setItem('uday_session_epoch', String(data.epoch))
        }
      }

      const restoredUser = await waitForClientAuthReady()
      if (restoredUser && !restoredUser.isAnonymous) {
        await syncServerSessionCookie(restoredUser, !data?.authenticated)
      }
      sessionCheckDone = true
    } catch {
      // Transient offline / network error must NOT sign user out
    } finally {
      inFlightSessionCheck = null
    }
  })()

  return inFlightSessionCheck
}

export function syncAccountToBookingStore(
  profile?: { name?: string; age?: number | string; gender?: string; mobile?: string; email?: string; uid?: string } | null
): void {
  if (typeof window === 'undefined') return
  try {
    const store = useBookingStore.getState()
    if (!profile || !profile.name) {
      // User logged out: fully clear entire booking store, hold tokens, and session storage
      store.clear()
      localStorage.removeItem('uday_last_synced_pax_mobile')
      localStorage.removeItem('uday_last_synced_account_uid')
      localStorage.removeItem('uday_my_tickets')
      try {
        sessionStorage.removeItem('uday-booking-store')
      } catch {}
      return
    }

    const lastSyncedUid = localStorage.getItem('uday_last_synced_account_uid')
    if (profile.uid && lastSyncedUid && lastSyncedUid !== profile.uid) {
      // Account switched: fully clear previous account's booking, hold, and companion data
      store.clear()
    } else {
      // Clear any hold tokens from prior sessions
      store.setHold('', '', 0)
    }

    const normalizedGender =
      profile.gender?.toLowerCase() === 'woman' || profile.gender?.toLowerCase() === 'female'
        ? 'woman'
        : 'man'

    // 1. Connect Passenger 1 directly to the newly created/logged in account
    const p1 = store.passengers?.[0]
    if (p1) {
      store.updatePassenger(p1.id, {
        name: profile.name,
        age: String(profile.age || 28),
        gender: normalizedGender,
      })
    }

    // 2. Reset companion passengers (Passenger 2+) to allow inputting fresh info
    if (store.passengers && store.passengers.length > 1) {
      for (let i = 1; i < store.passengers.length; i++) {
        const p = store.passengers[i]
        if (p) {
          store.updatePassenger(p.id, {
            name: '',
            age: '',
            gender: undefined,
          })
        }
      }
    }

    if (profile.mobile) {
      localStorage.setItem('uday_last_synced_pax_mobile', profile.mobile)
    }
    if (profile.uid) {
      localStorage.setItem('uday_last_synced_account_uid', profile.uid)
    }
  } catch (_err) {
    // Ignore sync notice
  }
}

export function markDeviceAccountCreated(profile?: Partial<UserProfile>): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem('uday_account_created', 'true')
    localStorage.setItem('uday_has_account', 'true')
    document.cookie = 'uday_account_created=true; path=/; max-age=31536000; SameSite=Lax'
    if (profile) {
      if (profile.mobile) localStorage.setItem('uday_user_mobile', profile.mobile)
      if (profile.name) localStorage.setItem('uday_user_name', profile.name)
      localStorage.setItem('uday_user_profile', JSON.stringify(profile))
      syncAccountToBookingStore(profile as any)
    }
  } catch {
    // ignore storage quota / sandbox warnings
  }
}

export function hasDeviceAccount(): boolean {
  if (typeof window === 'undefined') return false

  try {
    // 1. Explicit local storage flags
    if (
      localStorage.getItem('uday_account_created') === 'true' ||
      localStorage.getItem('uday_has_account') === 'true'
    ) {
      return true
    }

    // 2. Cookie flag
    if (document.cookie.includes('uday_account_created=true')) {
      return true
    }

    // 3. Stored profile or mobile
    if (
      localStorage.getItem('uday_user_profile') ||
      localStorage.getItem('uday_user_mobile')
    ) {
      return true
    }

    // 4. Firebase Auth localStorage inspection
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('firebase:authUser:')) {
        const val = localStorage.getItem(key)
        if (val) {
          const parsed = JSON.parse(val)
          if (parsed && (parsed.email || parsed.phoneNumber || parsed.isAnonymous === false)) {
            return true
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return false
}

export function isUserLoggedIn(user?: User | null): boolean {
  if (user && !user.isAnonymous) return true
  try {
    const auth = getClientAuth()
    if (auth.currentUser && !auth.currentUser.isAnonymous) return true
  } catch {}
  if (typeof window === 'undefined') return false
  try {
    const token = localStorage.getItem('uday_auth_token')
    const uid = localStorage.getItem('uday_current_uid')
    if (token && uid) return true
  } catch {}
  return false
}

export function normalizeAuthIdentifier(identifier: string): string {
  const trimmed = identifier.trim().toLowerCase()
  if (/^[6-9]\d{9}$/.test(trimmed)) {
    return `${trimmed}@udaytravel.in`
  }
  return trimmed
}

function createSyntheticUser(
  userData: { uid: string; email?: string | null; displayName?: string | null; phoneNumber?: string | null },
  token: string
): User {
  return {
    uid: userData.uid,
    email: userData.email || null,
    displayName: userData.displayName || null,
    phoneNumber: userData.phoneNumber || null,
    photoURL: null,
    providerId: 'password',
    emailVerified: true,
    isAnonymous: false,
    metadata: {},
    providerData: [],
    refreshToken: '',
    tenantId: null,
    delete: async () => {},
    getIdToken: async () => token,
    getIdTokenResult: async () => ({} as any),
    reload: async () => {},
    toJSON: () => ({}),
  } as unknown as User
}

function getConfiguredAccountAuth(): Auth | null {
  if (isClientOfflineMode()) return null
  try {
    return getClientAuth()
  } catch (error) {
    if (isFirebaseConfigurationError(error)) return null
    throw error
  }
}

async function initializeAccountAuth(): Promise<Auth> {
  const auth = getConfiguredAccountAuth()
  if (!auth) {
    throw Object.assign(new Error('Firebase configuration unavailable'), { code: 'auth/configuration-not-found' })
  }
  try {
    await setPersistence(auth, browserLocalPersistence)
  } catch {}
  return auth
}

export async function signUpUser(
  identifier: string,
  password: string,
  profile: AccountCreateInput
): Promise<{ user: User; profile: UserProfile }> {
  let auth: Auth | undefined
  const emailToUse = normalizeAuthIdentifier(profile.email || identifier)
  let user: User | null = null

  // 1. Try Firebase Cloud Auth first
  try {
    auth = await initializeAccountAuth()
    const credential = await createUserWithEmailAndPassword(auth, emailToUse, password)
    user = credential.user
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('uday_auth_token')
        localStorage.removeItem('uday_guest_token')
        localStorage.setItem('uday_current_uid', user.uid)
      } catch {}
    }
  } catch (fbErr: any) {
    const code = fbErr?.code || ''
    const isCloudConfigIssue =
      isFirebaseConfigurationError(fbErr) ||
      code === 'auth/network-request-failed' ||
      code === 'auth/web-storage-unsupported' ||
      code === 'auth/operation-not-supported-in-this-environment'

    if (!isCloudConfigIssue && (code === 'auth/email-already-in-use' || code === 'auth/weak-password' || code === 'auth/invalid-email')) {
      const parsed = parseAuthError(fbErr, { identifier: profile.mobile || identifier, mode: 'register' })
      throw new UdayAuthError(parsed)
    }

    // 2. Seamless server fallback when cloud auth is unconfigured
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: profile.name,
        mobile: profile.mobile,
        age: profile.age,
        gender: profile.gender,
        email: emailToUse,
        password,
      }),
    })

    let data: any = null
    try {
      data = await res.json()
    } catch {
      data = { success: false, error: 'Registration service temporarily unavailable. Please retry.' }
    }
    if (!res.ok || !data?.success || !data.token || !data.user?.uid) {
      const error = data?.error || 'Registration failed'
      const parsed = parseAuthError(error, { identifier: profile.mobile || identifier, mode: 'register' })
      throw new UdayAuthError(parsed)
    }

    // Try hydrating Firebase Client Auth if server issued a customToken
    if (auth && data.customToken) {
      try {
        const customCred = await signInWithCustomToken(auth, data.customToken)
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem('uday_auth_token')
            localStorage.removeItem('uday_guest_token')
            localStorage.setItem('uday_current_uid', customCred.user.uid)
          } catch {}
        }
        markDeviceAccountCreated(data.profile)
        await syncServerSessionCookie(customCred.user)
        return {
          user: customCred.user,
          profile: data.profile,
        }
      } catch {}
    }

    // Store local session tokens
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('uday_auth_token', data.token)
        localStorage.setItem('uday_current_uid', data.user.uid)
        if (data.epoch) localStorage.setItem('uday_session_epoch', String(data.epoch))
        localStorage.removeItem('uday_guest_token')
        document.cookie = `uday_auth_token=${data.token}; path=/; max-age=2592000; SameSite=Lax`
        window.dispatchEvent(new CustomEvent('uday_auth_changed', { detail: data.user }))
      } catch {}
    }

    markDeviceAccountCreated(data.profile)
    return {
      user: createSyntheticUser(data.user, data.token),
      profile: data.profile,
    }
  }

  const now = new Date().toISOString()
  const initialSavedPassenger: SavedPassenger = {
    id: `sp_self_${user.uid}`,
    name: profile.name,
    age: profile.age,
    gender: profile.gender,
    isSelf: true,
  }

  // Save profile to Firestore repository using the newly registered user's fresh Firebase token
  const persistAccountProfile = async () => {
    const freshToken = await user!.getIdToken(true)
    const baseHeaders = await getApiAuthHeaders()
    return fetch('/api/account', {
      method: 'POST',
      headers: {
        ...baseHeaders,
        Authorization: `Bearer ${freshToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: profile.name,
        mobile: profile.mobile,
        age: profile.age,
        gender: profile.gender,
        email: profile.email || emailToUse,
      }),
    })
  }

  let res = await persistAccountProfile()
  if (!res.ok) {
    res = await persistAccountProfile()
  }

  let userProfile: UserProfile = {
    uid: user.uid,
    name: profile.name,
    mobile: profile.mobile,
    age: profile.age,
    gender: profile.gender,
    email: profile.email || emailToUse,
    savedPassengers: [initialSavedPassenger],
    createdAt: now,
    updatedAt: now,
  }
  if (res.ok) {
    try {
      const data = await res.json()
      if (data && data.profile) userProfile = data.profile
    } catch {}
  }

  markDeviceAccountCreated(userProfile)
  await syncServerSessionCookie(user)
  return { user, profile: userProfile }
}

export async function signInUser(
  identifier: string,
  password: string
): Promise<User> {
  let auth: Auth | undefined
  const emailToUse = normalizeAuthIdentifier(identifier)

  // 1. Try Firebase Client Auth
  try {
    auth = await initializeAccountAuth()
    const credential = await signInWithEmailAndPassword(auth, emailToUse, password)
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('uday_auth_token')
        localStorage.removeItem('uday_guest_token')
        localStorage.setItem('uday_current_uid', credential.user.uid)
      } catch {}
    }
    markDeviceAccountCreated()
    await syncServerSessionCookie(credential.user)
    return credential.user
  } catch (fbErr: any) {
    const code = fbErr?.code || ''
    const isCloudConfigIssue =
      isFirebaseConfigurationError(fbErr) ||
      code === 'auth/network-request-failed' ||
      code === 'auth/web-storage-unsupported' ||
      code === 'auth/operation-not-supported-in-this-environment'

    if (
      !isCloudConfigIssue &&
      code !== 'auth/wrong-password' &&
      code !== 'auth/user-not-found' &&
      code !== 'auth/invalid-credential'
    ) {
      const parsed = parseAuthError(fbErr, { identifier, mode: 'login' })
      throw new UdayAuthError(parsed)
    }

    // 2. Unified server login: resolves mobile -> real email (e.g. Gmail), passwordHash accounts, and cross-device accounts
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    })

    let data: any = null
    try {
      data = await res.json()
    } catch {
      data = { success: false, error: 'Authentication service temporarily unavailable. Please retry.' }
    }
    if (!res.ok || !data?.success || !data.token || !data.user?.uid) {
      const error = data?.error || 'Login failed'
      const parsed = parseAuthError(error, { identifier, mode: 'login' })
      throw new UdayAuthError(parsed)
    }

    // Prefer real Firebase Client Auth session via customToken when available
    if (auth && data.customToken) {
      try {
        const customCred = await signInWithCustomToken(auth, data.customToken)
        if (typeof window !== 'undefined') {
          try {
            localStorage.removeItem('uday_auth_token')
            localStorage.removeItem('uday_guest_token')
            localStorage.setItem('uday_current_uid', customCred.user.uid)
          } catch {}
        }
        markDeviceAccountCreated(data.profile)
        await syncServerSessionCookie(customCred.user)
        return customCred.user
      } catch {}
    }

    // Store local session tokens
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('uday_auth_token', data.token)
        localStorage.setItem('uday_current_uid', data.user.uid)
        if (data.epoch) localStorage.setItem('uday_session_epoch', String(data.epoch))
        localStorage.removeItem('uday_guest_token')
        document.cookie = `uday_auth_token=${data.token}; path=/; max-age=2592000; SameSite=Lax`
        window.dispatchEvent(new CustomEvent('uday_auth_changed', { detail: data.user }))
      } catch {}
    }

    markDeviceAccountCreated(data.profile)
    return createSyntheticUser(data.user, data.token)
  }
}

export async function signOutUser(): Promise<void> {
  invalidateProfileCache()
  lastSyncedSessionUid = null
  inFlightSessionSync = null
  sessionCheckDone = false
  inFlightSessionCheck = null

  const clearLocalAuthData = () => {
    if (typeof window === 'undefined') return
    try {
      const explicitKeys = [
        'uday_auth_token',
        'uday_current_uid',
        'uday_user_profile',
        'uday_last_synced_pax_mobile',
        'uday_last_synced_account_uid',
        'uday_my_tickets',
        'uday-booking-store',
        'uday_guest_token',
        'uday_account_created',
        'uday_has_account',
        'uday_user_mobile',
        'uday_user_name',
        'uday_session_epoch',
        'uday_pending_payment_order',
        'uday_pending_payment_verify',
      ]
      for (const k of explicitKeys) {
        localStorage.removeItem(k)
      }

      // Purge any cached ticket keys and Firebase Auth persisted keys from localStorage
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i)
        if (
          key &&
          (key.startsWith('uday_ticket_') ||
            key.startsWith('uday_route_') ||
            key.startsWith('uday_cancelled_') ||
            key.startsWith('firebase:authUser:') ||
            key.startsWith('firebase:persistence:'))
        ) {
          localStorage.removeItem(key)
        }
      }

      sessionStorage.removeItem('uday-booking-store')
      sessionStorage.clear()
      document.cookie = 'uday_auth_token=; path=/; max-age=0; SameSite=Lax'
      document.cookie = 'uday_account_created=; path=/; max-age=0; SameSite=Lax'
      useBookingStore.getState().clear()
      syncAccountToBookingStore(null)
    } catch {}
  }

  clearLocalAuthData()

  // Sign out Firebase Auth before emitting uday_auth_changed so auth.currentUser is null for listeners
  try {
    const auth = getClientAuth()
    await Promise.race([
      signOut(auth),
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ])
  } catch {}

  clearLocalAuthData()

  if (typeof window !== 'undefined') {
    try {
      await fetch('/api/auth/session', {
        method: 'DELETE',
        credentials: 'include',
        keepalive: true,
      })
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent('uday_auth_changed', { detail: null }))
    } catch {}
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  const auth = getConfiguredAccountAuth()

  // 1. Initial notification from local session if user is logged in
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('uday_auth_token')
    const uid = localStorage.getItem('uday_current_uid')
    if (token && uid && !auth?.currentUser) {
      const profileStr = localStorage.getItem('uday_user_profile')
      const profile = profileStr ? JSON.parse(profileStr) : null
      const synUser = createSyntheticUser(
        {
          uid,
          email: profile?.email || `${profile?.mobile || uid}@udaytravel.in`,
          displayName: profile?.name || 'Passenger',
          phoneNumber: profile?.mobile ? `+91${profile.mobile}` : null,
        },
        token
      )
      callback(synUser)
    } else if (!auth) {
      callback(null)
    }
  }

  // 2. Wait for Firebase Auth state restoration before emitting null so IndexedDB users never get kicked out
  let fbHydrated = !auth
  let unsubFb: (() => void) | undefined
  if (auth) {
    if (typeof auth.authStateReady === 'function') {
      void auth
        .authStateReady()
        .then(() => {
          fbHydrated = true
        })
        .catch(() => {
          fbHydrated = true
        })
    } else {
      fbHydrated = true
    }

    unsubFb = onAuthStateChanged(auth, async (user) => {
      if (!fbHydrated && !user && typeof auth.authStateReady === 'function') {
        try {
          await auth.authStateReady()
        } catch {}
        fbHydrated = true
        if (auth.currentUser) {
          user = auth.currentUser
        }
      }

      if (user && !user.isAnonymous) {
        void syncServerSessionCookie(user)
        callback(user)
      } else if (user) {
        callback(user)
      } else if (typeof window !== 'undefined') {
        const token = localStorage.getItem('uday_auth_token')
        const uid = localStorage.getItem('uday_current_uid')
        if (token && uid) {
          const profileStr = localStorage.getItem('uday_user_profile')
          const profile = profileStr ? JSON.parse(profileStr) : null
          callback(
            createSyntheticUser(
              {
                uid,
                email: profile?.email || `${profile?.mobile || uid}@udaytravel.in`,
                displayName: profile?.name || 'Passenger',
                phoneNumber: profile?.mobile ? `+91${profile.mobile}` : null,
              },
              token
            )
          )
        } else {
          callback(null)
        }
      } else {
        callback(null)
      }
    })
  }

  // 3. Listen for local auth changes
  const handleLocalChange = (e: any) => {
    const detail = e.detail
    if (detail) {
      const token = (typeof window !== 'undefined' && localStorage.getItem('uday_auth_token')) || ''
      callback(createSyntheticUser(detail, token))
    } else {
      callback(null)
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('uday_auth_changed', handleLocalChange)
  }

  return () => {
    unsubFb?.()
    if (typeof window !== 'undefined') {
      window.removeEventListener('uday_auth_changed', handleLocalChange)
    }
  }
}

let cachedProfileResult: {
  timestamp: number
  data: { profile: UserProfile | null; savedPassengers: SavedPassenger[] }
} | null = null

let inFlightProfilePromise: Promise<{
  profile: UserProfile | null
  savedPassengers: SavedPassenger[]
}> | null = null

export function invalidateProfileCache(): void {
  cachedProfileResult = null
  inFlightProfilePromise = null
}

export async function fetchCurrentProfile(forceRefresh = false): Promise<{
  profile: UserProfile | null
  savedPassengers: SavedPassenger[]
}> {
  if (!forceRefresh && cachedProfileResult && Date.now() - cachedProfileResult.timestamp < 15000) {
    return cachedProfileResult.data
  }

  if (!forceRefresh && inFlightProfilePromise) {
    return inFlightProfilePromise
  }

  inFlightProfilePromise = (async () => {
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch('/api/account', { headers })
      if (res.ok) {
        let data: any = null
        try {
          data = await res.json()
        } catch {}
        if (data && data.profile) {
          if (typeof window !== 'undefined') {
            try {
              localStorage.setItem('uday_user_profile', JSON.stringify(data.profile))
              if (data.profile.name) localStorage.setItem('uday_user_name', data.profile.name)
              if (data.profile.mobile) localStorage.setItem('uday_user_mobile', data.profile.mobile)
              localStorage.setItem('uday_account_created', 'true')
              localStorage.setItem('uday_has_account', 'true')
            } catch {}
          }
          const result = {
            profile: data.profile,
            savedPassengers: data.savedPassengers || [],
          }
          cachedProfileResult = { timestamp: Date.now(), data: result }
          return result
        }
      }
    } catch (_err) {
      // API account endpoint notice suppressed
    } finally {
      inFlightProfilePromise = null
    }

    return {
      profile: null,
      savedPassengers: [],
    }
  })()

  const fetched = await inFlightProfilePromise
  if (fetched.profile) return fetched

  // Fallback to locally stored profile ONLY while an active logged-in session exists
  if (typeof window !== 'undefined' && isUserLoggedIn()) {
    try {
      const localProfileStr = localStorage.getItem('uday_user_profile')
      if (localProfileStr) {
        const localProfile = JSON.parse(localProfileStr)
        const result = {
          profile: localProfile,
          savedPassengers: localProfile.savedPassengers || [],
        }
        cachedProfileResult = { timestamp: Date.now(), data: result }
        return result
      }
    } catch {}
  }

  return { profile: null, savedPassengers: [] }
}
