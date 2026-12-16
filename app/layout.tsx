import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { UserLanguageProvider } from '@/lib/i18n/user-language'
import { SmoothScrollProvider } from '@/components/animations/SmoothScrollProvider'
import { CapacitorAppBootstrap } from '@/components/native/CapacitorAppBootstrap'
import './globals.css'

const PRELOAD_VISUAL_ASSETS = [
  '/images/features/fleet-bus.jpg',
  '/images/features/travel-companion.jpg',
  '/images/features/in-bus-comfort.jpg',
  '/images/features/gps-tracking.jpg',
  '/images/features/women-safe-seating.jpg',
  '/images/sections/about-bus-white-theme.png',
  '/images/sections/support-passenger-white-theme.png',
  '/images/sections/policy-refund-white-theme.png',
  '/images/sections/contact-office-white-theme.png',
]

export const metadata: Metadata = {
  title: 'Uday Travels — Make the road yours',
  description: 'Thoughtfully timed travel from Pune to Ahilyanagar. Book your next journey with Uday Travels.',
  generator: 'v0.app',
  other: {
    google: 'notranslate',
  },
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" translate="no" className="dark bg-[#0B0F19] notranslate">
      <body className="antialiased bg-[#0B0F19] text-white overflow-x-clip min-h-screen">
        <UserLanguageProvider>
          <CapacitorAppBootstrap />
          <SmoothScrollProvider preloadImages={PRELOAD_VISUAL_ASSETS}>
            {children}
          </SmoothScrollProvider>
        </UserLanguageProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
