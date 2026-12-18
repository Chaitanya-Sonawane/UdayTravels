'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Eye,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react'
import type { SecurityAlertDoc, BlockedIpDoc } from '@/lib/server/security-alerts'

interface SecurityDashboardSummary {
  openCount: number
  criticalCount: number
  blockedIpCount: number
  totalHits: number
}

export function SecurityAlertsSection({
  onCountsChanged,
}: {
  onCountsChanged?: () => void
}) {
  const [summary, setSummary] = useState<SecurityDashboardSummary>({
    openCount: 0,
    criticalCount: 0,
    blockedIpCount: 0,
    totalHits: 0,
  })
  const [alerts, setAlerts] = useState<SecurityAlertDoc[]>([])
  const [blockedIps, setBlockedIps] = useState<BlockedIpDoc[]>([])
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'>('OPEN')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [manualIp, setManualIp] = useState('')
  const [manualReason, setManualReason] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const loadAlerts = useCallback(async () => {
    setErrorMsg(null)
    try {
      const res = await fetch('/api/admin/security-alerts', {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error?.message || 'Unable to load security barrier alerts.')
        return
      }
      setSummary(data.summary)
      setAlerts(Array.isArray(data.alerts) ? data.alerts : [])
      setBlockedIps(Array.isArray(data.blockedIps) ? data.blockedIps : [])
    } catch {
      setErrorMsg('Network error loading security barrier status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadAlerts()
    const iv = setInterval(() => {
      void loadAlerts()
    }, 15_000)
    return () => clearInterval(iv)
  }, [loadAlerts])

  const runAction = async (payload: Record<string, unknown>, busyKey: string) => {
    setBusyId(busyKey)
    setErrorMsg(null)
    try {
      const res = await fetch('/api/admin/security-alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        setErrorMsg(data?.error?.message || 'Failed to update security barrier.')
        return
      }
      setSummary(data.summary)
      setAlerts(Array.isArray(data.alerts) ? data.alerts : [])
      setBlockedIps(Array.isArray(data.blockedIps) ? data.blockedIps : [])
      onCountsChanged?.()
    } catch {
      setErrorMsg('Network error executing security action.')
    } finally {
      setBusyId(null)
    }
  }

  const handleManualBlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualIp.trim()) return
    await runAction(
      {
        action: 'block_ip',
        ip: manualIp.trim(),
        reason: manualReason.trim() || 'Blocked manually from Admin Security Barrier',
      },
      'manual_block'
    )
    setManualIp('')
    setManualReason('')
  }

  const visibleAlerts = alerts.filter((a) =>
    filter === 'ALL' ? true : a.alertStatus === filter
  )

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      {/* Header Banner */}
      <section className="bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
              summary.openCount > 0
                ? 'bg-rose-50 border-rose-200 text-rose-600'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {summary.openCount > 0 ? <ShieldAlert size={20} /> : <ShieldCheck size={20} />}
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-black text-gray-950 m-0 flex items-center gap-2">
              <span>Perimeter Security Barrier</span>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase tracking-wider">
                Active Shield
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 mt-1 m-0">
              Blocks external probes, header spoofing, injection payloads, CSRF tampering, forged webhooks, and brute-force attacks before touching core data.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAlerts()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-xs font-bold text-gray-800 cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh Feed</span>
          </button>
          {summary.openCount > 0 && (
            <button
              type="button"
              disabled={busyId === 'resolve_all'}
              onClick={() => void runAction({ action: 'resolve_all' }, 'resolve_all')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-950 hover:bg-gray-800 text-white text-xs font-bold cursor-pointer"
            >
              <CheckCircle2 size={13} />
              <span>{busyId === 'resolve_all' ? 'Resolving...' : 'Resolve All Open'}</span>
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Open Alerts
          </div>
          <div
            className={`text-2xl font-black mt-1 ${
              summary.openCount > 0 ? 'text-rose-600' : 'text-emerald-700'
            }`}
          >
            {summary.openCount}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Critical / High Threats
          </div>
          <div className="text-2xl font-black text-amber-700 mt-1">
            {summary.criticalCount}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Quarantined IPs
          </div>
          <div className="text-2xl font-black text-gray-950 mt-1">
            {summary.blockedIpCount}
          </div>
        </div>
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-2xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
            Total Blocked Hits
          </div>
          <div className="text-2xl font-black text-gray-950 mt-1">
            {summary.totalHits}
          </div>
        </div>
      </div>

      {/* Main Split: Live Alerts Feed + Blocked IP Quarantine Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-black text-gray-950 m-0 flex items-center gap-2">
              <AlertTriangle size={16} className="text-rose-600" />
              <span>Intrusion &amp; Threat Alert Log</span>
            </h2>
            <div className="flex items-center gap-1.5">
              {(['OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'ALL'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition ${
                    filter === tab
                      ? 'bg-[#F8B018] border-[#F8B018] text-gray-950'
                      : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin text-amber-600" />
              <span>Loading perimeter alerts...</span>
            </div>
          ) : visibleAlerts.length === 0 ? (
            <div className="py-12 text-center rounded-2xl bg-gray-50 border border-dashed border-gray-200 space-y-1.5">
              <ShieldCheck size={24} className="mx-auto text-emerald-600" />
              <div className="text-sm font-bold text-gray-900">
                No {filter !== 'ALL' ? filter.toLowerCase() : ''} security alerts
              </div>
              <div className="text-xs text-gray-500">
                Perimeter barrier is active and monitoring all API and page requests.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleAlerts.map((alert) => {
                const isCritical = alert.severity === 'CRITICAL'
                const isHigh = alert.severity === 'HIGH'
                const sevBadge = isCritical
                  ? 'bg-rose-100 text-rose-800 border-rose-200'
                  : isHigh
                  ? 'bg-amber-100 text-amber-900 border-amber-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'

                return (
                  <div
                    key={alert.id}
                    className="rounded-2xl border border-gray-200 p-4 space-y-2.5 hover:border-amber-300/80 transition"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-black uppercase ${sevBadge}`}
                          >
                            {alert.severity}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-mono font-bold">
                            {alert.category}
                          </span>
                          {alert.blocked && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              BLOCKED ({alert.statusCode})
                            </span>
                          )}
                          {alert.hitCount > 1 && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[10px] font-black">
                              {alert.hitCount}x hits
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-extrabold text-gray-950">
                          {alert.title}
                        </div>
                        <div className="text-xs text-gray-600">{alert.message}</div>
                      </div>

                      <div className="text-right text-[11px] font-mono text-gray-500 shrink-0">
                        <div>IP: {alert.ip}</div>
                        <div>
                          {alert.method} {alert.route}
                        </div>
                        <div>{new Date(alert.lastSeenAt).toLocaleString()}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                      <span className="text-[11px] font-bold text-gray-500">
                        Status: <span className="text-gray-900">{alert.alertStatus}</span>
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {alert.alertStatus === 'OPEN' && (
                          <button
                            type="button"
                            disabled={busyId === alert.id}
                            onClick={() =>
                              void runAction(
                                { alertId: alert.id, alertStatus: 'ACKNOWLEDGED' },
                                alert.id
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold cursor-pointer hover:bg-amber-100"
                          >
                            <Eye size={12} />
                            <span>Acknowledge</span>
                          </button>
                        )}
                        {alert.alertStatus !== 'RESOLVED' && (
                          <button
                            type="button"
                            disabled={busyId === alert.id}
                            onClick={() =>
                              void runAction(
                                { alertId: alert.id, alertStatus: 'RESOLVED' },
                                alert.id
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold cursor-pointer hover:bg-emerald-100"
                          >
                            <CheckCircle2 size={12} />
                            <span>Resolve</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === `block_${alert.ip}`}
                          onClick={() =>
                            void runAction(
                              {
                                action: 'block_ip',
                                ip: alert.ip,
                                reason: `${alert.category}: ${alert.title}`,
                              },
                              `block_${alert.ip}`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer hover:bg-rose-100"
                        >
                          <Ban size={12} />
                          <span>Quarantine IP</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Active Quarantined IPs Column */}
        <section className="bg-white border border-gray-200 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4 h-fit">
          <h2 className="text-base font-black text-gray-950 m-0 flex items-center gap-2">
            <Ban size={16} className="text-rose-600" />
            <span>Active Barrier Quarantine</span>
          </h2>

          <form onSubmit={handleManualBlock} className="space-y-2.5 bg-gray-50 p-3.5 rounded-2xl border border-gray-200">
            <div className="text-xs font-bold text-gray-800">Block IP at Barrier</div>
            <input
              type="text"
              value={manualIp}
              onChange={(e) => setManualIp(e.target.value)}
              placeholder="e.g. 203.0.113.42"
              className="w-full h-9 px-3 rounded-xl border border-gray-300 bg-white text-xs font-mono text-gray-900 focus:outline-none focus:border-[#F8B018]"
            />
            <input
              type="text"
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              placeholder="Reason (optional)"
              className="w-full h-9 px-3 rounded-xl border border-gray-300 bg-white text-xs text-gray-900 focus:outline-none focus:border-[#F8B018]"
            />
            <button
              type="submit"
              disabled={!manualIp.trim() || busyId === 'manual_block'}
              className="w-full h-9 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition"
            >
              {busyId === 'manual_block' ? 'Blocking...' : 'Add to Security Barrier'}
            </button>
          </form>

          {blockedIps.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-500">
              No IPs currently quarantined. Repeat attackers (5+ barrier strikes) are auto-banned here.
            </div>
          ) : (
            <div className="space-y-2.5">
              {blockedIps.map((b) => (
                <div
                  key={b.ip}
                  className="p-3 rounded-2xl border border-rose-200 bg-rose-50/40 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-gray-950">{b.ip}</span>
                    <button
                      type="button"
                      disabled={busyId === `unblock_${b.ip}`}
                      onClick={() =>
                        void runAction({ action: 'unblock_ip', ip: b.ip }, `unblock_${b.ip}`)
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-gray-200 text-gray-700 hover:bg-gray-100 text-[11px] font-bold cursor-pointer"
                    >
                      <Unlock size={11} />
                      <span>Unblock</span>
                    </button>
                  </div>
                  <div className="text-[11px] text-gray-700">{b.reason}</div>
                  <div className="text-[10px] font-mono text-gray-500">
                    Expires: {new Date(b.expiresAt).toLocaleString()} · Strikes: {b.strikeCount}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
