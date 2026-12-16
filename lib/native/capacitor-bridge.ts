'use client'

import { getApiAuthHeaders } from '@/lib/firebase/client'

export type UdayAppRole = 'customer' | 'driver' | 'web'

interface CapacitorRuntime {
  isNativePlatform?: () => boolean
  getPlatform?: () => string
  Plugins?: Record<string, any>
}

function getCap(): CapacitorRuntime | null {
  if (typeof window === 'undefined') return null
  return (window as unknown as { Capacitor?: CapacitorRuntime }).Capacitor || null
}

export function isNativeCapacitor(): boolean {
  const cap = getCap()
  return Boolean(cap?.isNativePlatform?.())
}

export function isNativeAndroid(): boolean {
  const cap = getCap()
  return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android')
}

export function getCapacitorPlugin<T = any>(pluginName: string): T | null {
  const cap = getCap()
  if (!cap?.isNativePlatform?.()) return null
  return (cap.Plugins?.[pluginName] as T | undefined) || null
}

export async function detectAppRole(): Promise<UdayAppRole> {
  if (!isNativeCapacitor()) return 'web'
  try {
    const appPlugin = getCapacitorPlugin('App')
    const info = await appPlugin?.getInfo?.()
    const id = String(info?.id || '').toLowerCase()
    if (id.includes('driver')) return 'driver'
    if (id.includes('customer') || id.includes('udaytravels')) return 'customer'
  } catch {}
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/driver')) {
    return 'driver'
  }
  return 'customer'
}

export async function configureNativeChrome(role?: UdayAppRole): Promise<void> {
  if (!isNativeCapacitor()) return
  const resolvedRole = role || (await detectAppRole())
  const isCustomer = resolvedRole === 'customer'
  try {
    const statusBar = getCapacitorPlugin('StatusBar')
    await statusBar?.setStyle?.({ style: isCustomer ? 'LIGHT' : 'DARK' }).catch(() => {})
    await statusBar
      ?.setBackgroundColor?.({ color: isCustomer ? '#FFFFFF' : '#0A0C18' })
      .catch(() => {})
  } catch {}
  try {
    const splash = getCapacitorPlugin('SplashScreen')
    await splash?.hide?.({ fadeOutDuration: 250 }).catch(() => {})
  } catch {}
}

export function isCustomerAppContext(): boolean {
  if (typeof window === 'undefined') return false
  if (isNativeCapacitor()) {
    return !window.location.pathname.startsWith('/driver') && !window.location.pathname.startsWith('/admin')
  }
  try {
    const appParam = new URLSearchParams(window.location.search).get('app')
    if (appParam === '1') {
      window.sessionStorage.setItem('uday_app_preview', '1')
      return !window.location.pathname.startsWith('/driver') && !window.location.pathname.startsWith('/admin')
    }
    if (appParam === '0') {
      window.sessionStorage.removeItem('uday_app_preview')
      return false
    }
    if (window.sessionStorage.getItem('uday_app_preview') === '1') {
      return !window.location.pathname.startsWith('/driver') && !window.location.pathname.startsWith('/admin')
    }
  } catch {}
  return false
}

/**
 * Persists key/value via native Android SharedPreferences (`@capacitor/preferences`) + localStorage fallback.
 */
export async function saveNativePref(key: string, value: string): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, value)
    } catch {}
  }
  const prefs = getCapacitorPlugin('Preferences')
  if (prefs?.set) {
    await prefs.set({ key, value }).catch(() => {})
  }
}

export async function getNativePref(key: string): Promise<string | null> {
  const prefs = getCapacitorPlugin('Preferences')
  if (prefs?.get) {
    try {
      const res = await prefs.get({ key })
      if (typeof res?.value === 'string' && res.value) return res.value
    } catch {}
  }
  if (typeof window !== 'undefined') {
    try {
      return window.localStorage.getItem(key)
    } catch {}
  }
  return null
}

export async function removeNativePref(key: string): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(key)
    } catch {}
  }
  const prefs = getCapacitorPlugin('Preferences')
  if (prefs?.remove) {
    await prefs.remove({ key }).catch(() => {})
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const res = String(reader.result || '')
      const comma = res.indexOf(',')
      resolve(comma >= 0 ? res.slice(comma + 1) : res)
    }
    reader.onerror = () => reject(new Error('Failed to encode PDF bytes'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Writes a PDF blob natively to Android device storage and opens the Android share sheet / viewer.
 */
export async function saveAndSharePdfNative(params: {
  blob: Blob
  fileName: string
  title: string
  text?: string
  preferShareSheet?: boolean
}): Promise<{ ok: boolean; uri?: string }> {
  const fsPlugin = getCapacitorPlugin('Filesystem')
  const sharePlugin = getCapacitorPlugin('Share')
  if (!fsPlugin?.writeFile) return { ok: false }

  try {
    const base64Data = await blobToBase64(params.blob)
    const dir = params.preferShareSheet ? 'CACHE' : 'DOCUMENTS'
    const writeRes = await fsPlugin.writeFile({
      path: params.fileName,
      data: base64Data,
      directory: dir,
      recursive: true,
    })

    let fileUri = writeRes?.uri as string | undefined
    if (!fileUri && fsPlugin.getUri) {
      const uriRes = await fsPlugin.getUri({ path: params.fileName, directory: dir })
      fileUri = uriRes?.uri
    }

    if (fileUri && sharePlugin?.share) {
      await sharePlugin.share({
        title: params.title,
        text: params.text || params.title,
        url: fileUri,
        files: [fileUri],
        dialogTitle: params.title,
      })
      return { ok: true, uri: fileUri }
    }

    return { ok: Boolean(fileUri), uri: fileUri }
  } catch {
    return { ok: false }
  }
}

export async function openExternalUrlNative(url: string): Promise<boolean> {
  if (!isNativeCapacitor()) return false
  try {
    const browserPlugin = getCapacitorPlugin('Browser')
    if (browserPlugin?.open && (url.startsWith('http://') || url.startsWith('https://'))) {
      await browserPlugin.open({ url })
      return true
    }
    if (typeof window !== 'undefined') {
      window.location.href = url
      return true
    }
  } catch {}
  return false
}

/**
 * Invokes native Android Razorpay Checkout SDK (`capacitor-razorpay`) when running inside Customer Android App.
 * Returns null if native plugin is unavailable so callers can gracefully fall back to web checkout.
 */
export async function tryNativeRazorpayCheckout(options: {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill?: { name?: string; email?: string; contact?: string }
  theme?: { color?: string }
}): Promise<
  | { handled: true; ok: true; response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string } }
  | { handled: true; ok: false; cancelled: boolean; errorMessage: string }
  | { handled: false }
> {
  const checkoutPlugin = getCapacitorPlugin('Checkout')
  if (!checkoutPlugin?.open) {
    return { handled: false }
  }

  try {
    const res = await checkoutPlugin.open({
      key: options.key,
      amount: String(options.amount),
      currency: options.currency || 'INR',
      name: options.name,
      description: options.description,
      order_id: options.order_id,
      prefill: {
        name: options.prefill?.name || '',
        email: options.prefill?.email || '',
        contact: options.prefill?.contact || '',
      },
      theme: {
        color: options.theme?.color || '#F8B018',
      },
    })

    const raw = res?.response || res
    const paymentId = raw?.razorpay_payment_id
    const orderId = raw?.razorpay_order_id || options.order_id
    const signature = raw?.razorpay_signature

    if (paymentId && signature) {
      return {
        handled: true,
        ok: true,
        response: {
          razorpay_payment_id: String(paymentId),
          razorpay_order_id: String(orderId),
          razorpay_signature: String(signature),
        },
      }
    }

    return {
      handled: true,
      ok: false,
      cancelled: true,
      errorMessage: 'Payment cancelled.',
    }
  } catch (err: any) {
    const code = Number(err?.code ?? -1)
    const msg =
      err?.description ||
      err?.message ||
      (code === 0 ? 'Payment cancelled.' : 'Payment could not be completed.')
    const cancelled = code === 0 || String(msg).toLowerCase().includes('cancel')
    return {
      handled: true,
      ok: false,
      cancelled,
      errorMessage: String(msg),
    }
  }
}

/**
 * Native MLKit QR Scanner inside Uday Driver Android App.
 */
export async function scanTicketQrNative(): Promise<
  | { ok: true; qrData: string }
  | { ok: false; reason: 'UNAVAILABLE' | 'PERMISSION_DENIED' | 'CANCELLED' | 'ERROR'; message?: string }
> {
  const scanner = getCapacitorPlugin('BarcodeScanner')
  if (!scanner?.scan) {
    return { ok: false, reason: 'UNAVAILABLE' }
  }

  try {
    if (scanner.checkPermissions && scanner.requestPermissions) {
      const perm = await scanner.checkPermissions()
      if (perm?.camera !== 'granted') {
        const req = await scanner.requestPermissions()
        if (req?.camera !== 'granted') {
          return {
            ok: false,
            reason: 'PERMISSION_DENIED',
            message: 'Camera permission is required to scan passenger e-ticket QR codes.',
          }
        }
      }
    }

    const result = await scanner.scan({
      formats: ['QR_CODE'],
    })
    const first = Array.isArray(result?.barcodes) ? result.barcodes[0] : null
    const rawValue = first?.rawValue || first?.displayValue || ''
    if (!rawValue) {
      return { ok: false, reason: 'CANCELLED' }
    }
    return { ok: true, qrData: String(rawValue) }
  } catch (err: any) {
    const msg = String(err?.message || '')
    if (msg.toLowerCase().includes('cancel')) {
      return { ok: false, reason: 'CANCELLED' }
    }
    return { ok: false, reason: 'ERROR', message: msg || 'QR scan failed' }
  }
}

let activePushListenersBound = false

/**
 * Requests notification permissions & registers FCM token against either Customer or Driver backend endpoint.
 */
export async function registerNativePushNotifications(params: {
  role: 'customer' | 'driver'
  driverToken?: string
  onDeepLink?: (path: string) => void
}): Promise<boolean> {
  if (!isNativeAndroid()) return false
  const pushPlugin = getCapacitorPlugin('PushNotifications')
  if (!pushPlugin?.register) return false

  try {
    const perm = await pushPlugin.checkPermissions?.()
    let receive = perm?.receive
    if (receive !== 'granted') {
      const req = await pushPlugin.requestPermissions?.()
      receive = req?.receive
    }
    if (receive !== 'granted') return false

    if (pushPlugin.createChannel) {
      await pushPlugin
        .createChannel({
          id: params.role === 'driver' ? 'uday_driver_alerts' : 'uday_booking_updates',
          name: params.role === 'driver' ? 'Driver Dispatch & Trip Alerts' : 'Booking & Ticket Updates',
          importance: 5,
          visibility: 1,
        })
        .catch(() => {})
    }

    if (!activePushListenersBound) {
      activePushListenersBound = true
      pushPlugin.addListener?.('registration', async (ev: { value?: string }) => {
        const fcmToken = ev?.value
        if (!fcmToken) return
        try {
          if (params.role === 'driver' && params.driverToken) {
            await fetch('/api/driver/notifications/register', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Driver-Token': params.driverToken,
              },
              body: JSON.stringify({
                fcmToken,
                appId: 'com.udaytravels.driver',
                platform: 'android',
              }),
            })
          } else {
            const headers = await getApiAuthHeaders()
            await fetch('/api/notifications/register', {
              method: 'POST',
              headers,
              credentials: 'include',
              body: JSON.stringify({
                fcmToken,
                appId: 'com.udaytravels.customer',
                platform: 'android',
              }),
            })
          }
        } catch {}
      })

      pushPlugin.addListener?.('pushNotificationActionPerformed', (action: any) => {
        const deepLink = action?.notification?.data?.deepLink
        if (typeof deepLink === 'string' && deepLink.startsWith('/')) {
          params.onDeepLink?.(deepLink)
        }
      })
    }

    await pushPlugin.register()
    return true
  } catch {
    return false
  }
}

export interface BackgroundGpsController {
  stop: () => Promise<void>
}

/**
 * Starts persistent Android background location tracking (`@capacitor-community/background-geolocation`)
 * with browser `navigator.geolocation.watchPosition` fallback when opened on mobile web.
 */
export async function startDriverBackgroundGps(params: {
  tripId: string
  driverToken: string
  onPosition?: (coords: { latitude: number; longitude: number; speedKmh: number; updatedAt: string }) => void
  onError?: (message: string) => void
}): Promise<BackgroundGpsController | null> {
  let lastSentAt = 0
  const postLocation = async (latitude: number, longitude: number, speedMps?: number | null, heading?: number | null) => {
    const now = Date.now()
    if (now - lastSentAt < 5000) return
    lastSentAt = now
    const speedKmh = typeof speedMps === 'number' && speedMps >= 0 ? Math.round(speedMps * 3.6) : 0

    try {
      await fetch('/api/tracking', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Driver-Token': params.driverToken,
        },
        body: JSON.stringify({
          tripId: params.tripId,
          latitude,
          longitude,
          speed: speedKmh,
          heading: typeof heading === 'number' && heading >= 0 ? Math.round(heading) : 0,
          status: 'in_transit',
        }),
      })
      params.onPosition?.({
        latitude,
        longitude,
        speedKmh,
        updatedAt: new Date().toISOString(),
      })
    } catch {}
  }

  const bgGeo = getCapacitorPlugin('BackgroundGeolocation')
  if (bgGeo?.addWatcher) {
    try {
      const watcherId = await bgGeo.addWatcher(
        {
          backgroundMessage: 'Live bus GPS tracking active for Uday Travels passengers.',
          backgroundTitle: 'Uday Driver · Live Trip GPS',
          requestPermissions: true,
          stale: false,
          distanceFilter: 25,
        },
        (location: any, error: any) => {
          if (error) {
            if (error.code === 'NOT_AUTHORIZED') {
              params.onError?.('Allow location "All the time" so GPS stays live while driving.')
            }
            return
          }
          if (location && typeof location.latitude === 'number' && typeof location.longitude === 'number') {
            void postLocation(location.latitude, location.longitude, location.speed, location.bearing)
          }
        }
      )

      return {
        stop: async () => {
          if (watcherId && bgGeo.removeWatcher) {
            await bgGeo.removeWatcher({ id: watcherId }).catch(() => {})
          }
        },
      }
    } catch {}
  }

  // Fallback for mobile browser / WebView without background geolocation plugin
  if (typeof navigator !== 'undefined' && navigator.geolocation?.watchPosition) {
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        void postLocation(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.speed,
          pos.coords.heading
        )
      },
      (err) => {
        if (err.code === 1) {
          params.onError?.('Location permission denied. Enable GPS to broadcast live bus location.')
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    )

    return {
      stop: async () => {
        try {
          navigator.geolocation.clearWatch(watchId)
        } catch {}
      },
    }
  }

  params.onError?.('GPS location service is unavailable on this device.')
  return null
}
