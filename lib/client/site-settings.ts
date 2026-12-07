'use client'

import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type BusinessSettings } from '@/lib/config/site-settings'

let cachedClientSettings: BusinessSettings | null = null
let pendingFetch: Promise<BusinessSettings> | null = null

export function normalizeTelHref(phone?: string): string {
  const digits = String(phone || '').replace(/[^\d+]/g, '')
  if (!digits) return 'tel:+919890066580'
  if (digits.startsWith('+')) return `tel:${digits}`
  const last10 = digits.slice(-10)
  return last10.length === 10 ? `tel:+91${last10}` : `tel:${digits}`
}

export function normalizeWhatsAppHref(phone?: string): string {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length >= 10) {
    return `https://wa.me/91${digits.slice(-10)}`
  }
  return 'https://wa.me/919890066580'
}

export function clearSiteSettingsClientCache() {
  cachedClientSettings = null
  pendingFetch = null
}

export function useSiteSettings(): BusinessSettings {
  const [settings, setSettings] = useState<BusinessSettings>(
    () => cachedClientSettings || DEFAULT_SETTINGS
  )

  useEffect(() => {
    let active = true

    const load = async () => {
      try {
        if (!pendingFetch) {
          pendingFetch = fetch('/api/settings', { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              const s = (d?.settings || DEFAULT_SETTINGS) as BusinessSettings
              cachedClientSettings = s
              return s
            })
            .catch(() => DEFAULT_SETTINGS)
            .finally(() => {
              pendingFetch = null
            })
        }
        const resolved = await pendingFetch
        if (active && resolved) {
          setSettings(resolved)
        }
      } catch {
        // Keep defaults cleanly
      }
    }

    load()
    return () => {
      active = false
    }
  }, [])

  return settings
}
