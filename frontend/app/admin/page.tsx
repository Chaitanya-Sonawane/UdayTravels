'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { DailyRouteBusScheduler } from '@/components/admin/DailyRouteBusScheduler'
import { ManualCounterBooking } from '@/components/admin/ManualCounterBooking'
import { RouteWisePassengerSheet } from '@/components/admin/RouteWisePassengerSheet'
import { PassengerManifestDispatch } from '@/components/admin/PassengerManifestDispatch'
import { TicketLookupAndOverrides } from '@/components/admin/TicketLookupAndOverrides'
import { PaymentTransactionsLedger } from '@/components/admin/PaymentTransactionsLedger'
import { TicketCancellationsLedger } from '@/components/admin/TicketCancellationsLedger'
import { DriverLinkManager } from '@/components/admin/DriverLinkManager'
import { ThemedDatePickerModal } from '@/components/ui/ThemedDatePickerModal'
import {
  Calendar,
  Armchair,
  ClipboardList,
  Search,
  ArrowRight,
  Route,
  Receipt,
  RotateCcw,
  Link2,
  Bus,
  CalendarDays,
  IndianRupee,
  Users,
  UserCheck,
  RefreshCw,
  Ban,
} from 'lucide-react'
import { RouteId } from '@/lib/config/routes'
import { todayIST } from '@/lib/time/ist'
import type { OverviewRouteSummary } from '@/app/api/admin/overview/route'

type AdminTab =
  | 'scheduler'
  | 'counter'
  | 'routesheet'
  | 'manifest'
  | 'driver'
  | 'lookup'
  | 'payments'
  | 'cancellations'

interface OverviewPayload {
  date: string
  routes: {
    AHM_PUN: OverviewRouteSummary
    PUN_AHM: OverviewRouteSummary
  }
  totals: {
    totalBuses: number
    totalCapacity: number
    totalBooked: number
    totalAvailable: number
    totalConfirmedPassengers: number
    totalBoarded: number
    totalPending: number
    totalRevenueInr: number
    totalCancelledOnDate: number
    totalCancellationsAllTime: number
    pendingRefundsCount: number
  }
}

function getNextDate(base: string, days = 1): string {
  const d = new Date(`${base}T12:00:00+05:30`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

export default function AdminPage() {
  const today = useMemo(() => todayIST(), [])
  const tomorrow = useMemo(() => getNextDate(today, 1), [today])

  const [activeTab, setActiveTab] = useState<AdminTab>('scheduler')
  const [overviewDate, setOverviewDate] = useState<string>(today)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [overview, setOverview] = useState<OverviewPayload | null>(null)
  const [loadingOverview, setLoadingOverview] = useState(false)

  // Deep-link filter state passed into child tabs
  const [selectedTripForSeats, setSelectedTripForSeats] = useState<any>(null)
  const [selectedDateForSeats, setSelectedDateForSeats] = useState<string>(today)
  const [selectedRouteForSeats, setSelectedRouteForSeats] = useState<RouteId>('AHM_PUN')
  const [routeSheetRoute, setRouteSheetRoute] = useState<RouteId>('AHM_PUN')
  const [routeSheetDate, setRouteSheetDate] = useState<string>(today)
  const [routeSheetTripId, setRouteSheetTripId] = useState<string>('ALL')
  const [cancelInitialDate, setCancelInitialDate] = useState<string>('ALL')
  const [cancelInitialRoute, setCancelInitialRoute] = useState<string>('ALL')

  const [hireStats, setHireStats] = useState<{
    requestedCount: number
    quotedCount: number
    upcomingNext7DaysCount: number
    monthlyRevenueInr: number
  } | null>(null)

  const fetchOverview = useCallback(async (targetDate: string) => {
    setLoadingOverview(true)
    try {
      const res = await fetch(`/api/admin/overview?date=${encodeURIComponent(targetDate)}`, {
        cache: 'no-store',
      })
      const data = await res.json()
      if (res.ok && data?.success) {
        setOverview(data)
      }
    } catch {
      // Safe fallback
    } finally {
      setLoadingOverview(false)
    }
  }, [])

  useEffect(() => {
    fetchOverview(overviewDate)
  }, [overviewDate, fetchOverview])

  useEffect(() => {
    let active = true
    fetch('/api/admin/hire/count?withStats=1', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.stats) {
          setHireStats(data.stats)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const handleSelectTripForSeats = (trip: any, date: string, route: RouteId) => {
    setSelectedTripForSeats(trip)
    setSelectedDateForSeats(date)
    setSelectedRouteForSeats(route)
    setActiveTab('counter')
  }

  const jumpToRoutePassengers = (routeId: RouteId, tripId = 'ALL') => {
    setRouteSheetRoute(routeId)
    setRouteSheetDate(overviewDate)
    setRouteSheetTripId(tripId)
    setActiveTab('routesheet')
  }

  const jumpToRouteCancellations = (routeId: string, date = 'ALL') => {
    setCancelInitialRoute(routeId)
    setCancelInitialDate(date)
    setActiveTab('cancellations')
  }

  const totals = overview?.totals

  return (
    <main className="min-h-screen bg-[#F3F4F6] text-[#111827] selection:bg-[#F8B018] selection:text-white pb-20">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur-md px-4 py-3.5 sm:px-6 lg:px-8 shadow-xs">
        <div className="w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-2.5 group" title="Uday Travels Home">
              <span
                className="h-9 w-9 bg-[#F8B018] font-black flex items-center justify-center font-sans text-sm rounded-xl shadow-xs"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-wider text-base text-gray-900 leading-tight">
                  UDAY TRAVELS
                </span>
                <span className="text-[10px] text-[#92400E] bg-[#FEF3C7] px-2 py-0.5 rounded-full uppercase tracking-wider font-mono font-bold">
                  Admin Operations
                </span>
              </div>
            </a>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Sync Active
            </div>
            <a
              href="/availability"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl transition-colors"
            >
              <span>Booking Portal</span>
              <ArrowRight size={12} />
            </a>
          </div>
        </div>
      </header>

      {/* Main Container - Full Width on Laptop */}
      <div className="w-full px-4 py-5 sm:px-6 lg:px-8 space-y-5">
        {/* Daily Route Operations Overview Command Center */}
        <section className="bg-white border border-gray-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-gray-100">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-700 block">
                Daily Route &amp; Passenger Command Center
              </span>
              <h1 className="text-lg sm:text-xl font-black text-gray-950 tracking-tight m-0">
                Route Load, Boarding &amp; Cancellations Overview
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setOverviewDate(today)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    overviewDate === today
                      ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Today ({today})
                </button>
                <button
                  type="button"
                  onClick={() => setOverviewDate(tomorrow)}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    overviewDate === tomorrow
                      ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarOpen(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 flex items-center gap-1 cursor-pointer"
                  title="Pick custom date"
                >
                  <Calendar size={13} />
                  {overviewDate !== today && overviewDate !== tomorrow && (
                    <span className="font-mono">{overviewDate}</span>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => fetchOverview(overviewDate)}
                disabled={loadingOverview}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-800 cursor-pointer transition-colors"
              >
                <RefreshCw size={13} className={loadingOverview ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* 4 Headline KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => jumpToRoutePassengers('AHM_PUN')}
              className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 hover:border-amber-400 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-900">
                <span>Confirmed Passengers</span>
                <Users size={14} className="text-amber-700" />
              </div>
              <div className="text-2xl font-black text-gray-950 mt-1">
                {totals ? totals.totalConfirmedPassengers : '—'}
              </div>
              <div className="text-[11px] text-amber-800 font-semibold mt-0.5">
                {totals ? `${totals.totalBooked}/${totals.totalCapacity} seats occupied` : 'Loading...'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => jumpToRoutePassengers('AHM_PUN')}
              className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 hover:border-emerald-400 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                <span>Boarded Progress</span>
                <UserCheck size={14} className="text-emerald-700" />
              </div>
              <div className="text-2xl font-black text-gray-950 mt-1">
                {totals ? `${totals.totalBoarded}/${totals.totalConfirmedPassengers}` : '—'}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                {totals ? `${totals.totalPending} remaining to board` : 'Loading...'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 hover:border-blue-400 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-blue-900">
                <span>Day Ticket Revenue</span>
                <IndianRupee size={14} className="text-blue-700" />
              </div>
              <div className="text-2xl font-black text-gray-950 mt-1">
                {totals ? `₹${totals.totalRevenueInr.toLocaleString('en-IN')}` : '—'}
              </div>
              <div className="text-[11px] text-blue-700 font-semibold mt-0.5">
                {totals ? `Across ${totals.totalBuses} active buses` : 'Loading...'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => jumpToRouteCancellations('ALL', 'ALL')}
              className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 hover:border-rose-400 text-left transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-900">
                <span>Cancellations &amp; Refunds</span>
                <Ban size={14} className="text-rose-600" />
              </div>
              <div className="text-2xl font-black text-gray-950 mt-1">
                {totals ? totals.totalCancelledOnDate : '—'}
                <span className="text-xs font-semibold text-gray-500 ml-1.5">
                  ({totals ? totals.totalCancellationsAllTime : '—'} total)
                </span>
              </div>
              <div className="text-[11px] text-rose-700 font-semibold mt-0.5">
                {totals?.pendingRefundsCount
                  ? `${totals.pendingRefundsCount} pending gateway refund(s)`
                  : 'All refunds reconciled'}
              </div>
            </button>
          </div>

          {/* Side-by-Side Per-Route Live Breakdown Cards */}
          {overview && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {(['AHM_PUN', 'PUN_AHM'] as RouteId[]).map((rId) => {
                const r = overview.routes[rId]
                const pct = r.totalCapacity > 0 ? Math.round((r.bookedSeats / r.totalCapacity) * 100) : 0
                const isAhm = rId === 'AHM_PUN'
                return (
                  <div
                    key={rId}
                    className={`rounded-2xl border p-4 space-y-3 ${
                      isAhm
                        ? 'bg-amber-50/40 border-amber-200/90'
                        : 'bg-blue-50/40 border-blue-200/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-500 block">
                          {r.busCount} Scheduled Buses · {r.totalCapacity} Total Seats
                        </span>
                        <h3 className="text-base font-black text-gray-950">{r.routeName}</h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => jumpToRoutePassengers(rId)}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-[11px] font-bold text-gray-800 cursor-pointer"
                        >
                          Passengers ({r.confirmedPassengers})
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToRouteCancellations(rId, overviewDate)}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 text-[11px] font-bold text-rose-700 cursor-pointer"
                        >
                          Cancelled ({r.cancelledSeatsCount})
                        </button>
                      </div>
                    </div>

                    {/* Occupancy Progress & Stats */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-gray-700">
                        <span>
                          {r.bookedSeats}/{r.totalCapacity} Seats Booked ({pct}%) · ✓ {r.boardedPassengers} Boarded
                        </span>
                        <span className="font-mono text-gray-950 font-black">
                          ₹{r.revenueInr.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white border border-gray-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isAhm ? 'bg-[#F8B018]' : 'bg-blue-600'}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>

                    {/* Per-Bus Departure Quick Chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {r.perTrip.map((trip) => (
                        <button
                          key={trip.tripId}
                          type="button"
                          onClick={() =>
                            handleSelectTripForSeats(
                              {
                                tripId: trip.tripId,
                                routeId: rId,
                                busNumber: trip.busNumber,
                                departureTime: trip.departureTime,
                                arrivalTime: trip.arrivalTime,
                                totalSeats: trip.totalSeats,
                              },
                              overviewDate,
                              rId
                            )
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 hover:border-[#F8B018] text-[11px] font-semibold text-gray-800 flex items-center gap-2 shadow-2xs cursor-pointer transition-all"
                          title="Open live seat chart for this bus"
                        >
                          <span className="font-mono font-black text-gray-950">{trip.departureTime}</span>
                          <span className="text-gray-400">·</span>
                          <span className="font-mono text-gray-600">{trip.busNumber}</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-mono font-bold text-[10px]">
                            {trip.bookedSeats}/{trip.totalSeats}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Compact Bus Hire Ribbon */}
          <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-gray-700">
                <Bus size={14} className="text-[#D97706]" />
                Bus Hire:
              </span>
              <Link href="/admin/hire?status=requested" className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-bold text-amber-900">
                New Requests: {hireStats ? hireStats.requestedCount : '—'}
              </Link>
              <Link href="/admin/hire?status=quoted" className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-bold text-blue-900">
                Awaiting Advance: {hireStats ? hireStats.quotedCount : '—'}
              </Link>
              <Link href="/admin/hire?status=assigned" className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-bold text-emerald-900">
                Next 7 Days: {hireStats ? hireStats.upcomingNext7DaysCount : '—'}
              </Link>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-bold text-slate-800 font-mono">
                Hire Revenue: {hireStats ? `₹${hireStats.monthlyRevenueInr.toLocaleString('en-IN')}` : '—'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/admin/hire"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B0F19] text-[#F8B018] text-xs font-extrabold hover:bg-black transition-colors"
              >
                <span>Open Bus Hire Console</span>
                <ArrowRight size={12} />
              </Link>
              <Link
                href="/admin/hire/calendar"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
              >
                <CalendarDays size={13} />
                <span>Calendar</span>
              </Link>
              <Link
                href="/admin/hire/rates"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
              >
                <IndianRupee size={13} />
                <span>Rates</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Navigation Tabs Bar */}
        <nav className="bg-white border border-gray-200 rounded-2xl p-1.5 shadow-xs flex items-center overflow-x-auto gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('scheduler')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'scheduler'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <Calendar size={14} />
            <span>Scheduler</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('counter')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 relative cursor-pointer ${
              activeTab === 'counter'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <Armchair size={14} className={activeTab === 'counter' ? 'text-gray-950' : 'text-[#F8B018]'} />
            <span>Live Seat Map &amp; Counter</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('routesheet')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'routesheet'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <Route size={14} />
            <span>Route Passengers</span>
            {totals && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900">
                {totals.totalConfirmedPassengers}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manifest')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'manifest'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <ClipboardList size={14} />
            <span>Manifest &amp; Dispatch</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('driver')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'driver'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <Link2 size={14} />
            <span>Driver Webapp Link</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('lookup')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'lookup'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <Search size={14} />
            <span>Ticket Lookup</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payments')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <Receipt size={14} />
            <span>Booking Payments</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('cancellations')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'cancellations'
                ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
            }`}
          >
            <RotateCcw size={14} />
            <span>Cancellations &amp; Refunds</span>
            {totals && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800">
                {totals.totalCancellationsAllTime}
              </span>
            )}
          </button>

          <Link
            href="/admin/hire"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 bg-[#0B0F19] text-white hover:bg-black"
          >
            <Bus size={14} className="text-[#F8B018]" />
            <span>Bus Hire</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#F8B018] text-black">
              {hireStats?.requestedCount ?? 0}
            </span>
          </Link>
        </nav>

        {/* Tab 1: Route & Bus Scheduler */}
        {activeTab === 'scheduler' && (
          <div className="animate-in fade-in duration-200">
            <DailyRouteBusScheduler onSelectTripForSeats={handleSelectTripForSeats} />
          </div>
        )}

        {/* Tab 2: Manual Counter Booking & Live Seat Chart */}
        {activeTab === 'counter' && (
          <div className="animate-in fade-in duration-200">
            <ManualCounterBooking
              initialTrip={selectedTripForSeats}
              initialDate={selectedDateForSeats}
              initialRoute={selectedRouteForSeats}
            />
          </div>
        )}

        {/* Tab 3: Route-Wise Passenger Boarding Sheet */}
        {activeTab === 'routesheet' && (
          <div className="animate-in fade-in duration-200">
            <RouteWisePassengerSheet
              initialRoute={routeSheetRoute}
              initialDate={routeSheetDate}
              initialTripId={routeSheetTripId}
            />
          </div>
        )}

        {/* Tab 4: Boarding Manifest & Dispatch */}
        {activeTab === 'manifest' && (
          <div className="animate-in fade-in duration-200">
            <PassengerManifestDispatch />
          </div>
        )}

        {/* Tab 4b: Driver Webapp Link Generator */}
        {activeTab === 'driver' && (
          <div className="animate-in fade-in duration-200">
            <DriverLinkManager />
          </div>
        )}

        {/* Tab 5: Ticket Lookup & Overrides */}
        {activeTab === 'lookup' && (
          <div className="animate-in fade-in duration-200">
            <TicketLookupAndOverrides />
          </div>
        )}

        {/* Tab 6: Booking Payments & Time Audit */}
        {activeTab === 'payments' && (
          <div className="animate-in fade-in duration-200">
            <PaymentTransactionsLedger />
          </div>
        )}

        {/* Tab 7: Ticket Cancellations (Manual & Web App) */}
        {activeTab === 'cancellations' && (
          <div className="animate-in fade-in duration-200">
            <TicketCancellationsLedger
              initialDate={cancelInitialDate}
              initialRoute={cancelInitialRoute}
            />
          </div>
        )}
      </div>

      <ThemedDatePickerModal
        isOpen={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        selectedDate={overviewDate}
        onSelectDate={(date) => {
          setOverviewDate(date)
          setCalendarOpen(false)
        }}
        title="Select Operations Date"
      />
    </main>
  )
}
