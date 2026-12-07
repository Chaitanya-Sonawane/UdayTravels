'use client'

import React, { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bus,
  BusFront,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Headset,
  IndianRupee,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Route,
  Search,
  Sparkles,
  Users,
} from 'lucide-react'

const TRIP_PURPOSES = [
  'Wedding / Baraat',
  'Pilgrimage / Darshan',
  'Family Tour',
  'Corporate / Event',
  'College / School Trip',
  'Airport / Railway Group',
] as const

const CHARTER_AMENITY_OPTIONS = [
  'Luggage Carrier',
  'Music & Mic System',
  'Pushback Seats',
  'Multiple Pickups',
  'First Aid & Water',
  'Night Travel',
] as const

const ALL_INDIA_HUB_SUGGESTIONS = [
  'Ahilyanagar',
  'Pune',
  'Mumbai',
  'Thane',
  'Navi Mumbai',
  'Shirdi',
  'Nashik',
  'Chhatrapati Sambhajinagar',
  'Kolhapur',
  'Satara',
  'Sangli',
  'Solapur',
  'Mahabaleshwar',
  'Lonavala',
  'Alibag',
  'Ratnagiri',
  'Nagpur',
  'Amravati',
  'Jalgaon',
  'Dhule',
  'Akola',
  'Latur',
  'Nanded',
  'Tuljapur',
  'Pandharpur',
  'Bhimashankar',
  'Trimbakeshwar',
  'Ashtavinayak',
  'Goa',
  'Hyderabad',
  'Bengaluru',
  'Surat',
  'Ahmedabad',
  'Indore',
  'Ujjain',
]
import { todayIST, getNextDate } from '@/lib/time/ist'
import {
  HIRE_FLEET_BUSES,
  HIRE_ESTIMATE_DISCLAIMER,
  type HireBusSeater,
  type HireDistanceDoc,
} from '@/lib/hire/constants'
import type { HireEstimateResult, HireRequestDoc, HireTripType } from '@/lib/hire/schema'
import HireStatusBadge from '@/components/hire/HireStatusBadge'

export default function BusHirePage() {
  const minDate = useMemo(() => todayIST(), [])
  const defaultStart = useMemo(() => getNextDate(minDate, 1), [minDate])

  const [mode, setMode] = useState<'request' | 'lookup'>('request')
  const [fleet, setFleet] = useState(HIRE_FLEET_BUSES)
  const [distances, setDistances] = useState<HireDistanceDoc[]>([])

  // Form fields
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [pickupLocation, setPickupLocation] = useState('Ahilyanagar')
  const [dropLocation, setDropLocation] = useState('Pune')
  const [pickupAddress, setPickupAddress] = useState('')
  const [viaStops, setViaStops] = useState('')
  const [purpose, setPurpose] = useState<string>('Family Tour')
  const [tripType, setTripType] = useState<HireTripType>('roundTrip')
  const [startDate, setStartDate] = useState(defaultStart)
  const [startTime, setStartTime] = useState('07:00')
  const [returnDate, setReturnDate] = useState(defaultStart)
  const [returnTime, setReturnTime] = useState('21:00')
  const [passengers, setPassengers] = useState<number>(30)
  const [busType, setBusType] = useState<HireBusSeater>(33)
  const [ac, setAc] = useState<boolean>(true)
  const [amenities, setAmenities] = useState<string[]>(['Pushback Seats'])
  const [notes, setNotes] = useState('')

  // Dynamic availability + estimate
  const [availableBusTypes, setAvailableBusTypes] = useState<HireBusSeater[]>([33, 44, 55])
  const [estimate, setEstimate] = useState<HireEstimateResult | null>(null)
  const [checkingAvail, setCheckingAvail] = useState(false)

  // Submission state
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmedRequest, setConfirmedRequest] = useState<HireRequestDoc | null>(null)

  // Lookup state
  const [lookupId, setLookupId] = useState('')
  const [lookupMobile, setLookupMobile] = useState('')
  const [lookupLoading, setLookupLoading] = useState(false)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [lookupResult, setLookupResult] = useState<Partial<HireRequestDoc> | null>(null)

  useEffect(() => {
    fetch('/api/hire/meta')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        if (Array.isArray(data.fleet)) setFleet(data.fleet)
        if (Array.isArray(data.distances)) setDistances(data.distances)
      })
      .catch(() => {})
  }, [])

  // Auto-check availability & live estimate when trip inputs change
  useEffect(() => {
    if (!startDate || startDate < minDate) return
    if (tripType === 'roundTrip' && returnDate < startDate) return

    const timer = setTimeout(async () => {
      setCheckingAvail(true)
      try {
        const res = await fetch('/api/hire/estimate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pickupLocation,
            dropLocation,
            tripType,
            startDate,
            returnDate: tripType === 'roundTrip' ? returnDate : null,
            busType,
            ac,
          }),
        })
        if (res.ok) {
          const data = await res.json()
          const types = (data.availableBusTypes || []) as HireBusSeater[]
          setAvailableBusTypes(types)
          setEstimate(data.estimate || null)
          if (types.length > 0 && !types.includes(busType)) {
            setBusType(types[0]!)
          }
        }
      } catch {
        // Keep last valid state on transient error
      } finally {
        setCheckingAvail(false)
      }
    }, 220)

    return () => clearTimeout(timer)
  }, [pickupLocation, dropLocation, tripType, startDate, returnDate, busType, ac, minDate])

  const citySuggestions = useMemo(() => {
    const s = new Set<string>(ALL_INDIA_HUB_SUGGESTIONS)
    distances.forEach((d) => {
      if (d.pickupCity) s.add(d.pickupCity)
      if (d.dropCity) s.add(d.dropCity)
    })
    return Array.from(s).sort()
  }, [distances])

  const toggleAmenity = (item: string) => {
    setAmenities((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (startDate < minDate) {
      setFormError('Start date cannot be in the past.')
      return
    }
    if (tripType === 'roundTrip' && returnDate < startDate) {
      setFormError('Return date must be on or after start date.')
      return
    }
    if (passengers > busType) {
      setFormError(
        `Passenger count (${passengers}) exceeds the selected ${busType}-seater bus capacity.`
      )
      return
    }
    if (!availableBusTypes.includes(busType)) {
      setFormError(
        'Selected bus type has no available bus for these dates. Please choose another bus or date.'
      )
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/hire/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          mobile,
          pickupLocation,
          dropLocation,
          pickupAddress,
          viaStops,
          purpose,
          tripType,
          startDate,
          startTime,
          returnDate: tripType === 'roundTrip' ? returnDate : null,
          returnTime: tripType === 'roundTrip' ? returnTime : null,
          passengers: Number(passengers),
          busType,
          ac,
          amenities,
          notes,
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
      {/* Crisp White Header Bar matching Help Page */}
      <div className="w-full bg-white border-b border-gray-200/90 shadow-2xs">
        <header className="help-header !border-b-0 bg-white">
          <Link
            href="/"
            className="help-brand flex items-center gap-2.5 group"
            aria-label="Uday Travels home"
          >
            <span
              className="brand-logo-mark w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-xs shadow-xs transition-transform group-hover:scale-105 shrink-0"
              style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}
            >
              UT
            </span>
            <span className="font-black text-sm tracking-widest text-gray-950 group-hover:text-black transition-colors font-sans">
              UDAY TRAVELS
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/availability"
              className="help-book-link !border-gray-900 !text-gray-900 hover:!bg-gray-100 transition-colors"
            >
              Daily Buses <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </header>
      </div>

      {/* Editorial Sunlit Hero Band matching Help Page */}
      <section className="help-hero-band">
        <div className="help-hero-copy">
          <p className="help-kicker">
            <span /> UDAY TRAVELS · CHARTER &amp; GROUP BUS HIRE
          </p>
          <h1>
            Hire a Full Uday Travels Bus
            <br />
            <em>made for your group.</em>
          </h1>
          <p>
            Travel <strong>Anywhere to Anywhere</strong> across Maharashtra &amp; India — private 33, 44 &amp; 55-seater coaches for weddings, family trips, pilgrimages, and corporate tours.
          </p>
          <a href="tel:+919890066580" className="help-hero-phone">
            <Phone size={16} aria-hidden="true" />
            <span>
              <small>CHARTER DESK · DIRECT LINE</small>
              <strong>Call +91 98900 66580</strong>
            </span>
            <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>

        <div className="help-hero-art" aria-hidden="true">
          <span className="help-sun" />
          <span className="help-orbit help-orbit-one" />
          <span className="help-orbit help-orbit-two" />
          <span className="help-art-label">
            PRIVATE COACH
            <br />
            ON YOUR SCHEDULE
          </span>
          <BusFront className="help-art-bus" strokeWidth={1.2} />
          <span className="help-art-route">
            <i /> 33 · 44 · 55 <b>SEATERS</b> <i />
          </span>
        </div>
      </section>

      {/* Split Editorial Workspace (Left Cream Sidebar + Right Cream/White Form Panel) */}
      <section className="help-workspace" aria-label="Bus Hire Workspace">
        {/* Left Sidebar matching Help Sidebar */}
        <aside className="help-sidebar space-y-5">
          <div>
            <div className="help-sidebar-heading">
              <span>CHARTER MENU</span>
              <strong>What would you like to do?</strong>
            </div>

            <nav aria-label="Bus Hire modes" className="help-category-list">
              <button
                type="button"
                className={`help-category ${mode === 'request' ? 'active' : ''}`}
                onClick={() => setMode('request')}
              >
                <ClipboardList size={18} aria-hidden="true" />
                <span>Request Bus Hire</span>
                <ArrowRight className="help-category-arrow" size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                className={`help-category ${mode === 'lookup' ? 'active' : ''}`}
                onClick={() => setMode('lookup')}
              >
                <Search size={18} aria-hidden="true" />
                <span>Track Request Status</span>
                <ArrowRight className="help-category-arrow" size={16} aria-hidden="true" />
              </button>
            </nav>
          </div>

          {/* Live Instant Estimate Card inside Cream Sidebar */}
          {mode === 'request' && (
            <div className="rounded-xl bg-white border border-[#e8e5dc] p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[#66500a]">
                <span>Instant Estimate</span>
                <IndianRupee size={14} className="text-[#b78e14]" />
              </div>

              {estimate ? (
                <div className="space-y-2.5">
                  <div>
                    <div className="text-2xl font-black text-[#171711] tracking-tight">
                      {estimate.available && estimate.amount
                        ? `INR ${estimate.amount.toLocaleString('en-IN')}`
                        : 'Quote on request'}
                    </div>
                    <div className="text-[11px] text-[#77746a] mt-0.5">
                      {estimate.available
                        ? `${estimate.days} day(s) · ${busType}-Seater ${ac ? 'AC' : 'Non-AC'}`
                        : 'Custom city pair — our team will call you with exact pricing.'}
                    </div>
                  </div>

                  {estimate.available && (
                    <div className="pt-2.5 border-t border-[#ece9de] space-y-1.5 text-[11px] text-[#5a584f]">
                      {estimate.distanceKm && (
                        <div className="flex justify-between gap-2">
                          <span>Distance / billed km</span>
                          <strong className="font-mono text-[#171711]">
                            {estimate.distanceKm} / {estimate.chargeableKm} km
                          </strong>
                        </div>
                      )}
                      <div className="flex justify-between gap-2">
                        <span>Coach rate</span>
                        <strong className="font-mono text-[#171711]">
                          INR {estimate.ratePerKm}/km
                        </strong>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Driver allowance ({estimate.days}d)</span>
                        <strong className="font-mono text-[#171711]">
                          INR {estimate.driverAllowanceTotal.toLocaleString('en-IN')}
                        </strong>
                      </div>
                      {estimate.nightHaltTotal > 0 && (
                        <div className="flex justify-between gap-2">
                          <span>Night halt ({estimate.nights}n)</span>
                          <strong className="font-mono text-[#171711]">
                            INR {estimate.nightHaltTotal.toLocaleString('en-IN')}
                          </strong>
                        </div>
                      )}
                    </div>
                  )}

                  <p className="text-[10px] leading-relaxed bg-[#f9eed0]/60 border border-[#e8d9a4] rounded-lg p-2.5 text-[#5e4a08] font-semibold">
                    {HIRE_ESTIMATE_DISCLAIMER}
                  </p>
                </div>
              ) : (
                <div className="text-xs text-[#77746a]">
                  Choose cities &amp; dates to view live estimate.
                </div>
              )}
            </div>
          )}

          {/* Fleet Templates Summary */}
          <div className="space-y-1.5 pt-1 border-t border-[#e9e6dc]">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#807d72]">
              Available Fleet Coaches
            </div>
            {fleet.map((b) => (
              <div
                key={b.busId}
                className="flex items-center justify-between text-xs py-1 text-[#171711]"
              >
                <span className="font-bold">{b.capacity}-Seater</span>
                <span className="font-mono text-[11px] text-[#77746a]">{b.busNumber}</span>
              </div>
            ))}
          </div>

          <div className="help-sidebar-note">
            <span className="help-online-dot" />
            <span>
              <strong>Real people, ready to help</strong>
              <small>Call or message us for group quotes</small>
              <a href="https://wa.me/919890066580" target="_blank" rel="noreferrer">
                <MessageCircle size={14} aria-hidden="true" /> Chat on WhatsApp
              </a>
            </span>
          </div>
        </aside>

        {/* Right Main Panel matching .help-faq-panel */}
        <div className="help-faq-panel">
          {mode === 'lookup' ? (
            <div className="space-y-6">
              <div className="help-faq-heading !mb-4">
                <div>
                  <p className="help-kicker">CHECK YOUR CHARTER STATUS</p>
                  <h2>
                    Track your hire
                    <br className="help-title-break" /> request<span>.</span>
                  </h2>
                </div>
                <div className="help-support-stamp">
                  <Headset size={21} aria-hidden="true" />
                  <span>
                    Charter desk
                    <small>Live status lookup</small>
                  </span>
                </div>
              </div>

              <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Request ID (e.g. HR_20261205_ABCD)"
                  value={lookupId}
                  onChange={(e) => setLookupId(e.target.value)}
                  required
                  className="px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-mono font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                />
                <input
                  type="tel"
                  placeholder="10-digit mobile"
                  value={lookupMobile}
                  onChange={(e) => setLookupMobile(e.target.value)}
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
                  <span>Check Status</span>
                </button>
              </form>

              {lookupError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-center gap-2">
                  <AlertCircle size={18} />
                  <span>{lookupError}</span>
                </div>
              )}

              {lookupResult && (
                <div className="p-5 rounded-xl bg-white border border-[#e8e5dc] space-y-4 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ece9df]">
                    <div>
                      <div className="text-xs font-mono text-[#807d72]">{lookupResult.id}</div>
                      <div className="text-lg font-black text-[#171711]">
                        {lookupResult.trip?.pickup} &rarr; {lookupResult.trip?.drop}
                      </div>
                    </div>
                    {lookupResult.status && <HireStatusBadge status={lookupResult.status} />}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-[#fffdf6] rounded-xl border border-[#ece9df]">
                      <div className="text-[#807d72]">Travel Date</div>
                      <div className="font-extrabold text-[#171711] mt-0.5">
                        {lookupResult.trip?.startDate}
                        {lookupResult.trip?.returnDate ? ` to ${lookupResult.trip.returnDate}` : ''}
                      </div>
                    </div>
                    <div className="p-3 bg-[#fffdf6] rounded-xl border border-[#ece9df]">
                      <div className="text-[#807d72]">Coach</div>
                      <div className="font-extrabold text-[#171711] mt-0.5">
                        {lookupResult.busType}-Seater {lookupResult.ac ? 'AC' : 'Non-AC'}
                      </div>
                    </div>
                    <div className="p-3 bg-[#fffdf6] rounded-xl border border-[#ece9df]">
                      <div className="text-[#807d72]">Confirmed / Estimated Fare</div>
                      <div className="font-extrabold text-[#171711] mt-0.5">
                        {lookupResult.finalPrice
                          ? `INR ${lookupResult.finalPrice.toLocaleString('en-IN')}`
                          : lookupResult.estimate?.label || 'Quote on request'}
                      </div>
                    </div>
                  </div>

                  {lookupResult.assignedBusNumber && (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs space-y-1">
                      <div className="font-extrabold uppercase tracking-wider">Assigned Fleet &amp; Driver</div>
                      <div>
                        Bus: <span className="font-mono font-bold">{lookupResult.assignedBusNumber}</span>
                      </div>
                      {lookupResult.assignedDriver && (
                        <div>
                          Driver: <span className="font-bold">{lookupResult.assignedDriver.name}</span> (
                          <a href={`tel:${lookupResult.assignedDriver.mobile}`} className="underline font-mono">
                            {lookupResult.assignedDriver.mobile}
                          </a>
                          )
                        </div>
                      )}
                    </div>
                  )}

                  {lookupResult.cancellationReason && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs">
                      <strong>Cancelled:</strong> {lookupResult.cancellationReason}
                      {typeof lookupResult.refundAmount === 'number' && lookupResult.refundAmount > 0 && (
                        <span> (Refund recorded: INR {lookupResult.refundAmount.toLocaleString('en-IN')})</span>
                      )}
                    </div>
                  )}

                  {lookupResult.rejectionReason && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                      <strong>Note from Uday Travels:</strong> {lookupResult.rejectionReason}
                    </div>
                  )}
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
                  <p className="help-kicker">REQUEST CONFIRMED</p>
                  <h2 className="text-2xl sm:text-3xl font-black text-[#171711] mt-1">
                    Hire request received!
                  </h2>
                  <p className="text-sm font-semibold text-emerald-800 mt-1">
                    We will call you shortly on +91 {confirmedRequest.customer.mobile} to confirm availability and finalize pricing.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#f9eed0] border border-[#e6d18a] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5e4a08]">
                    Request ID
                  </div>
                  <div className="text-xl font-black font-mono text-[#171711]">
                    {confirmedRequest.id}
                  </div>
                </div>
                <HireStatusBadge status={confirmedRequest.status} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">Route &amp; Trip Type</div>
                  <div className="font-bold text-[#171711] mt-0.5">
                    {confirmedRequest.trip.pickup} &rarr; {confirmedRequest.trip.drop} ({confirmedRequest.trip.tripType})
                  </div>
                  {confirmedRequest.trip.viaStops && (
                    <div className="text-xs text-[#5a584f] mt-1">
                      Via: {confirmedRequest.trip.viaStops}
                    </div>
                  )}
                  {confirmedRequest.trip.purpose && (
                    <div className="text-xs text-[#876200] font-semibold mt-0.5">
                      {confirmedRequest.trip.purpose}
                    </div>
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">Dates &amp; Departure</div>
                  <div className="font-bold text-[#171711] mt-0.5">
                    {confirmedRequest.trip.startDate} at {confirmedRequest.trip.startTime}
                    {confirmedRequest.trip.returnDate
                      ? ` (Return: ${confirmedRequest.trip.returnDate}${confirmedRequest.trip.returnTime ? ` at ${confirmedRequest.trip.returnTime}` : ''})`
                      : ''}
                  </div>
                  {confirmedRequest.trip.pickupAddress && (
                    <div className="text-xs text-[#5a584f] mt-1">
                      Pickup point: {confirmedRequest.trip.pickupAddress}
                    </div>
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">Selected Bus</div>
                  <div className="font-bold text-[#171711] mt-0.5">
                    {confirmedRequest.busType}-Seater {confirmedRequest.ac ? 'AC' : 'Non-AC'} ({confirmedRequest.trip.passengers} passengers)
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#e8e5dc]">
                  <div className="text-xs text-[#807d72]">Estimated Fare</div>
                  <div className="font-black text-[#171711] mt-0.5">
                    {confirmedRequest.estimate?.label || 'Quote on request'}
                  </div>
                </div>
              </div>

              <p className="text-xs text-[#77746a]">{HIRE_ESTIMATE_DISCLAIMER}</p>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setMode('lookup')}
                  className="px-5 py-3 rounded-xl bg-[#f2c230] hover:bg-[#e5b522] text-[#171711] font-extrabold text-sm cursor-pointer border border-[#b78e14]/30"
                >
                  Track This Request
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedRequest(null)
                    setNotes('')
                  }}
                  className="px-5 py-3 rounded-xl bg-white border border-[#e8e5dc] hover:bg-[#f9eed0]/50 text-[#171711] font-bold text-sm cursor-pointer"
                >
                  Submit Another Request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="help-faq-heading !mb-2">
                <div>
                  <p className="help-kicker">REQUEST YOUR CHARTER COACH</p>
                  <h2>
                    Trip &amp; coach
                    <br className="help-title-break" /> details<span>.</span>
                  </h2>
                </div>
                <div className="help-support-stamp">
                  {checkingAvail ? (
                    <Loader2 size={20} className="animate-spin text-[#b78e14]" />
                  ) : (
                    <Bus size={21} aria-hidden="true" />
                  )}
                  <span>
                    {checkingAvail ? 'Checking fleet...' : 'Live availability'}
                    <small>Only free coaches shown</small>
                  </span>
                </div>
              </div>

              {formError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold flex items-center gap-2">
                  <AlertCircle size={18} className="shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Trip Type */}
              <div>
                <div className="help-list-heading !mt-0 !mb-3">
                  <span>TRIP TYPE</span>
                  <span>SELECT FORMAT</span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'roundTrip' as const, label: 'Round Trip' },
                    { id: 'oneWay' as const, label: 'One Way' },
                    { id: 'local' as const, label: 'Local / Full Day' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTripType(opt.id)}
                      className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold border transition-all cursor-pointer ${
                        tripType === opt.id
                          ? 'bg-[#f6e196] text-[#171711] border-[#b78e14] shadow-2xs'
                          : 'bg-white text-[#5a584f] border-[#e8e5dc] hover:bg-[#f9eed0]/60'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Contact Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name or organization"
                    required
                    minLength={2}
                    maxLength={80}
                    className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-semibold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    10-Digit Mobile Number *
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 rounded-l-xl border-[1.5px] border-r-0 border-[#e8e5dc] bg-[#f9eed0]/60 text-xs font-extrabold text-[#5e4a08]">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      placeholder="98XXXXXXXX"
                      pattern="[6-9][0-9]{9}"
                      required
                      className="w-full px-4 py-3 rounded-r-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                    />
                  </div>
                </div>
              </div>

              {/* Anywhere to Anywhere Locations */}
              <datalist id="hire-cities">
                {citySuggestions.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>

              <div className="space-y-3">
                <div className="help-list-heading !mt-0 !mb-1">
                  <span>ANYWHERE TO ANYWHERE ROUTE</span>
                  <span>CUSTOM CITIES, TOWNS &amp; STOPS</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2.5">
                  <div>
                    <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                      <MapPin size={12} className="inline mr-1 text-[#b78e14]" />
                      Pickup City / Village / Origin *
                    </label>
                    <input
                      type="text"
                      list="hire-cities"
                      value={pickupLocation}
                      onChange={(e) => setPickupLocation(e.target.value)}
                      placeholder="Any city, town or landmark..."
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
                    title="Swap Pickup and Drop locations"
                    className="h-11 px-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white hover:bg-[#f9eed0] text-[#5e4a08] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ArrowLeftRight size={15} />
                  </button>

                  <div>
                    <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                      <MapPin size={12} className="inline mr-1 text-[#67944a]" />
                      Drop City / Destination *
                    </label>
                    <input
                      type="text"
                      list="hire-cities"
                      value={dropLocation}
                      onChange={(e) => setDropLocation(e.target.value)}
                      placeholder="Anywhere in Maharashtra or India..."
                      required
                      className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-semibold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                      Exact Boarding Address / Venue Landmark (Optional)
                    </label>
                    <input
                      type="text"
                      value={pickupAddress}
                      onChange={(e) => setPickupAddress(e.target.value)}
                      maxLength={200}
                      placeholder="e.g. Savedi Rd Wedding Hall, Campus Gate, Airport T2"
                      className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-medium text-[#171711] focus:outline-none focus:border-[#b78e14]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                      <Route size={12} className="inline mr-1 text-[#b78e14]" />
                      Via Stops / Multi-City Halts (Optional)
                    </label>
                    <input
                      type="text"
                      value={viaStops}
                      onChange={(e) => setViaStops(e.target.value)}
                      maxLength={240}
                      placeholder="e.g. Shirdi → Trimbakeshwar → Panchavati"
                      className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-medium text-[#171711] focus:outline-none focus:border-[#b78e14]"
                    />
                  </div>
                </div>
              </div>

              {/* Dates & Time (with Return Time for round trips) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <Calendar size={12} className="inline mr-1" />
                    Start Date *
                  </label>
                  <input
                    type="date"
                    min={minDate}
                    value={startDate}
                    onChange={(e) => {
                      const next = e.target.value
                      setStartDate(next)
                      if (returnDate < next) setReturnDate(next)
                    }}
                    required
                    className="w-full px-3.5 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <Clock size={12} className="inline mr-1" />
                    Pickup Time *
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="w-full px-3.5 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
                {tripType === 'roundTrip' && (
                  <>
                    <div>
                      <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                        <Calendar size={12} className="inline mr-1" />
                        Return Date *
                      </label>
                      <input
                        type="date"
                        min={startDate || minDate}
                        value={returnDate}
                        onChange={(e) => setReturnDate(e.target.value)}
                        required
                        className="w-full px-3.5 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                        <Clock size={12} className="inline mr-1" />
                        Return Time
                      </label>
                      <input
                        type="time"
                        value={returnTime}
                        onChange={(e) => setReturnTime(e.target.value)}
                        className="w-full px-3.5 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Trip Purpose */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-[#5a584f]">
                  Trip Purpose
                </label>
                <div className="flex flex-wrap gap-2">
                  {TRIP_PURPOSES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPurpose(p)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        purpose === p
                          ? 'bg-[#f6e196] text-[#171711] border-[#b78e14]'
                          : 'bg-white text-[#5a584f] border-[#e8e5dc] hover:bg-[#f9eed0]/50'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Coach Selection */}
              <div className="space-y-3">
                <div className="help-list-heading !mt-2">
                  <span>SELECT AVAILABLE COACH CAPACITY</span>
                  <span>{String(availableBusTypes.length).padStart(2, '0')} AVAILABLE</span>
                </div>

                {availableBusTypes.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#f9eed0] border border-[#e6d18a] text-[#5e4a08] text-xs font-bold">
                    All fleet buses are currently booked or scheduled on route trips for these dates. Please choose different dates.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {fleet
                      .filter((bus) => availableBusTypes.includes(bus.capacity))
                      .map((bus) => {
                        const selected = busType === bus.capacity
                        return (
                          <button
                            key={bus.busId}
                            type="button"
                            onClick={() => {
                              setBusType(bus.capacity)
                              if (passengers > bus.capacity) setPassengers(bus.capacity)
                            }}
                            className={`p-4 rounded-xl border-[1.5px] text-left transition-all cursor-pointer ${
                              selected
                                ? 'bg-[#f6e196]/60 border-[#b78e14] shadow-2xs'
                                : 'bg-white border-[#e8e5dc] hover:bg-[#f9eed0]/40'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-base font-black text-[#171711]">
                                {bus.capacity}-Seater
                              </span>
                              <Bus
                                size={18}
                                className={selected ? 'text-[#876200]' : 'text-[#8c887b]'}
                              />
                            </div>
                            <div className="text-xs font-semibold text-[#5a584f] mt-0.5">
                              {bus.label}
                            </div>
                            <div className="text-[11px] font-mono text-[#8c887b] mt-1">
                              {bus.busNumber}
                            </div>
                          </button>
                        )
                      })}
                  </div>
                )}
              </div>

              {/* Passengers & AC */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    <Users size={12} className="inline mr-1" />
                    Number of Passengers * (Max {busType})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={busType}
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    required
                    className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-bold text-[#171711] focus:outline-none focus:border-[#b78e14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                    Coach Cooling Preference *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAc(true)}
                      className={`py-3 rounded-xl text-xs font-extrabold border-[1.5px] cursor-pointer ${
                        ac
                          ? 'bg-[#f6e196] text-[#171711] border-[#b78e14]'
                          : 'bg-white text-[#5a584f] border-[#e8e5dc]'
                      }`}
                    >
                      AC Coach
                    </button>
                    <button
                      type="button"
                      onClick={() => setAc(false)}
                      className={`py-3 rounded-xl text-xs font-extrabold border-[1.5px] cursor-pointer ${
                        !ac
                          ? 'bg-[#f6e196] text-[#171711] border-[#b78e14]'
                          : 'bg-white text-[#5a584f] border-[#e8e5dc]'
                      }`}
                    >
                      Non-AC Coach
                    </button>
                  </div>
                </div>
              </div>

              {/* Required Extras / Coach Preferences */}
              <div className="space-y-2">
                <label className="block text-xs font-extrabold text-[#5a584f]">
                  Coach Features &amp; Charter Requirements (Optional)
                </label>
                <div className="flex flex-wrap gap-2">
                  {CHARTER_AMENITY_OPTIONS.map((item) => {
                    const active = amenities.includes(item)
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleAmenity(item)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#f6e196] text-[#171711] border-[#b78e14]'
                            : 'bg-white text-[#5a584f] border-[#e8e5dc] hover:bg-[#f9eed0]/50'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {item}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#5a584f] mb-1.5">
                  Special Notes / Custom Multi-Day Schedule (Optional)
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={400}
                  placeholder="Mention pickup landmark, marriage/pilgrimage stops, luggage requirements, etc."
                  className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#e8e5dc] bg-white text-sm font-medium text-[#171711] focus:outline-none focus:border-[#b78e14]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || availableBusTypes.length === 0}
                className="w-full py-4 rounded-xl bg-[#f2c230] hover:bg-[#e5b522] text-[#171711] font-black text-base shadow-sm border border-[#b78e14]/35 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Submitting Request...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={18} />
                    <span>Request Bus Hire Quote</span>
                  </>
                )}
              </button>

              <div className="help-bottom-note">
                <span>Prefer booking by phone?</span>
                <div className="help-bottom-links">
                  <a
                    href="https://wa.me/919890066580"
                    target="_blank"
                    rel="noreferrer"
                    className="help-bottom-wa"
                  >
                    <MessageCircle size={14} aria-hidden="true" /> Chat on WhatsApp
                  </a>
                  <a href="tel:+919890066580" className="help-bottom-phone">
                    <Phone size={14} aria-hidden="true" /> +91 98900 66580
                  </a>
                </div>
              </div>
            </form>
          )}
        </div>
      </section>

      <footer className="help-footer">
        <span>© 2026 Uday Travels</span>
        <span>MADE FOR THE ROAD AHEAD</span>
        <Link href="/">
          Back home <ArrowLeft size={14} aria-hidden="true" />
        </Link>
      </footer>
    </main>
  )
}
