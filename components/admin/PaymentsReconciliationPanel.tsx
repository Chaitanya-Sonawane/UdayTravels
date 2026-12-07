'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  CreditCard,
  ExternalLink,
  IndianRupee,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { type PaymentAuditRecord } from '@/app/api/admin/payments/route'
import { type RouteId } from '@/lib/config/routes'

interface PaymentsPayload {
  success: boolean
  totalRevenue: number
  totalTransactions: number
  cashRevenue: number
  onlineRevenue: number
  razorpayRevenue: number
  razorpayCapturedCount: number
  latestBookingTime: string
  gatewayProvider: string
  isLiveRazorpayConnected: boolean
  payments: PaymentAuditRecord[]
}

export function PaymentsReconciliationPanel({
  initialDate,
  routeFilter,
}: {
  initialDate: string
  routeFilter: 'ALL' | RouteId
}) {
  const [dateScope, setDateScope] = useState<'SELECTED' | 'ALL'>('SELECTED')
  const [gatewayFilter, setGatewayFilter] = useState<'ALL' | 'RAZORPAY' | 'CASH'>('ALL')
  const [methodFilter, setMethodFilter] = useState<'ALL' | 'CASH' | 'UPI' | 'CARD' | 'WALLET'>('ALL')
  const [searchQ, setSearchQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<PaymentsPayload | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchQ.trim()), 250)
    return () => clearTimeout(t)
  }, [searchQ])

  const loadPayments = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const qs = new URLSearchParams()
      qs.set('date', dateScope === 'ALL' ? 'ALL' : initialDate)
      qs.set('route', routeFilter)
      qs.set('gateway', gatewayFilter)
      qs.set('method', methodFilter)
      if (debouncedQ) qs.set('q', debouncedQ)

      const res = await fetch(`/api/admin/payments?${qs.toString()}`, {
        cache: 'no-store',
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || 'Failed to load payment audit ledger')
      }
      setData(json as PaymentsPayload)
    } catch (err: any) {
      setError(err?.message || 'Could not load payment ledger')
    } finally {
      setLoading(false)
    }
  }, [dateScope, initialDate, routeFilter, gatewayFilter, methodFilter, debouncedQ])

  useEffect(() => {
    loadPayments()
  }, [loadPayments])

  const rows = data?.payments || []

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-gradient-to-br from-amber-50 to-white border border-amber-300 p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase text-amber-800">
            <span>Ledger Total</span>
            <IndianRupee size={15} />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-gray-950">
            ₹{(data?.totalRevenue || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] font-bold text-gray-500">
            {data?.totalTransactions || 0} transaction(s)
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase text-indigo-700">
            <span>Razorpay Online</span>
            <CreditCard size={15} />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-gray-950">
            ₹{(data?.razorpayRevenue || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] font-bold text-gray-500">
            {data?.razorpayCapturedCount || 0} gateway capture(s)
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase text-emerald-700">
            <span>Counter Cash</span>
            <Wallet size={15} />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-gray-950">
            ₹{(data?.cashRevenue || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] font-bold text-gray-500">Physical office drawer</div>
        </div>

        <div className="rounded-3xl bg-white border border-gray-200 p-5 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-xs font-extrabold uppercase text-gray-600">
            <span>Gateway Sync</span>
            <ShieldCheck size={15} className="text-emerald-600" />
          </div>
          <div className="text-sm font-black text-gray-950 pt-1">
            {data?.isLiveRazorpayConnected ? 'Live Razorpay Active' : 'Razorpay Test / Sandbox'}
          </div>
          <div className="text-[11px] font-semibold text-gray-500">
            Latest: {data?.latestBookingTime || 'None'}
          </div>
        </div>
      </section>

      {/* Filters + Ledger Table */}
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-gray-950 m-0">
              Razorpay &amp; Counter Payment Reconciliation Ledger
            </h2>
            <p className="text-xs text-gray-500 mt-0.5 mb-0">
              Cross-check Razorpay transaction IDs, UPI/Card instruments, gateway fees, and counter cash collections.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setDateScope('SELECTED')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                  dateScope === 'SELECTED'
                    ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                    : 'text-gray-600'
                }`}
              >
                {initialDate}
              </button>
              <button
                type="button"
                onClick={() => setDateScope('ALL')}
                className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                  dateScope === 'ALL'
                    ? 'bg-[#F8B018] text-gray-950 shadow-2xs'
                    : 'text-gray-600'
                }`}
              >
                All Dates
              </button>
            </div>

            <select
              aria-label="Filter by payment source"
              value={gatewayFilter}
              onChange={(e) => setGatewayFilter(e.target.value as any)}
              className="h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold"
            >
              <option value="ALL">All Sources</option>
              <option value="RAZORPAY">Razorpay Only</option>
              <option value="CASH">Cash Only</option>
            </select>

            <select
              aria-label="Filter by payment instrument"
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value as any)}
              className="h-9 px-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold"
            >
              <option value="ALL">All Methods</option>
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="WALLET">Wallet</option>
              <option value="CARD">Card</option>
            </select>

            <div className="relative w-56">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="PNR, Payment ID, phone..."
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-gray-200 bg-gray-50 text-xs font-semibold"
              />
            </div>

            <button
              type="button"
              onClick={loadPayments}
              className="p-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 cursor-pointer"
              aria-label="Refresh ledger"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800">
            {error}
          </div>
        )}

        {loading && rows.length === 0 ? (
          <div className="py-12 text-center text-xs font-bold text-gray-500 flex items-center justify-center gap-2">
            <Loader2 size={15} className="animate-spin" /> Loading payment transactions...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-2xl bg-gray-50 border border-dashed border-gray-200 p-8 text-center text-xs font-bold text-gray-500">
            No payment records match your filters.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-extrabold uppercase tracking-wider text-gray-500">
                  <th className="py-3 px-3">Transaction / PNR</th>
                  <th className="py-3 px-3">Passenger</th>
                  <th className="py-3 px-3">Route &amp; Date</th>
                  <th className="py-3 px-3">Method &amp; Instrument</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Paid At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => (
                  <tr key={r.transactionId} className="hover:bg-amber-50/30">
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono font-black text-gray-950">{r.ticketNo}</div>
                      <div className="font-mono text-[10px] text-gray-500">{r.transactionId}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-gray-900">{r.passengerName}</div>
                      {r.passengerMobile && (
                        <a
                          href={`tel:${r.passengerMobile}`}
                          className="inline-flex items-center gap-1 text-[11px] text-blue-700 font-semibold hover:underline"
                        >
                          <Phone size={10} /> {r.passengerMobile}
                        </a>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold text-gray-800">{r.routeName}</div>
                      <div className="text-[11px] text-gray-500">
                        {r.travelDate} · Seats: {r.seatNo}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-gray-900">{r.paymentMethod}</div>
                      <div className="text-[11px] text-gray-500">
                        {r.razorpayInstrument || r.source}
                        {r.razorpayFee ? ` · Fee ₹${r.razorpayFee}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-right font-black text-gray-950">
                      ₹{r.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          r.paymentStatus === 'CONFIRMED' || r.paymentStatus === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.paymentStatus === 'CANCELLED' || r.paymentStatus === 'REFUNDED'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {r.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-right">
                      <div className="font-semibold text-gray-700">{r.bookedAtFormatted}</div>
                      {r.razorpayDashboardUrl && (
                        <a
                          href={r.razorpayDashboardUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 hover:underline"
                        >
                          Razorpay <ExternalLink size={10} />
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
