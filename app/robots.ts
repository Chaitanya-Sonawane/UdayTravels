import type { MetadataRoute } from 'next'
import { getPublicAppUrl } from '@/lib/config/site-url'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getPublicAppUrl()

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/driver',
        '/api/',
        '/booking',
        '/payment',
        '/passengers',
        '/review',
        '/seats',
        '/account',
        '/bookings',
        '/profile',
        '/wallet',
        '/ticket/',
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
