'use client'

import React from 'react'
import { Languages } from 'lucide-react'
import { useUserLanguage, type UserLang } from '@/lib/i18n/user-language'

interface LanguageToggleProps {
  variant?: 'dark' | 'light'
  compact?: boolean
  className?: string
}

export function LanguageToggle({ variant = 'light', compact = false, className = '' }: LanguageToggleProps) {
  const { lang, setLang, toggleLang } = useUserLanguage()

  const isDark = variant === 'dark'

  // Compact mode renders a single sleek 1-tap pill so mobile & desktop navbars never crowd or wrap
  if (compact) {
    const nextLabel = lang === 'en' ? 'मराठी' : 'EN'
    const compactStyle = isDark
      ? 'bg-white/12 hover:bg-white/20 border border-white/20 text-white shadow-xs backdrop-blur-sm'
      : 'bg-gray-100 hover:bg-amber-50 border border-gray-200 hover:border-amber-300 text-gray-900 shadow-2xs'

    return (
      <button
        type="button"
        onClick={toggleLang}
        aria-label={lang === 'en' ? 'Switch to Marathi (मराठी मध्ये पहा)' : 'Switch to English'}
        title={lang === 'en' ? 'Switch to Easy Marathi' : 'Switch to English'}
        className={`uday-lang-toggle inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-95 ${compactStyle} ${className}`}
      >
        <Languages size={13} className={isDark ? 'text-[#F8B018] shrink-0' : 'text-[#D97706] shrink-0'} />
        <span>{nextLabel}</span>
      </button>
    )
  }

  const baseWrapper = isDark
    ? 'inline-flex items-center rounded-xl bg-white/10 border border-white/15 p-0.5 backdrop-blur-sm whitespace-nowrap shrink-0'
    : 'inline-flex items-center rounded-xl bg-gray-100 border border-gray-200 p-0.5 whitespace-nowrap shrink-0'

  const getBtnClass = (code: UserLang) => {
    const active = lang === code
    const pad = 'px-2.5 py-1 text-xs'
    if (active) {
      return `uday-lang-toggle ${pad} rounded-[10px] font-bold transition-all cursor-pointer ${
        isDark ? 'bg-[#F8B018] text-black shadow-sm' : 'bg-gray-900 text-white shadow-sm'
      }`
    }
    return `uday-lang-toggle ${pad} rounded-[10px] font-semibold transition-all cursor-pointer ${
      isDark ? 'text-white/80 hover:text-white' : 'text-gray-600 hover:text-gray-900'
    }`
  }

  return (
    <div
      role="group"
      aria-label="Language selection / भाषा निवडा"
      className={`${baseWrapper} ${className}`}
    >
      <span className={`pl-2 pr-1 hidden sm:inline-flex items-center ${isDark ? 'text-white/65' : 'text-gray-400'}`}>
        <Languages size={13} />
      </span>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={getBtnClass('en')}
      >
        English
      </button>
      <button
        type="button"
        onClick={() => setLang('mr')}
        aria-pressed={lang === 'mr'}
        className={getBtnClass('mr')}
      >
        मराठी
      </button>
    </div>
  )
}
