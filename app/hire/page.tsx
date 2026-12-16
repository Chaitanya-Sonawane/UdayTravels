'use client'

import React, { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BusFront,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Headset,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Sparkles,
} from 'lucide-react'
import { todayIST, getNextDate } from '@/lib/time/ist'
import { type HireRequestDoc } from '@/lib/hire/schema'
import HireStatusBadge from '@/components/hire/HireStatusBadge'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage, cityLabel, dateLabel } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

const QUICK_CITY_SUGGESTIONS = [
  'Ahilyanagar',
  'Pune',
  'Mumbai',
  'Shirdi',
  'Nashik',
  'Chhatrapati Sambhajinagar',
  'Kolhapur',
  'Satara',
  'Solapur',
  'Mahabaleshwar',
  'Lonavala',
  'Tuljapur',
  'Pandharpur',
]

export default function BusHirePage() {
  const { lang, isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
  const minDate = useMemo(() => todayIST(), [])
  const defaultStart = useMemo(() => getNextDate(minDate, 1), [minDate])

  const [mode, setMode] = useState<'request' | 'lookup'>('request')

  // Simplified fields: Date, Timing, Name, Mobile, From -> To, and Description
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [pickupLocation, setPickupLocation] = useState('Ahilyanagar')
  const [dropLocation, setDropLocation] = useState('Pune')
  const [startDate, setStartDate] = useState(defaultStart)
  const [startTime, setStartTime] = useState('07:00')
  const [description, setDescription] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmedRequest, setConfirmedRequest] = useState<HireRequestDoc | null>(null)

  // Status Lookup
  const [lookupId, setLookupId] = useState('')
  const [lookupMobile, setLookupMobile] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [lookupResult, setLookupResult] = useState<Partial<HireRequestDoc> | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (startDate < minDate) {
      setFormError('Date cannot be in the past.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim(),
          pickupLocation: pickupLocation.trim(),
          dropLocation: dropLocation.trim(),
          tripType: 'oneWay',
          startDate,
          startTime,
          returnDate: null,
          returnTime: null,
          passengers: 33,
          busType: 44,
          ac: true,
          notes: description.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data?.error?.message || 'Could not submit bus hire request.')
        return
      }
      setConfirmedRequest(data.request)
      setLookupId(data.request.id)
      setLookupMobile(data.request.customer.mobile)
    } catch (err: any) {
      setFormError(err?.message || 'Network error while submitting request.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLookupError(null)
    setLookupResult(null)
    setLookupLoading(true)
    try {
      const params = new URLSearchParams({
        requestId: lookupId.trim(),
        mobile: lookupMobile.trim(),
      })
      const res = await fetch(`/api/hire/requests?${params.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        setLookupError(data?.error?.message || 'Request not found.')
        return
      }
      setLookupResult(data.request)
    } catch {
      setLookupError('Unable to check status right now.')
    } finally {
      setLookupLoading(false)
    }
  }

  return (
    <main className="help-page font-jakarta">
      {nativeAppMode ? (
        <NativeAppHeader backHref="/" title={isMr ? 'बस भाड्याने घ्या' : 'Bus Hire'} />
      ) : (
        <div className="w-full bg-white border-b border-gray-200/90 shadow-2xs">
          <header className="help-header !border-b-0 bg-white">
            <Link
              href="/"
              className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0"
              aria-label="Uday Travels home"
            >
              <span
                className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md shrink-0 group-hover:scale-105 transition-transform"
                style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
              >
                UT
              </span>
              <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-gray-950 leading-none whitespace-nowrap">
                UDAY <span className="text-[#F8B018]">TRAVELS</span>
              </span>
            </Link>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <LanguageToggle variant="light" compact />
              <Link
                href="/availability"
                className="help-book-link !border-gray-900 !text-gray-900 hover:!bg-gray-100 transition-colors whitespace-nowrap"
              >
                {isMr ? 'रोजच्या बसेस' : 'Daily Buses'} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </header>
        </div>
      )}

      {/* Hero Header */}
      <section className="help-hero-band">
        <div className="help-hero-copy">
          <p className="help-kicker">
            <span /> {isMr ? 'उदय ट्रॅव्हल्स · पूर्ण बस भाडे' : 'UDAY TRAVELS · BUS HIRE'}
          </p>
          {isMr ? (
            <h1>
              तुमच्या ग्रुपसाठी पूर्ण उदय ट्रॅव्हल्स बस भाड्याने घ्या
              <br />
              <em>लग्न, सहल किंवा देवदर्शनासाठी.</em>
            </h1>
          ) : (
            <h1>
              Hire a Full Uday Travels Bus
              <br />
              <em>made for your group.</em>
            </h1>
          )}
          <p>
            {isMr
              ? 'तुमच्या प्रवासाची तारीख, वेळ, मार्ग आणि थोडक्यात माहिती खाली भरा — आमची टीम तुम्हाला लगेच फोन करेल.'
              : 'Share your trip date, timing, route, and details below — our team will call you directly to confirm.'}
          </p>
          <a href="tel:+919890066580" className="help-hero-phone">
            <Phone size={16} aria-hidden="true" />
            <span>
              <small>{isMr ? 'थेट बुकिंग नंबर' : 'DIRECT CHARTER DESK'}</small>
              <strong>{isMr ? 'कॉल करा +91 98900 66580' : 'Call +91 98900 66580'}</strong>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>

        <div className="help-hero-art" aria-hidden="true">
          <span className="help-sun" />
          <span className="help-orbit help-orbit-one" />
          <span className="help-orbit help-orbit-two" />
          <span className="help-art-label">
            {isMr ? (
              <>
                खाजगी बस सेवा
                <br />
                तुमच्या वेळेनुसार
              </>
            ) : (
              <>
                PRIVATE COACH
                <br />
                ON YOUR SCHEDULE
              </>
            )}
          </span>
          <BusFront className="help-art-bus" strokeWidth={1.2} />
        </div>
      </section>

      <section className="help-workspace" aria-label={isMr ? 'बस भाडे विभाग' : 'Bus Hire Workspace'}>
        <aside className="help-sidebar space-y-5">
          <div>
            <div className="help-sidebar-heading">
              <span>{isMr ? 'बस भाडे' : 'BUS HIRE'}</span>
              <strong>{isMr ? 'पर्याय' : 'Options'}</strong>
            </div>

            <nav aria-label={isMr ? 'बस भाडे पर्याय' : 'Bus Hire modes'} className="help-category-list">
              <button
                type="button"
                className={`help-category ${mode === 'request' ? 'active' : ''}`}
                onClick={() => setMode('request')}
              >
                <ClipboardList size={18} aria-hidden="true" />
                <span>{isMr ? 'बस भाड्याची विनंती करा' : 'Request Bus Hire'}</span>
                <ArrowRight className="help-category-arrow" size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                className={`help-category ${mode === 'lookup' ? 'active' : ''}`}
                onClick={() => setMode('lookup')}
              >
                <Search size={18} aria-hidden="true" />
                <span>{isMr ? 'विनंतीची स्थिती पहा' : 'Track Request Status'}</span>
                <ArrowRight className="help-category-arrow" size={16} aria-hidden="true" />
              </button>
            </nav>
          </div>

          <div className="help-sidebar-note">
            <span className="help-online-dot" />
            <span>
              <strong>{isMr ? 'थेट मदत' : 'Direct assistance'}</strong>
              <small>{isMr ? 'बस भाड्यासाठी फोन किंवा मेसेज करा' : 'Call or message for bus hire'}</small>
              <a href="https://wa.me/919890066580" target="_blank" rel="noreferrer">
                <MessageCircle size={14} aria-hidden="true" /> {isMr ? 'व्हॉट्सअ‍ॅपवर मेसेज करा' : 'Chat on WhatsApp'}
              </a>
            </span>
          </div>
        </aside>

        <div className="help-faq-panel">
          {mode === 'lookup' ? (
            <div className="space-y-6">
              <div className="help-faq-heading !mb-4">
                <div>
                  <p className="help-kicker">{isMr ? 'स्थिती तपासा' : 'CHECK STATUS'}</p>
                  <h2>
                    {isMr ? 'तुमच्या विनंतीची स्थिती पहा' : 'Track your hire request'}
                    <span>.</span>
                  </h2>
                </div>
                <div className="help-support-stamp">
                  <Headset size={21} aria-hidden="true" />
                  <span>
                    {isMr ? 'मदत केंद्र' : 'Charter desk'}
                    <small>{isMr ? 'थेट स्थिती तपासा' : 'Live status lookup'}</small>
                  </span>
                </div>
              </div>

              <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder={isMr ? 'विनंती नंबर (उदा. HR_...)' : 'Request ID (e.g. HR_...)'}
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  required
                  className="px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-mono font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                />
                <input
                  type="tel"
                  placeholder={isMr ? '१० अंकी मोबाईल नंबर' : '10-digit mobile'}
                  value={lookupMobile}
                  onChange={(e) => setLookupMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  pattern="[6-9][0-9]{9}"
                  required
                  className="px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                />
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="px-5 py-3 rounded-xl bg-[#f2c230] hover:bg-[#e5b522] text-[#171711] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 border border-[#b78e14]/30"
                >
                  {lookupLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
                  <span>{isMr ? 'स्थिती पहा' : 'Check Status'}</span>
                </button>
              </form>

              {lookupError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-center gap-2">
                  <AlertCircle size={18} />
                  <span>{lookupError}</span>
                </div>
              )}

              {lookupResult && (
                <div className="p-5 rounded-xl bg-white border border-[#e8e5dc] space-y-3 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ece9df]">
                    <div>
                      <div className="text-xs font-mono text-[#807d72]">{lookupResult.id}</div>
                      <div className="text-lg font-black text-[#171711]">
                        {cityLabel(lookupResult.trip?.pickup, lang)} &rarr; {cityLabel(lookupResult.trip?.drop, lang)}
                      </div>
                    </div>
                    {lookupResult.status && <HireStatusBadge status={lookupResult.status} />}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-[#fffdf6] rounded-xl border border-[#ece9df]">
                      <div className="text-[#807d72]">{isMr ? 'तारीख आणि वेळ' : 'Date & Timing'}</div>
                      <div className="font-extrabold text-[#171711] mt-0.5">
                        {isMr ? dateLabel(lookupResult.trip?.startDate, 'mr') : lookupResult.trip?.startDate} · {lookupResult.trip?.startTime}
                      </div>
                    </div>
                    <div className="p-3 bg-[#fffdf6] rounded-xl border border-[#ece9df]">
                      <div className="text-[#807d72]">{isMr ? 'तपशील / माहिती' : 'Description'}</div>
                      <div className="font-semibold text-[#171711] mt-0.5">
                        {lookupResult.notes || '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : confirmedRequest ? (
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 size={28} />
                </div>
                <div>
                  <p className="help-kicker">{isMr ? 'विनंती पाठवली' : 'REQUEST SUBMITTED'}</p>
                  <h2 className="text-2xl sm:text-3xl font-black text-[#171711] mt-1">
                    {isMr ? 'बस भाड्याची विनंती मिळाली!' : 'Bus hire request received!'}
                  </h2>
                  <p className="text-sm font-semibold text-emerald-800 mt-1">
                    {isMr
                      ? `आमची टीम लवकरच तुमच्या +91 ${confirmedRequest.customer.mobile} या नंबरवर फोन करेल.`
                      : `Our team will contact you shortly on +91 ${confirmedRequest.customer.mobile}.`}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#f9eed0] border border-[#e6d18a] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5e4a08]">
                    {isMr ? 'विनंती नंबर (Request ID)' : 'Request ID'}
                  </div>
                  <div className="text-xl font-black font-mono text-[#171711]">
                    {confirmedRequest.id}
                  </div>
                </div>
                <HireStatusBadge status={confirmedRequest.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">{isMr ? 'नाव' : 'Name'}</div>
                  <div className="font-bold text-[#171711] mt-0.5">{confirmedRequest.customer.name}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">{isMr ? 'कुठून → कुठे' : 'From → To'}</div>
                  <div className="font-bold text-[#171711] mt-0.5">
                    {cityLabel(confirmedRequest.trip.pickup, lang)} &rarr; {cityLabel(confirmedRequest.trip.drop, lang)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">{isMr ? 'तारीख आणि वेळ' : 'Date & Timing'}</div>
                  <div className="font-bold text-[#171711] mt-0.5">
                    {isMr ? dateLabel(confirmedRequest.trip.startDate, 'mr') : confirmedRequest.trip.startDate} · {confirmedRequest.trip.startTime}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">{isMr ? 'तपशील / माहिती' : 'Description'}</div>
                  <div className="font-semibold text-[#171711] mt-0.5">
                    {confirmedRequest.notes || '—'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setMode('lookup')}
                  className="px-5 py-3 rounded-xl bg-[#f2c230] hover:bg-[#e5b522] text-[#171711] font-extrabold text-sm cursor-pointer border border-[#b78e14]/30"
                >
                  {isMr ? 'विनंतीची स्थिती पहा' : 'Track This Request'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedRequest(null)
                    setDescription('')
                  }}
                  className="px-5 py-3 rounded-xl bg-white border border-[#e8e5dc] hover:bg-[#f9eed0]/50 text-[#171711] font-bold text-sm cursor-pointer"
                >
                  {isMr ? 'दुसरी विनंती करा' : 'Submit Another Request'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="help-faq-heading !mb-2">
                <div>
                  <p className="help-kicker">{isMr ? 'खाजगी बस बुकिंग' : 'BOOK PRIVATE BUS'}</p>
                  <h2>
                    {isMr ? 'बस भाड्यासाठी चौकशी फॉर्म' : 'Bus Hire Inquiry'}
                    <span>.</span>
                  </h2>
                </div>
              </div>

              {formError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-center gap-2">
                  <AlertCircle size={18} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Name & Contact Mobile */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    {isMr ? 'नाव *' : 'Name *'}
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isMr ? 'तुमचे नाव किंवा ग्रुपचे नाव' : 'Your name or group name'}
                    required
                    minLength={2}
                    maxLength={80}
                    className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-semibold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    {isMr ? 'मोबाईल नंबर *' : 'Mobile Number *'}
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 rounded-l-xl border-[1.5px] border-r-0 border-[#e8e5dc] bg-[#f9eed0]/60 text-xs font-extrabold text-[#5e4a08]">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder={isMr ? '१० अंकी मोबाईल नंबर' : '10-digit mobile'}
                      pattern="[6-9][0-9]{9}"
                      required
                      className="w-full px-4 py-3 rounded-r-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                    />
                  </div>
                </div>
              </div>

              {/* From -> To */}
              <datalist id="hire-cities">
                {QUICK_CITY_SUGGESTIONS.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <MapPin size={12} className="inline mr-1 text-[#b78e14]" />
                    {isMr ? 'कुठून निघायचे *' : 'From *'}
                  </label>
                  <input
                    type="text"
                    list="hire-cities"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder={isMr ? 'सुरुवातीचे ठिकाण' : 'Pickup location'}
                    required
                    className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-semibold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const prev = pickupLocation
                    setPickupLocation(dropLocation)
                    setDropLocation(prev)
                  }}
                  title={isMr ? 'ठिकाण अदलाबदल करा' : 'Swap From and To'}
                  className="h-11 px-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white hover:bg-[#f9eed0] text-[#5e4a08] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ArrowLeftRight size={15} />
                </button>

                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <MapPin size={12} className="inline mr-1 text-[#67944a]" />
                    {isMr ? 'कुठे जायचे *' : 'To *'}
                  </label>
                  <input
                    type="text"
                    list="hire-cities"
                    value={dropLocation}
                    onChange={(e) => setDropLocation(e.target.value)}
                    placeholder={isMr ? 'पोहोचण्याचे ठिकाण' : 'Drop destination'}
                    required
                    className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-semibold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
              </div>

              {/* Date & Timing */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <Calendar size={12} className="inline mr-1" />
                    {isMr ? 'तारीख *' : 'Date *'}
                  </label>
                  <input
                    type="date"
                    min={minDate}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <Clock size={12} className="inline mr-1" />
                    {isMr ? 'वेळ *' : 'Timing *'}
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="w-full px-3.5 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
              </div>

              {/* Description Box */}
              <div>
                <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                  {isMr ? 'तपशील / माहिती *' : 'Description *'}
                </label>
                <textarea
                  rows={4}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={400}
                  placeholder={
                    isMr
                      ? 'प्रवासाची माहिती लिहा (किती प्रवासी, AC किंवा Non-AC बस, परतीची तारीख, कुठून घ्यायचे इ.)'
                      : 'Write your requirements (no. of passengers, AC / Non-AC bus, return date, pickup landmark, etc.)'
                  }
                  className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-medium text-[#171711] focus:outline-none focus:border-[#b78e14]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 rounded-xl bg-[#f2c230] hover:bg-[#e5b522] text-[#171711] font-black text-base shadow-sm border border-[#b78e14]/35 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>{isMr ? 'विनंती पाठवत आहे...' : 'Submitting Request...'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    <span>{isMr ? 'बस भाड्याची विनंती पाठवा' : 'Submit Bus Hire Request'}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </section>

      <footer className="help-footer">
        <span>{isMr ? '© २०२६ उदय ट्रॅव्हल्स' : '© 2026 Uday Travels'}</span>
        <span>{isMr ? 'आनंदी आणि सुरक्षित प्रवासासाठी' : 'MADE FOR THE ROAD AHEAD'}</span>
        <Link href="/">
          {isMr ? 'मुख्य पानावर जा' : 'Back home'} <ArrowLeft size={14} aria-hidden="true" />
        </Link>
      </footer>
    </main>
  )
}
