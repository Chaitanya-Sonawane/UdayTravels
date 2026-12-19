const DEFAULT_PUBLIC_APP_URL = 'https://udaytravels.com'

/**
 * Resolves the canonical public web origin for metadata, sitemaps, and robots directives.
 */
export function getPublicAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim()
  if (!configured) return DEFAULT_PUBLIC_APP_URL
  try {
    return new URL(configured).origin
  } catch {
    return DEFAULT_PUBLIC_APP_URL
  }
}
