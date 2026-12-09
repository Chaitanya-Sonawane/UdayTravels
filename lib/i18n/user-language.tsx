'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'

export type UserLang = 'en' | 'mr'

const STORAGE_KEY = 'uday_user_lang'
const LANG_EVENT = 'uday-user-lang-change'

interface UserLanguageContextValue {
  lang: UserLang
  setLang: (next: UserLang) => void
  toggleLang: () => void
  isMr: boolean
}

const UserLanguageContext = createContext<UserLanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  isMr: false,
})

export function UserLanguageProvider({
  children,
  initialLang = 'en',
}: {
  children: React.ReactNode
  initialLang?: UserLang
}) {
  // Always initialize to 'en' by default so SSR and initial hydration match cleanly
  const [lang, setLangState] = useState<UserLang>(initialLang)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      const normalized: UserLang = saved === 'mr' ? 'mr' : 'en'
      setLangState(normalized)
      document.documentElement.lang = normalized
      if (saved && saved !== normalized) {
        window.localStorage.setItem(STORAGE_KEY, normalized)
      }
    } catch {
      // Ignore storage access errors in private mode
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'en' || e.newValue === 'mr')) {
        setLangState(e.newValue)
        document.documentElement.lang = e.newValue
      }
    }

    const onCustom = (e: Event) => {
      const next = (e as CustomEvent<UserLang>).detail
      if (next === 'en' || next === 'mr') {
        setLangState(next)
        document.documentElement.lang = next
      }
    }

    window.addEventListener('storage', onStorage)
    window.addEventListener(LANG_EVENT, onCustom)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(LANG_EVENT, onCustom)
    }
  }, [])

  const setLang = useCallback((next: UserLang) => {
    setLangState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
      document.documentElement.lang = next
      window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: next }))
    } catch {
      // Ignore storage write errors
    }
  }, [])

  const toggleLang = useCallback(() => {
    setLang(lang === 'en' ? 'mr' : 'en')
  }, [lang, setLang])

  const value = useMemo(
    () => ({
      lang,
      setLang,
      toggleLang,
      isMr: lang === 'mr',
    }),
    [lang, setLang, toggleLang]
  )

  return <UserLanguageContext.Provider value={value}>{children}</UserLanguageContext.Provider>
}

export function useUserLanguage() {
  return useContext(UserLanguageContext)
}

/**
 * Helper to choose English or Marathi string inline cleanly.
 */
export function pickLang<T>(lang: UserLang, en: T, mr: T): T {
  return lang === 'mr' ? mr : en
}

/**
 * Easy Marathi translations for common city/route/stop labels.
 */
export function cityLabel(city: string | undefined | null, lang: UserLang): string {
  const raw = String(city || '').trim()
  if (!raw || lang !== 'mr') return raw
  const lower = raw.toLowerCase()
  if (lower.includes('ahilyanagar') || lower.includes('ahmednagar')) return 'अहिल्यानगर'
  if (lower.includes('pune')) return 'पुणे'
  if (lower.includes('shivajinagar')) return 'शिवाजीनगर'
  if (lower.includes('swargate')) return 'स्वारगेट'
  if (lower.includes('wagholi')) return 'वाघोली'
  if (lower.includes('shirur')) return 'शिरूर'
  if (lower.includes('supa')) return 'सुपा'
  if (lower.includes('shikrapur')) return 'शिक्रापूर'
  if (lower.includes('kharadi')) return 'खराडी'
  if (lower.includes('viman nagar')) return 'विमान नगर'
  if (lower.includes('yerwada')) return 'येरवडा'
  if (lower.includes('chandani chowk')) return 'चांदणी चौक'
  if (lower.includes('kothrud')) return 'कोथरूड'
  if (lower.includes('tarkari') || lower.includes('maliwada')) return 'माळीवाडा'
  if (lower.includes('kotla')) return 'कोतला स्टँड'
  if (lower.includes('kedgaon')) return 'केडगाव'
  return raw
}

/**
 * Translate formatted departure/date strings nicely for Marathi readers.
 */
export function dateLabel(ymd: string | undefined | null, lang: UserLang): string {
  const raw = String(ymd || '').trim()
  if (!raw) return ''
  const parts = raw.split('-').map(Number)
  if (parts.length !== 3 || parts.some(isNaN)) return raw
  const [y, m, d] = parts
  if (y === undefined || m === undefined || d === undefined) return raw
  const dt = new Date(y, m - 1, d)
  if (lang === 'mr') {
    const days = ['रविवार', 'सोमवार', 'मंगळवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार']
    const months = [
      'जानेवारी',
      'फेब्रुवारी',
      'मार्च',
      'एप्रिल',
      'मे',
      'जून',
      'जुलै',
      'ऑगस्ट',
      'सप्टेंबर',
      'ऑक्टोबर',
      'नोव्हेंबर',
      'डिसेंबर',
    ]
    return `${days[dt.getDay()]}, ${d} ${months[dt.getMonth()]} ${y}`
  }
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${days[dt.getDay()]}, ${String(d).padStart(2, '0')} ${months[dt.getMonth()]} ${y}`
}

export function seatTypeLabel(type: string | undefined | null, lang: UserLang): string {
  const raw = String(type || '').trim()
  if (lang !== 'mr') return raw
  const lower = raw.toLowerCase()
  if (lower === 'seater') return 'आसन (सीटर)'
  if (lower === 'sleeper') return 'स्लीपर (झोपण्याची सीट)'
  if (lower === 'lower') return 'खालची सीट'
  if (lower === 'upper') return 'वरची सीट'
  return raw
}

export function bookingStatusLabel(status: string | undefined | null, lang: UserLang): string {
  const raw = String(status || '').trim()
  if (lang !== 'mr') return raw
  const upper = raw.toUpperCase()
  if (upper === 'CONFIRMED') return 'पक्के तिकीट'
  if (upper === 'CANCELLED') return 'रद्द केलेले'
  if (upper === 'PENDING') return 'प्रतीक्षेत'
  if (upper === 'USED' || upper === 'BOARDED') return 'प्रवास पूर्ण'
  return raw
}
