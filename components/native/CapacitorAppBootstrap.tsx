'use client'

import { useEffect, useLayoutEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { WifiOff, RefreshCw } from 'lucide-react'
import {
  configureNativeChrome,
  detectAppRole,
  getCapacitorPlugin,
  isNativeCapacitor,
  registerNativePushNotifications,
  type UdayAppRole,
} from '@/lib/native/capacitor-bridge'
import { subscribeToAuth } from '@/lib/auth/client-auth'
import {
  NativeCustomerBottomNav,
  shouldShowCustomerBottomNav,
} from '@/components/native/NativeCustomerBottomNav'

const PROTECTED_NO_EXIT_PREFIXES = ['/booking/summary', '/payment', '/seats', '/passengers']
const PRESERVE_AS_IS_PREFIXES = ['/about', '/policies', '/help', '/driver', '/admin']

export function shouldApplyCustomerAppUi(pathname: string | null): boolean {
  const path = pathname || '/'
  return !PRESERVE_AS_IS_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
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

  useEffect(() => {
    const previewCustomer =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('app') === '1' &&
      !pathname?.startsWith('/admin') &&
      !pathname?.startsWith('/driver')

    if (!isNativeCapacitor()) {
      if (previewCustomer) setAppRole('customer')
      return
    }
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

    // 2. Network state listener for clean offline retry banner
    const netPlugin = getCapacitorPlugin('Network')
    if (netPlugin?.getStatus) {
      netPlugin.getStatus().then((st: { connected?: boolean }) => {
        if (active && st && st.connected === false) setOffline(true)
      }).catch(() => {})
    }
    if (netPlugin?.addListener) {
      const netSub = netPlugin.addListener('networkStatusChange', (st: { connected?: boolean }) => {
        if (active) setOffline(st?.connected === false)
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
      html.style.backgroundColor = '#FBF9F3'
      body.classList.remove('bg-[#0B0F19]', 'text-white')
      body.style.backgroundColor = '#FBF9F3'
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

  useEffect(() => {
    if (typeof document === 'undefined' || !showCustomerBottomNav) return
    const prevPadding = document.body.style.paddingBottom
    document.body.style.paddingBottom = '76px'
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
          className={`fixed ${showCustomerBottomNav ? 'bottom-20' : 'bottom-4'} left-4 right-4 z-[9999] rounded-2xl px-4 py-3 shadow-2xl flex items-center justify-between gap-3 border ${
            appRole === 'customer'
              ? 'bg-white border-amber-300 text-gray-950'
              : 'bg-[#0A0C18] border-amber-400/50 text-white'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <WifiOff size={18} className="text-[#F8B018] shrink-0" />
            <div className="min-w-0">
              <div className={`text-xs font-black ${appRole === 'customer' ? 'text-gray-950' : 'text-white'}`}>
                No Internet Connection
              </div>
              <div className={`text-[11px] truncate ${appRole === 'customer' ? 'text-stone-600' : 'text-neutral-300'}`}>
                Cached tickets remain viewable; live bookings require internet.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => typeof window !== 'undefined' && window.location.reload()}
            className="px-3 py-1.5 rounded-xl bg-[#F8B018] text-gray-950 font-black text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <RefreshCw size={12} />
            <span>Retry</span>
          </button>
        </div>
      )}
      {showCustomerBottomNav && <NativeCustomerBottomNav />}
    </>
  )
}
