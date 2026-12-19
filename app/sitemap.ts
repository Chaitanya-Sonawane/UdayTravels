import type { MetadataRoute } from 'next'
import { getPublicAppUrl } from '@/lib/config/site-url'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getPublicAppUrl()
  const lastModified = new Date()

  const publicRoutes: Array<{
    path: string
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']
    priority: number
  }> = [
    { path: '', changeFrequency: 'daily', priority: 1.0 },
    { path: '/availability', changeFrequency: 'hourly', priority: 0.9 },
    { path: '/hire', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/track', changeFrequency: 'daily', priority: 0.7 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/help', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/contact', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/policies', changeFrequency: 'monthly', priority: 0.5 },
    { path: '/offers', changeFrequency: 'weekly', priority: 0.5 },
    { path: '/gift-cards', changeFrequency: 'monthly', priority: 0.4 },
  ]

  return publicRoutes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }))
}
