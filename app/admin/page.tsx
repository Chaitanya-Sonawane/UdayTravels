'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  BarChart3,
  BusFront,
  History,
  LayoutGrid,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Ticket as TicketIcon,
  XCircle,
} from 'lucide-react'
import { OfficeManualBookingConsole } from '@/components/admin/OfficeManualBookingConsole'
import { DefaultRouteSettingsSection } from '@/components/admin/DefaultRouteSettingsSection'
import { RouteDailyExplorerSection } from '@/components/admin/RouteDailyExplorerSection'
import { PassengerHistorySection } from '@/components/admin/PassengerHistorySection'
import { BusHiringSection } from '@/components/admin/BusHiringSection'
import { DriverAccessSection } from '@/components/admin/DriverAccessSection'
import { SiteSettingsEditorSection } from '@/components/admin/SiteSettingsEditorSection'
import { SecurityAlertsSection } from '@/components/admin/SecurityAlertsSection'
import {
  QuickOperationsDrawer,
  type QuickDrawerMode,
} from '@/components/admin/QuickOperationsDrawer'
import { todayIST } from '@/lib/time/ist'

type AdminSection =
  | 'manual'
  | 'routes'
  | 'explorer'
  | 'history'
  | 'hire'
  | 'driver'
  | 'settings'
  | 'security'

const SECTIONS: Array<{
  id: AdminSection
  label: string
  hint: string
  icon: React.ComponentType<{ size?: number }>
}> = [
  {
    id: 'manual',
    label: '1. Manual Office Booking',
    hint: 'Walk-in counter tickets & live bus seats',
    icon: TicketIcon,
  },
  {
    id: 'routes',
    label: '2. Bus Schedule & Seat Patterns',
    hint: 'Times, ticket prices & 55 / 44 / 33 layouts',
    icon: LayoutGrid,
  },
  {
    id: 'explorer',
    label: '3. Route, Seats & Revenue',
    hint: 'Daily occupancy, money split & passengers',
    icon: BarChart3,
  },
  {
    id: 'history',
    label: '4. Passenger History',
    hint: 'Separate booked & cancellation history lists',
    icon: History,
  },
  {
    id: 'hire',
    label: '5. Bus Hiring Desk',
    hint: 'Quotes, advance, bus/driver assignment, calendar & rates',
    icon: BusFront,
  },
  {
    id: 'driver',
    label: '6. Driver Access',
    hint: 'Generate 1h-gated Driver link, WhatsApp share & live preview',
    icon: ShieldCheck,
  },
  {
    id: 'settings',
    label: '7. App UI & Contacts',
    hint: 'Edit phone numbers, WhatsApp, email, address & hero text',
    icon: SlidersHorizontal,
  },
  {
    id: 'security',
    label: '8. Security Barrier',
    hint: 'Live intrusion alerts, threat blocking & IP quarantine',
    icon: ShieldAlert,
  },
]

export default function AdminPage() {
  const [section, setSection] = useState<AdminSection>('manual')
  const [defaultsVersion, setDefaultsVersion] = useState(0)
  const [drawerMode, setDrawerMode] = useState<QuickDrawerMode>(null)
  const [hireBadgeCount, setHireBadgeCount] = useState<number>(0)
  const [pendingRefundCount, setPendingRefundCount] = useState<number>(0)
  const [securityAlertsCount, setSecurityAlertsCount] = useState<number>(0)
  const [securityCriticalCount, setSecurityCriticalCount] = useState<number>(0)

  const refreshBadges = useCallback(async () => {
    try {
      const [hireRes, ovRes] = await Promise.allSettled([
        fetch('/api/admin/hire/count', { cache: 'no-store' }),
        fetch(`/api/admin/overview?date=${encodeURIComponent(todayIST())}`, {
          cache: 'no-store',
        }),
      ])
      if (hireRes.status === 'fulfilled' && hireRes.value.ok) {
        const j = await hireRes.value.json()
        setHireBadgeCount(Number(j?.requestedCount || 0))
      }
      if (ovRes.status === 'fulfilled' && ovRes.value.ok) {
        const j = await ovRes.value.json()
        setPendingRefundCount(Number(j?.totals?.pendingRefundsCount || 0))
        setSecurityAlertsCount(Number(j?.totals?.securityOpenAlertsCount || 0))
        setSecurityCriticalCount(Number(j?.totals?.securityCriticalAlertsCount || 0))
      }
    } catch {
      // Best-effort header badges
    }
  }, [])

  useEffect(() => {
    refreshBadges()
    const iv = setInterval(() => {
      void refreshBadges()
    }, 20_000)
    return () => clearInterval(iv)
  }, [refreshBadges])

  const activeMeta = SECTIONS.find((s) => s.id === section) || SECTIONS[0]!

  return (
    <main className="min-h-screen bg-[#F5F6F8] text-gray-950 font-jakarta pb-14">
      {/* Calm Two-Row Header: Row 1 Brand + Quick Tools, Row 2 Clean 3-Section Switcher */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-gray-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-14 flex items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0">
              <span
                className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-[11px] sm:text-sm flex items-center justify-center font-sans tracking-tight shadow-md transition-transform group-hover:scale-105 shrink-0"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
                UDAY <span className="text-[#F8B018]">TRAVELS</span>
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawerMode('cancellations')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-800 text-xs font-bold hover:border-rose-300 hover:bg-rose-50/60 hover:text-rose-900 transition-colors cursor-pointer"
              >
                <XCircle size={13} className="text-rose-500" />
                <span>Cancellations</span>
                {pendingRefundCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                    {pendingRefundCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setDrawerMode('hire')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-800 text-xs font-bold hover:border-amber-300 hover:bg-amber-50/70 transition-colors cursor-pointer"
              >
                <BusFront size={13} className="text-amber-600" />
                <span>Bus Hiring</span>
                {hireBadgeCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-[#F8B018] text-gray-950 text-[10px] font-black leading-none">
                    {hireBadgeCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSection('security')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  section === 'security'
                    ? 'border-rose-600 bg-rose-600 text-white shadow-xs'
                    : securityAlertsCount > 0
                    ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <ShieldAlert
                  size={13}
                  className={
                    section === 'security'
                      ? 'text-white'
                      : securityAlertsCount > 0
                      ? 'text-rose-600'
                      : 'text-emerald-600'
                  }
                />
                <span>Security</span>
                {securityAlertsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black leading-none">
                    {securityAlertsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setSection('driver')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                  section === 'driver'
                    ? 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                    : 'border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                <ShieldCheck size={13} className={section === 'driver' ? 'text-white' : 'text-emerald-700'} />
                <span>Driver Access</span>
              </button>
            </div>
          </div>

          <div className="py-2 border-t border-gray-100">
            <nav
              aria-label="Admin Console Sections"
              className="flex items-center gap-1.5 overflow-x-auto max-w-full"
            >
              {SECTIONS.map((item) => {
                const Icon = item.icon
                const active = section === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition-all ${
                      active
                        ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                        : 'text-gray-600 hover:bg-gray-100 hover:text-gray-950'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Persistent Live Security Barrier Threat Alert Banner */}
      {securityAlertsCount > 0 && section !== 'security' && (
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="rounded-2xl bg-rose-50 border border-rose-300 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-rose-900">
              <ShieldAlert size={18} className="text-rose-600 shrink-0" />
              <div className="text-xs sm:text-sm font-extrabold">
                Security Barrier Alert: {securityAlertsCount} external threat attempt(s) blocked
                {securityCriticalCount > 0 ? ` (${securityCriticalCount} critical/high)` : ''}.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSection('security')}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition"
            >
              Inspect Security Alerts
            </button>
          </div>
        </div>
      )}

      {section === 'manual' ? (
        <OfficeManualBookingConsole key={defaultsVersion} embedded />
      ) : section === 'routes' ? (
        <DefaultRouteSettingsSection
          onSaved={() => setDefaultsVersion((v) => v + 1)}
        />
      ) : section === 'explorer' ? (
        <RouteDailyExplorerSection
          key={defaultsVersion}
          onPendingRefundsCount={setPendingRefundCount}
        />
      ) : section === 'history' ? (
        <PassengerHistorySection onCancelled={refreshBadges} />
      ) : section === 'hire' ? (
        <BusHiringSection onBadgeRefresh={refreshBadges} />
      ) : section === 'driver' ? (
        <DriverAccessSection />
      ) : section === 'security' ? (
        <SecurityAlertsSection onCountsChanged={refreshBadges} />
      ) : (
        <SiteSettingsEditorSection />
      )}

      <QuickOperationsDrawer
        mode={drawerMode}
        onClose={() => setDrawerMode(null)}
        onCountsChanged={refreshBadges}
        onOpenFullHire={() => {
          setDrawerMode(null)
          setSection('hire')
        }}
      />
    </main>
  )
}
