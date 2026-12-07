'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowRight,
  Bus,
  Calendar,
  ChevronRight,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import AdminHireShell from '@/components/admin/AdminHireShell'
import HireStatusBadge from '@/components/hire/HireStatusBadge'
import type { HireRequestDoc } from '@/lib/hire/schema'
import type { HireStatusFilter } from '@/lib/hire/hire.repo'

const TABS: Array<{ id: HireStatusFilter; label: string }> = [
  { id: 'requested', label: 'Requested' },
  { id: 'quoted', label: 'Quoted' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'assigned', label: 'Assigned' },
  { id: 'completed', label: 'Completed' },
  { id: 'rejected_cancelled', label: 'Rejected / Cancelled' },
]

export default function AdminHireRequestsPage() {
  const [activeTab, setActiveTab] = useState<HireStatusFilter>('requested')
  const [searchInput, setSearchInput] = useState('')
  const [activeSearch, setActiveSearch] = useState('')

  const [items, setItems] = useState<HireRequestDoc[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [requestedCount, setRequestedCount] = useState<number | null>(null)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search)
      const st = sp.get('status') as HireStatusFilter | null
      if (st && TABS.some((t) => t.id === st)) {
        setActiveTab(st)
      }
    }
  }, [])

  const fetchBadgeCount = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/hire/count', { credentials: 'include' })
      if (res.ok) {
        const data = await res.json()
        setRequestedCount(Number(data.requestedCount ?? 0))
      }
    } catch {}
  }, [])

  const fetchPage = useCallback(
    async (cursorId: string | null = null, append = false) => {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setError(null)

      try {
        const params = new URLSearchParams()
        params.set('status', activeTab)
        params.set('limit', '20')
        if (cursorId) params.set('cursor', cursorId)
        if (activeSearch) params.set('search', activeSearch)

        const res = await fetch(`/api/admin/hire/requests?${params.toString()}`, {
          credentials: 'include',
        })
        const data = await res.json()
        if (!res.ok) {
          setError(data?.error?.message || 'Failed to load hire requests.')
          return
        }

        setItems((prev) => (append ? [...prev, ...(data.items || [])] : data.items || []))
        setNextCursor(data.nextCursor || null)
        setHasMore(Boolean(data.hasMore))
      } catch (err: any) {
        setError(err?.message || 'Network error while fetching requests.')
      } finally {
        setLoading(false)
        setLoadingMore(false)
      }
    },
    [activeTab, activeSearch]
  )

  useEffect(() => {
    fetchPage(null, false)
    fetchBadgeCount()
  }, [fetchPage, fetchBadgeCount])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setActiveSearch(searchInput.trim())
  }

  return (
    <AdminHireShell
      title="Bus Hire Requests"
      subtitle="Paginated queue (20/page, manual refresh, zero background collection listeners)"
      requestedCountOverride={requestedCount}
      headerActions={
        <button
          type="button"
          onClick={() => {
            fetchPage(null, false)
            fetchBadgeCount()
          }}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8B018] hover:bg-[#ffbe2e] text-black text-xs font-extrabold cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      }
    >
      <div className="space-y-5">
        {/* Search Bar + Tabs */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Exact match search: Request ID (HR_...) or 10-digit mobile"
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm font-semibold focus:outline-none focus:border-[#F8B018]"
              />
              {(searchInput || activeSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('')
                    setActiveSearch('')
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#0B0F19] hover:bg-black text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer"
            >
              Find Request
            </button>
          </form>

          {/* Status Filter Tabs */}
          {!activeSearch && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#F8B018] text-gray-950 shadow-xs'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                    }`}
                  >
                    {tab.label}
                    {tab.id === 'requested' && typeof requestedCount === 'number' && (
                      <span
                        className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] ${
                          isActive ? 'bg-black text-[#F8B018]' : 'bg-white text-gray-800'
                        }`}
                      >
                        {requestedCount}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Error State */}
        {error && (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertCircle size={18} />
              <span>{error}</span>
            </span>
            <button
              type="button"
              onClick={() => fetchPage(null, false)}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 flex flex-col items-center justify-center gap-3 text-gray-500">
            <Loader2 size={28} className="animate-spin text-[#D97706]" />
            <span className="text-sm font-bold">Loading bus hire requests...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-2">
            <Bus size={34} className="mx-auto text-gray-300" />
            <div className="text-base font-extrabold text-gray-900">
              {activeSearch
                ? `No request found matching "${activeSearch}"`
                : `No requests in "${TABS.find((t) => t.id === activeTab)?.label}"`}
            </div>
            <p className="text-xs text-gray-500">
              Use Refresh above to pull latest submissions from Firestore.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {items.map((req) => (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono text-gray-500">{req.id}</div>
                      <div className="text-sm font-black text-gray-900">{req.customer.name}</div>
                      <a
                        href={`tel:${req.customer.mobile}`}
                        className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#B45309] underline mt-0.5"
                      >
                        <Phone size={11} />
                        {req.customer.mobile}
                      </a>
                    </div>
                    <HireStatusBadge status={req.status} />
                  </div>

                  <div className="text-xs text-gray-700 font-semibold flex items-center gap-1.5">
                    <span>{req.trip.pickup}</span>
                    <ArrowRight size={12} className="text-gray-400" />
                    <span>{req.trip.drop}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100 text-xs">
                    <div>
                      <div className="text-[10px] text-gray-400 uppercase font-bold">Start</div>
                      <div className="font-bold">{req.trip.startDate}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-400 uppercase font-bold">Coach</div>
                      <div className="font-bold">
                        {req.busType}s {req.ac ? 'AC' : 'Non-AC'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-gray-400 uppercase font-bold">Quote / Est</div>
                      <div className="font-black text-gray-900">
                        {req.finalPrice
                          ? `INR ${req.finalPrice.toLocaleString('en-IN')}`
                          : req.estimate?.label || 'On request'}
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/admin/hire/${req.id}`}
                    className="w-full py-2.5 rounded-xl bg-[#0B0F19] text-[#F8B018] text-xs font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <span>Manage Request</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
              ))}
            </div>

            {/* Full-Width Desktop Table (md+) */}
            <div className="hidden md:block bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                      <th className="py-3.5 px-4">Request ID</th>
                      <th className="py-3.5 px-4">Customer</th>
                      <th className="py-3.5 px-4">Route</th>
                      <th className="py-3.5 px-4">Start Date</th>
                      <th className="py-3.5 px-4">Coach</th>
                      <th className="py-3.5 px-4">Estimate / Final</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {items.map((req) => (
                      <tr key={req.id} className="hover:bg-amber-50/40 transition-colors">
                        <td className="py-3.5 px-4 font-mono text-xs font-bold text-gray-700 whitespace-nowrap">
                          {req.id}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-gray-900">{req.customer.name}</div>
                          <a
                            href={`tel:${req.customer.mobile}`}
                            className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#B45309] hover:underline"
                          >
                            <Phone size={11} />
                            {req.customer.mobile}
                          </a>
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-gray-800">
                          {req.trip.pickup} &rarr; {req.trip.drop}
                          <div className="text-[11px] text-gray-400 uppercase font-bold">
                            {req.trip.tripType} &bull; {req.trip.passengers} pax
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs font-bold text-gray-800">
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} className="text-gray-400" />
                            {req.trip.startDate}
                          </span>
                          {req.trip.returnDate && (
                            <div className="text-[11px] text-gray-400">to {req.trip.returnDate}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs font-bold text-gray-800">
                          {req.busType}-Seater ({req.ac ? 'AC' : 'Non-AC'})
                          {req.assignedBusNumber && (
                            <div className="text-[11px] font-mono text-emerald-700">
                              {req.assignedBusNumber}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-black text-gray-900 text-xs">
                          {req.finalPrice ? (
                            <span className="text-emerald-800">
                              INR {req.finalPrice.toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <span className="text-gray-600">
                              {req.estimate?.label || 'Quote on request'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <HireStatusBadge status={req.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            href={`/admin/hire/${req.id}`}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B0F19] hover:bg-black text-[#F8B018] text-xs font-extrabold"
                          >
                            <span>Open</span>
                            <ChevronRight size={13} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {hasMore && nextCursor && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => fetchPage(nextCursor, true)}
                  disabled={loadingMore}
                  className="px-6 py-2.5 rounded-xl bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 text-xs font-extrabold shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loadingMore && <Loader2 size={14} className="animate-spin" />}
                  <span>Load More Requests</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </AdminHireShell>
  )
}
