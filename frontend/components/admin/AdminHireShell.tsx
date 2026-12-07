'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Bus,
  CalendarDays,
  ChevronLeft,
  ClipboardList,
  IndianRupee,
  LayoutDashboard,
  ShieldCheck,
} from 'lucide-react'

interface AdminHireShellProps {
  title: string
  subtitle?: string
  requestedCountOverride?: number | null
  headerActions?: React.ReactNode
  children: React.ReactNode
}

export default function AdminHireShell({
  title,
  subtitle,
  requestedCountOverride,
  headerActions,
  children,
}: AdminHireShellProps) {
  const pathname = usePathname()
  const [badgeCount, setBadgeCount] = useState<number>(0)

  useEffect(() => {
    if (typeof requestedCountOverride === 'number') {
      setBadgeCount(requestedCountOverride)
      return
    }
    let active = true
    fetch('/api/admin/hire/count', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.requestedCount === 'number') {
          setBadgeCount(data.requestedCount)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [requestedCountOverride, pathname])

  const displayCount =
    typeof requestedCountOverride === 'number' ? requestedCountOverride : badgeCount

  const navItems = [
    {
      href: '/admin',
      label: 'Operations Hub',
      icon: LayoutDashboard,
      active: pathname === '/admin',
      badge: null as number | null,
    },
    {
      href: '/admin/hire',
      label: 'Bus Hire Requests',
      icon: ClipboardList,
      active: pathname === '/admin/hire' || pathname?.startsWith('/admin/hire/HR_'),
      badge: displayCount,
    },
    {
      href: '/admin/hire/calendar',
      label: 'Hire Fleet Calendar',
      icon: CalendarDays,
      active: pathname === '/admin/hire/calendar',
      badge: null,
    },
    {
      href: '/admin/hire/rates',
      label: 'Rate Card & Distances',
      icon: IndianRupee,
      active: pathname === '/admin/hire/rates',
      badge: null,
    },
  ]

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] text-gray-900 flex flex-col">
      {/* Top Admin Header matching Uday Travels Admin Theme */}
      <header className="sticky top-0 z-30 bg-[#0B0F19] text-white border-b border-white/10 px-4 lg:px-8 h-16 flex items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 text-white hover:text-[#F8B018] transition-colors shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#F8B018] text-black font-black flex items-center justify-center text-xs shadow-xs">
              UT
            </span>
            <span className="font-black text-sm tracking-tight hidden sm:inline">
              UDAY <span className="text-[#F8B018]">ADMIN</span>
            </span>
          </Link>
          <span className="text-white/30 hidden sm:inline">/</span>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate flex items-center gap-2">
              <Bus size={16} className="text-[#F8B018] shrink-0" />
              <span className="truncate">{title}</span>
            </h1>
            {subtitle && (
              <p className="text-[11px] text-white/60 truncate hidden md:block">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {headerActions}
          <Link
            href="/hire"
            target="_blank"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white border border-white/15 transition-colors"
          >
            <span>Public /hire</span>
          </Link>
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
            <ShieldCheck size={13} />
            <span>Admin</span>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Strip */}
      <nav className="lg:hidden bg-white border-b border-gray-200 px-3 py-2 flex items-center gap-2 overflow-x-auto">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                item.active
                  ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Icon size={14} />
              <span>{item.label}</span>
              {typeof item.badge === 'number' && (
                <span
                  className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    item.active ? 'bg-black text-[#F8B018]' : 'bg-[#F8B018] text-black'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Full-Width Desktop Sidebar + Fluid Main Canvas (zero wasted side space) */}
      <div className="flex-1 w-full flex flex-col lg:flex-row">
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-gray-200 p-4 justify-between">
          <div className="space-y-1.5">
            <div className="px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-gray-400">
              Bus Hire Management
            </div>
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                    item.active
                      ? 'bg-[#0B0F19] text-white shadow-sm'
                      : 'text-gray-700 hover:bg-amber-50 hover:text-gray-950'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      size={16}
                      className={item.active ? 'text-[#F8B018]' : 'text-gray-500'}
                    />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                        item.badge > 0
                          ? 'bg-[#F8B018] text-black'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>

          <div className="pt-4 border-t border-gray-100 space-y-2">
            <Link
              href="/admin"
              className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-gray-600 hover:text-gray-950 hover:bg-gray-100 transition-colors"
            >
              <ChevronLeft size={14} />
              <span>Daily Route Scheduler</span>
            </Link>
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
