import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import {
  Archivo_Black,
  Chakra_Petch,
  Inter,
  Noto_Sans_Devanagari,
  Plus_Jakarta_Sans,
} from 'next/font/google'
import { UserLanguageProvider } from '@/lib/i18n/user-language'
import { SmoothScrollProvider } from '@/components/animations/SmoothScrollProvider'
import { CapacitorAppBootstrap } from '@/components/native/CapacitorAppBootstrap'
import { OnboardingTourProvider } from '@/components/onboarding/OnboardingTourProvider'
import { getPublicAppUrl } from '@/lib/config/site-url'
import './globals.css'

const interFont = Inter({
  subsets: ['latin'],
  variable: '--next-font-inter',
  display: 'swap',
})

const jakartaFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--next-font-jakarta',
  display: 'swap',
})

const chakraFont = Chakra_Petch({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--next-font-chakra',
  display: 'swap',
})

const archivoBlackFont = Archivo_Black({
  subsets: ['latin'],
  weight: '400',
  variable: '--next-font-archivo',
  display: 'swap',
})

const devanagariFont = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--next-font-devanagari',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL(getPublicAppUrl()),
  title: 'Uday Travels — Make the road yours',
  description: 'Thoughtfully timed travel from Pune to Ahilyanagar. Book your next journey with Uday Travels.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'Uday Travels — Make the road yours',
    description: 'Thoughtfully timed travel between Ahilyanagar and Pune. Book confirmed seats online with Uday Travels.',
    url: '/',
    siteName: 'Uday Travels',
    type: 'website',
    locale: 'en_IN',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Uday Travels — Make the road yours',
    description: 'Book daily Ahilyanagar ⇄ Pune bus seats with Uday Travels.',
  },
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
    <html
      lang="en"
      translate="no"
      className={`${interFont.variable} ${jakartaFont.variable} ${chakraFont.variable} ${archivoBlackFont.variable} ${devanagariFont.variable} dark bg-[#0B0F19] notranslate`}
    >
      <body className="antialiased bg-[#0B0F19] text-white overflow-x-clip min-h-screen">
        <UserLanguageProvider>
          <CapacitorAppBootstrap />
          <SmoothScrollProvider>
            <OnboardingTourProvider>{children}</OnboardingTourProvider>
          </SmoothScrollProvider>
        </UserLanguageProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
