'use client'

import { useEffect, useLayoutEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { WifiOff, RefreshCw } from 'lucide-react'
import {
  configureNativeChrome,
  detectAppRole,
  getCapacitorPlugin,
  isCustomerAppContext,
  isNativeCapacitor,
  registerNativePushNotifications,
  type UdayAppRole,
} from '@/lib/native/capacitor-bridge'
import { subscribeToAuth, ensurePersistentSession } from '@/lib/auth/client-auth'
import { recoverPendingPaymentsClient } from '@/lib/payments/recovery'
import {
  NativeCustomerBottomNav,
  shouldShowCustomerBottomNav,
} from '@/components/native/NativeCustomerBottomNav'

const PROTECTED_NO_EXIT_PREFIXES = ['/booking/summary', '/payment', '/seats', '/passengers']
const NON_CUSTOMER_PREFIXES = ['/driver', '/admin']

export function shouldApplyCustomerAppUi(pathname: string | null): boolean {
  const path = pathname || '/'
  return !NON_CUSTOMER_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

function parseDeepLinkTarget(urlStr: string): string | null {
  try {
    const url = new URL(urlStr)
    if (url.protocol === 'udaytravels:' || url.protocol === 'udaydriver:') {
      const hostPart = url.hostname ? `/${url.hostname}` : ''
      return `${hostPart}${url.pathname}${url.search}` || '/'
    }
    if (url.hostname.includes('uday-travels') || url.hostname.includes('udaytravels')) {
      return `${url.pathname}${url.search}` || '/'
    }
  } catch {}
  return null
}

export function CapacitorAppBootstrap() {
  const router = useRouter()
  const pathname = usePathname()
  const [offline, setOffline] = useState(false)
  const [appRole, setAppRole] = useState<UdayAppRole>('web')

  useLayoutEffect(() => {
    if (typeof window === 'undefined') return
    if (!isNativeCapacitor() && isCustomerAppContext() && shouldApplyCustomerAppUi(pathname)) {
      setAppRole('customer')
    }
  }, [pathname])

  useEffect(() => {
    void ensurePersistentSession().then(() => {
      void recoverPendingPaymentsClient()
    })
  }, [])

  useEffect(() => {
    if (!isNativeCapacitor()) return
    let active = true
    const cleanups: Array<() => void> = []

    void detectAppRole().then((role) => {
      if (!active) return
      setAppRole(role)
      void configureNativeChrome(role)
      // Enforce strict role separation on Android clients
      if (role === 'customer' && (pathname?.startsWith('/admin') || pathname?.startsWith('/driver'))) {
        router.replace('/')
        return
      }
      if (role === 'driver' && pathname?.startsWith('/admin')) {
        router.replace('/driver')
        return
      }
    })

    // 1. Hardware back button navigation
    const appPlugin = getCapacitorPlugin('App')
    if (appPlugin?.addListener) {
      const backSub = appPlugin.addListener('backButton', ({ canGoBack }: { canGoBack?: boolean }) => {
        const curPath = typeof window !== 'undefined' ? window.location.pathname : pathname || '/'
        if (curPath === '/' || curPath === '/driver') {
          appPlugin.minimizeApp?.().catch(() => appPlugin.exitApp?.())
          return
        }
        if (PROTECTED_NO_EXIT_PREFIXES.some((p) => curPath.startsWith(p)) && typeof window !== 'undefined') {
          window.history.back()
          return
        }
        if (canGoBack && typeof window !== 'undefined') {
          window.history.back()
        } else {
          router.back()
        }
      })
      const linkSub = appPlugin.addListener('appUrlOpen', (event: { url?: string }) => {
        if (!event?.url) return
        const target = parseDeepLinkTarget(event.url)
        if (target) router.push(target)
      })
      cleanups.push(() => {
        void Promise.resolve(backSub).then((h) => h?.remove?.()).catch(() => {})
        void Promise.resolve(linkSub).then((h) => h?.remove?.()).catch(() => {})
      })
    }

    // 2. Genuine offline connectivity tracking (plugin + browser navigator.onLine verification)
    const syncNavigatorOnline = () => {
      if (active && typeof navigator !== 'undefined') {
        setOffline(navigator.onLine === false)
      }
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('online', syncNavigatorOnline)
      window.addEventListener('offline', syncNavigatorOnline)
      cleanups.push(() => {
        window.removeEventListener('online', syncNavigatorOnline)
        window.removeEventListener('offline', syncNavigatorOnline)
      })
    }

    const netPlugin = getCapacitorPlugin('Network')
    if (netPlugin?.getStatus) {
      netPlugin
        .getStatus()
        .then((st: { connected?: boolean }) => {
          const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false
          if (active && st?.connected === false && browserOffline) {
            setOffline(true)
          }
        })
        .catch(() => {})
    }
    if (netPlugin?.addListener) {
      const netSub = netPlugin.addListener('networkStatusChange', (st: { connected?: boolean }) => {
        if (!active) return
        if (st?.connected === false) {
          setOffline(typeof navigator === 'undefined' ? true : navigator.onLine === false)
        } else if (st?.connected === true) {
          setOffline(false)
        }
      })
      cleanups.push(() => {
        void Promise.resolve(netSub).then((h) => h?.remove?.()).catch(() => {})
      })
    }

    // 3. Register Customer FCM Push Notifications once signed in
    const unsubAuth = subscribeToAuth((user) => {
      if (user && !user.isAnonymous) {
        void detectAppRole().then((role) => {
          if (role === 'customer') {
            void registerNativePushNotifications({
              role: 'customer',
              onDeepLink: (path) => router.push(path),
            })
          }
        })
      }
    })
    cleanups.push(unsubAuth)

    return () => {
      active = false
      cleanups.forEach((fn) => fn())
    }
  }, [pathname, router])

  const showCustomerBottomNav = appRole === 'customer' && shouldShowCustomerBottomNav(pathname)
  const applyCustomerAppUi = appRole === 'customer' && shouldApplyCustomerAppUi(pathname)

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return
    const html = document.documentElement
    const body = document.body
    if (applyCustomerAppUi) {
      html.classList.add('uday-native-app')
      html.classList.remove('dark', 'bg-[#0B0F19]')
      html.style.colorScheme = 'light'
      html.style.backgroundColor = '#F7F7F5'
      body.classList.remove('bg-[#0B0F19]', 'text-white')
      body.style.backgroundColor = '#F7F7F5'
      body.style.color = '#111827'
    } else {
      html.classList.remove('uday-native-app')
      html.classList.add('dark', 'bg-[#0B0F19]')
      html.style.colorScheme = ''
      html.style.backgroundColor = ''
      body.classList.add('bg-[#0B0F19]', 'text-white')
      body.style.backgroundColor = ''
      body.style.color = ''
    }
    return () => {
      html.classList.remove('uday-native-app')
      html.style.colorScheme = ''
      html.style.backgroundColor = ''
      body.style.backgroundColor = ''
      body.style.color = ''
    }
  }, [applyCustomerAppUi])

  // Auto-scroll focused form inputs into view smoothly above soft Android keyboard
  useEffect(() => {
    if (!applyCustomerAppUi || typeof document === 'undefined') return
    let timer: number | null = null
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      const tag = target.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        if (timer) window.clearTimeout(timer)
        timer = window.setTimeout(() => {
          target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        }, 280)
      }
    }
    document.addEventListener('focusin', handleFocusIn, { passive: true })
    return () => {
      if (timer) window.clearTimeout(timer)
      document.removeEventListener('focusin', handleFocusIn)
    }
  }, [applyCustomerAppUi])

  useEffect(() => {
    if (typeof document === 'undefined' || !showCustomerBottomNav) return
    const prevPadding = document.body.style.paddingBottom
    document.body.style.paddingBottom = '80px'
    return () => {
      document.body.style.paddingBottom = prevPadding
    }
  }, [showCustomerBottomNav])

  if (!offline && !showCustomerBottomNav) return null

  return (
    <>
      {offline && (
        <div
          role="status"
          aria-live="polite"
          data-testid="compact-offline-banner"
          className="sticky top-0 z-[95] w-full bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between gap-2 font-sans"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff size={15} className="text-[#D97706] shrink-0" />
            <span className="text-[12px] font-medium text-gray-900 truncate">
              Offline mode — showing saved tickets
            </span>
          </div>
          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.location.reload()}
            className="px-2.5 py-1 rounded-lg bg-[#F8B018] text-gray-950 font-semibold text-[11px] inline-flex items-center gap-1 shrink-0 cursor-pointer border-0"
          >
            <RefreshCw size={11} />
            <span>Retry</span>
          </button>
        </div>
      )}
      {showCustomerBottomNav && <NativeCustomerBottomNav />}
    </>
  )
}
