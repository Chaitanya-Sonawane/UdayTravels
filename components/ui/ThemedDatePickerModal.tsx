'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useUserLanguage } from '@/lib/i18n/user-language'

export interface ThemedDatePickerModalProps {
  isOpen: boolean
  onClose: () => void
  selectedDate: string | null
  onSelectDate: (date: string) => void
  minDate?: string // YYYY-MM-DD
  maxDate?: string // YYYY-MM-DD
  title?: string
  routeContext?: string
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const MONTH_NAMES_MR = [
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

const WEEKDAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const WEEKDAY_NAMES_MR = ['रवि', 'सोम', 'मंगळ', 'बुध', 'गुरु', 'शुक्र', 'शनि']

function formatToYYYYMMDD(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseYYYYMMDD(str: string): Date {
  const parts = str.split('-').map(Number)
  const year = parts[0] ?? new Date().getFullYear()
  const month = parts[1] ?? 1
  const day = parts[2] ?? 1
  return new Date(year, month - 1, day)
}

function formatDisplayDate(dateStr: string): string {
  try {
    const d = parseYYYYMMDD(dateStr)
    return d.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return dateStr
  }
}

export function ThemedDatePickerModal({
  isOpen,
  onClose,
  selectedDate,
  onSelectDate,
  minDate,
  maxDate,
  title,
}: ThemedDatePickerModalProps) {
  const { isMr } = useUserLanguage()
  const displayTitle = title || (isMr ? 'प्रवासाची तारीख निवडा' : 'Select Date of Journey')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const todayStr = useMemo(() => formatToYYYYMMDD(new Date()), [])
  const effectiveMin = minDate || todayStr

  const effectiveMax = useMemo(() => {
    if (maxDate) return maxDate
    const d = new Date()
    d.setDate(d.getDate() + 60)
    return formatToYYYYMMDD(d)
  }, [maxDate])

  const [draftDate, setDraftDate] = useState<string>(selectedDate || todayStr)

  const [viewYear, setViewYear] = useState<number>(() => {
    const initial = selectedDate ? parseYYYYMMDD(selectedDate) : new Date()
    return initial.getFullYear()
  })

  const [viewMonth, setViewMonth] = useState<number>(() => {
    const initial = selectedDate ? parseYYYYMMDD(selectedDate) : new Date()
    return initial.getMonth()
  })

  useEffect(() => {
    if (isOpen) {
      const active = selectedDate || todayStr
      setDraftDate(active)
      const d = parseYYYYMMDD(active)
      setViewYear(d.getFullYear())
      setViewMonth(d.getMonth())
    }
  }, [isOpen, selectedDate, todayStr])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const canGoPrev = useMemo(() => {
    const minD = parseYYYYMMDD(effectiveMin)
    const minYear = minD.getFullYear()
    const minMonth = minD.getMonth()
    return viewYear > minYear || (viewYear === minYear && viewMonth > minMonth)
  }, [viewYear, viewMonth, effectiveMin])

  const canGoNext = useMemo(() => {
    const maxD = parseYYYYMMDD(effectiveMax)
    const maxYear = maxD.getFullYear()
    const maxMonth = maxD.getMonth()
    return viewYear < maxYear || (viewYear === maxYear && viewMonth < maxMonth)
  }, [viewYear, viewMonth, effectiveMax])

  const handlePrevMonth = () => {
    if (!canGoPrev) return
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((prev) => prev - 1)
    } else {
      setViewMonth((prev) => prev - 1)
    }
  }

  const handleNextMonth = () => {
    if (!canGoNext) return
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((prev) => prev + 1)
    } else {
      setViewMonth((prev) => prev + 1)
    }
  }

  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(viewYear, viewMonth, 1).getDay()
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate()

    const days: Array<{
      dateStr: string
      dayNum: number
      isCurrentMonth: boolean
      isDisabled: boolean
      isToday: boolean
    }> = []

    for (let i = 0; i < firstDayIndex; i++) {
      days.push({
        dateStr: `pad-start-${i}`,
        dayNum: 0,
        isCurrentMonth: false,
        isDisabled: true,
        isToday: false,
      })
    }

    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const isDisabled = dateStr < effectiveMin || dateStr > effectiveMax
      days.push({
        dateStr,
        dayNum: d,
        isCurrentMonth: true,
        isDisabled,
        isToday: dateStr === todayStr,
      })
    }

    const remaining = (7 - (days.length % 7)) % 7
    for (let i = 0; i < remaining; i++) {
      days.push({
        dateStr: `pad-end-${i}`,
        dayNum: 0,
        isCurrentMonth: false,
        isDisabled: true,
        isToday: false,
      })
    }

    return days
  }, [viewYear, viewMonth, effectiveMin, effectiveMax, todayStr])

  const tomorrowStr = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return formatToYYYYMMDD(d)
  }, [])

  const dayAfterStr = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 2)
    return formatToYYYYMMDD(d)
  }, [])

  const pickAndClose = (val: string) => {
    if (val < effectiveMin || val > effectiveMax) return
    setDraftDate(val)
    onSelectDate(val)
    onClose()
  }

  if (!isOpen) return null

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[340px] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden text-slate-900 select-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Compact Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#F8B018]/20 text-amber-700 flex items-center justify-center">
              <CalendarDays size={16} />
            </span>
            <h3 className="text-sm font-bold text-slate-900 m-0">{displayTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isMr ? 'कॅलेंडर बंद करा' : 'Close calendar'}
            className="w-7 h-7 rounded-full hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center transition-colors cursor-pointer bg-transparent border-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Simple Quick Chips */}
        <div className="grid grid-cols-3 gap-1.5 px-4 pt-3">
          {[
            { label: isMr ? 'आज' : 'Today', value: todayStr },
            { label: isMr ? 'उद्या' : 'Tomorrow', value: tomorrowStr },
            { label: isMr ? 'परवा' : 'Day After', value: dayAfterStr },
          ].map((chip) => {
            const active = draftDate === chip.value
            const disabled = chip.value < effectiveMin || chip.value > effectiveMax
            return (
              <button
                key={chip.label}
                type="button"
                disabled={disabled}
                onClick={() => pickAndClose(chip.value)}
                className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#F8B018] text-slate-950 shadow-2xs'
                    : 'bg-slate-100 hover:bg-amber-50 text-slate-700 border border-slate-200/80'
                }`}
              >
                {chip.label}
              </button>
            )
          })}
        </div>

        {/* Month Navigation */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            disabled={!canGoPrev}
            aria-label={isMr ? 'मागील महिना' : 'Previous month'}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer bg-white"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="text-sm font-extrabold text-slate-900">
            {(isMr ? MONTH_NAMES_MR : MONTH_NAMES)[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            disabled={!canGoNext}
            aria-label={isMr ? 'पुढचा महिना' : 'Next month'}
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center transition-colors cursor-pointer bg-white"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Weekday Header */}
        <div className="grid grid-cols-7 gap-1 px-4 pb-1 text-center">
          {(isMr ? WEEKDAY_NAMES_MR : WEEKDAY_NAMES).map((w, idx) => (
            <span
              key={w}
              className={`text-[11px] font-bold py-1 ${
                idx === 0 ? 'text-amber-600' : 'text-slate-400'
              }`}
            >
              {w}
            </span>
          ))}
        </div>

        {/* Simple Clean Days Grid */}
        <div className="grid grid-cols-7 gap-1 px-4 pb-4">
          {calendarDays.map((cell) => {
            if (!cell.isCurrentMonth) {
              return <div key={cell.dateStr} className="h-9" />
            }

            const isSelected = cell.dateStr === draftDate

            return (
              <button
                key={cell.dateStr}
                type="button"
                disabled={cell.isDisabled}
                onClick={() => pickAndClose(cell.dateStr)}
                aria-label={formatDisplayDate(cell.dateStr)}
                className={`h-9 rounded-lg text-sm font-bold flex items-center justify-center relative transition-colors cursor-pointer border-0 ${
                  isSelected
                    ? 'bg-[#F8B018] text-slate-950 font-black shadow-xs'
                    : cell.isDisabled
                    ? 'text-slate-300 bg-transparent cursor-not-allowed'
                    : cell.isToday
                    ? 'bg-amber-50 text-amber-900 ring-1 ring-[#F8B018]/70 hover:bg-amber-100'
                    : 'text-slate-800 bg-transparent hover:bg-slate-100'
                }`}
              >
                <span>{cell.dayNum}</span>
                {cell.isToday && !isSelected && (
                  <span className="w-1 h-1 rounded-full bg-[#F8B018] absolute bottom-1 left-1/2 -translate-x-1/2" />
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )

  if (mounted && typeof document !== 'undefined') {
    return createPortal(modalContent, document.body)
  }

  return modalContent
}

export default ThemedDatePickerModal
