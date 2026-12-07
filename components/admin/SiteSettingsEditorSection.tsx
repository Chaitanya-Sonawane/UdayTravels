'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Type,
} from 'lucide-react'
import {
  DEFAULT_HOME_STATS,
  DEFAULT_SETTINGS,
  type BusinessSettings,
} from '@/lib/config/site-settings'
import { clearSiteSettingsClientCache } from '@/lib/client/site-settings'

export function SiteSettingsEditorSection() {
  const [form, setForm] = useState<BusinessSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/settings', {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.settings) {
        setForm({ ...DEFAULT_SETTINGS, ...data.settings })
      }
    } catch {
      setNotice({ type: 'err', text: 'Failed to load current UI & contact settings.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          companyName: form.companyName,
          contactPhone: form.contactPhone,
          secondaryPhone: form.secondaryPhone,
          whatsappNumber: form.whatsappNumber,
          supportEmail: form.supportEmail,
          address: form.address,
          workingHours: form.workingHours,
          emergencyHelpline: form.emergencyHelpline,
          upiId: form.upiId,
          heroTagline: form.heroTagline,
          heroHeadline: form.heroHeadline,
          heroSubtitle: form.heroSubtitle,
          footerTagline: form.footerTagline,
          announcementBanner: form.announcementBanner,
          statsEyebrow: form.statsEyebrow,
          homeStats: form.homeStats,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error?.message || 'Unable to save UI settings.')
      }
      clearSiteSettingsClientCache()
      if (data.settings) setForm({ ...DEFAULT_SETTINGS, ...data.settings })
      setNotice({ type: 'ok', text: 'Saved! Updated contact numbers & UI text live across the app.' })
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not update settings.' })
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setSaving(true)
    setNotice(null)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ resetToDefaults: true }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.success) {
        throw new Error(data?.error?.message || 'Unable to reset defaults.')
      }
      clearSiteSettingsClientCache()
      if (data.settings) setForm({ ...DEFAULT_SETTINGS, ...data.settings })
      setNotice({ type: 'ok', text: 'Reset all numbers and UI texts to defaults.' })
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not reset defaults.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-lg sm:text-xl font-black text-gray-950 m-0">
          App Numbers, Support Contacts &amp; UI Text Editor
        </h1>

        <button
          type="button"
          onClick={handleReset}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 cursor-pointer"
        >
          <RotateCcw size={13} />
          <span>Reset Defaults</span>
        </button>
      </section>

      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <CheckCircle2 size={15} />
          <span>{notice.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Phone Numbers & Contact Details */}
        <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
            <Phone size={16} className="text-amber-700" />
            <h2 className="text-sm font-black text-gray-950 m-0">
              Support Phone Numbers &amp; Contact Info
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Primary Contact Number
              </label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                WhatsApp Number (10 digits)
              </label>
              <input
                type="text"
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Secondary Phone (Footer)
              </label>
              <input
                type="text"
                value={form.secondaryPhone}
                onChange={(e) => setForm({ ...form, secondaryPhone: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Emergency Helpline
              </label>
              <input
                type="text"
                value={form.emergencyHelpline}
                onChange={(e) => setForm({ ...form, emergencyHelpline: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 font-mono text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="flex items-center gap-1 text-xs font-bold text-gray-700 mb-1">
                <Mail size={12} /> Support Email
              </label>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Counter Working Hours
              </label>
              <input
                type="text"
                value={form.workingHours}
                onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center gap-1 text-xs font-bold text-gray-700 mb-1">
              <MapPin size={12} /> Office Address
            </label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full p-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-semibold text-gray-950 focus:outline-none focus:border-[#F8B018]"
            />
          </div>
        </section>

        {/* Card 2: App UI Headlines, Taglines & Live Announcement */}
        <section className="rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-gray-100 pb-3">
              <Type size={16} className="text-amber-700" />
              <h2 className="text-sm font-black text-gray-950 m-0">
                App UI Headlines &amp; Live Announcement
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Brand / Company Name
                </label>
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Hero Route Badge Text
                </label>
                <input
                  type="text"
                  value={form.heroTagline}
                  onChange={(e) => setForm({ ...form, heroTagline: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Home Subtitle Text
              </label>
              <input
                type="text"
                value={form.heroSubtitle}
                onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Footer Description
              </label>
              <textarea
                rows={2}
                value={form.footerTagline}
                onChange={(e) => setForm({ ...form, footerTagline: e.target.value })}
                className="w-full p-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-semibold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 mb-1">
                <Megaphone size={12} className="text-amber-700" />
                <span>Top Home Announcement Notice (leave empty to hide)</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Extra Pune weekend coach running today at 4:30 PM!"
                value={form.announcementBanner}
                onChange={(e) => setForm({ ...form, announcementBanner: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-gray-300 bg-amber-50/40 text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>Save Numbers &amp; UI Changes</span>
          </button>
        </section>

        {/* Card 3: Main Page Numbers View (Performance Metrics Counters) */}
        <section className="lg:col-span-2 rounded-3xl bg-white border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-amber-700" />
              <h2 className="text-sm font-black text-gray-950 m-0">
                Main Page Numbers View (Home Counters)
              </h2>
            </div>

            <div className="w-full sm:w-80">
              <input
                type="text"
                aria-label="Metrics Section Eyebrow"
                placeholder="Section Header Text"
                value={form.statsEyebrow}
                onChange={(e) => setForm({ ...form, statsEyebrow: e.target.value })}
                className="w-full h-9 px-3 rounded-xl border border-gray-300 bg-gray-50 text-xs font-extrabold uppercase tracking-wider text-gray-950 focus:outline-none focus:border-[#F8B018]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {(form.homeStats?.length ? form.homeStats : DEFAULT_HOME_STATS).map((stat, idx) => {
              const updateStat = (patch: Partial<typeof stat>) => {
                const base = form.homeStats?.length ? [...form.homeStats] : [...DEFAULT_HOME_STATS]
                base[idx] = { ...stat, ...patch }
                setForm({ ...form, homeStats: base })
              }
              return (
                <div
                  key={stat.id || idx}
                  className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 space-y-2.5"
                >
                  <div className="text-[11px] font-black uppercase tracking-wider text-amber-800">
                    Metric #{idx + 1}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-bold text-gray-600 mb-1">
                        Number Value
                      </label>
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={stat.endValue}
                        onChange={(e) =>
                          updateStat({ endValue: Number(e.target.value) || 0 })
                        }
                        className="w-full h-9 px-2.5 rounded-xl border border-gray-300 bg-white font-mono text-sm font-black text-gray-950 focus:outline-none focus:border-[#F8B018]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-600 mb-1">
                        Suffix
                      </label>
                      <input
                        type="text"
                        maxLength={8}
                        value={stat.suffix}
                        onChange={(e) => updateStat({ suffix: e.target.value })}
                        className="w-full h-9 px-2.5 rounded-xl border border-gray-300 bg-white font-mono text-sm font-black text-center text-gray-950 focus:outline-none focus:border-[#F8B018]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">
                      Title Label
                    </label>
                    <input
                      type="text"
                      value={stat.label}
                      onChange={(e) => updateStat({ label: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-950 focus:outline-none focus:border-[#F8B018]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">
                      Description Sublabel
                    </label>
                    <input
                      type="text"
                      value={stat.sublabel}
                      onChange={(e) => updateStat({ sublabel: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-xl border border-gray-300 bg-white text-[11px] font-semibold text-gray-700 focus:outline-none focus:border-[#F8B018]"
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="px-6 h-11 rounded-xl bg-[#F8B018] hover:bg-[#e5a010] text-gray-950 font-black text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Save All Main Page Numbers &amp; UI</span>
            </button>
          </div>
        </section>
      </form>
    </div>
  )
}
