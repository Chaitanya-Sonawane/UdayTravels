'use client'

import React, { useState, useRef } from 'react'
import {
  Bus,
  ShieldCheck,
  PhoneCall,
  MessageCircle,
  Users,
  CheckCircle2,
  Calendar,
  MapPin,
  Sparkles,
  ArrowRight,
  Clock,
  Compass,
} from 'lucide-react'

interface CoachOption {
  id: string
  name: string
  capacity: string
  seating: string
  badge: string
  description: string
  features: string[]
  image: string
  rateIndicator: string
}

const COACH_OPTIONS: CoachOption[] = [
  {
    id: 'coach-44',
    name: '44-Seater Luxury AC Coach',
    capacity: '44 Passengers',
    seating: '2+2 Pushback Configuration',
    badge: 'Most Popular',
    description:
      'Our flagship intercity coach designed for maximum comfort. Features plush high-back reclining seats, individual reading lamps, chilled AC, and generous boot space.',
    features: [
      '2+2 Pushback Reclining Seats',
      'Individual USB Mobile Chargers',
      'Dual Chilled Climate AC',
      'Under-Bus High Luggage Space',
      'Music & Public Address PA System',
    ],
    image: '/images/features/fleet-bus.jpg',
    rateIndicator: 'Ideal for Weddings & Corporate',
  },
  {
    id: 'coach-55',
    name: '55-Seater High-Capacity Cruiser',
    capacity: '55 Passengers',
    seating: '2+3 Spacious Seating',
    badge: 'Best Value for Large Groups',
    description:
      'Engineered for large delegations, student excursions, and family yatras to Shirdi & Shani Shingnapur with optimal per-seat economics and verified safety.',
    features: [
      'Maximum Seating Capacity (55 Seats)',
      'Extra-Wide Centre Aisle',
      'Spacious Overhead Luggage Racks',
      'GPS Live Tracking Enabled',
      'Speed Governor & First-Aid Certified',
    ],
    image: '/images/features/in-bus-comfort.jpg',
    rateIndicator: 'Best for Pilgrimages & College Tours',
  },
  {
    id: 'coach-33',
    name: '33-Seater Executive Coach',
    capacity: '33 Passengers',
    seating: '2+2 Executive Comfort',
    badge: 'Executive & Family',
    description:
      'A compact premium ride with superior air suspension for scenic ghat routes and city pickups. Perfect for private family outings and executive corporate transit.',
    features: [
      'Soft-Cushion Executive Seating',
      'Quiet Acoustic Cabin Insulation',
      'Panoramic UV-Protected Windows',
      'Smooth Highway Air Suspension',
      'Dedicated Sanitized Water Storage',
    ],
    image: '/images/features/travel-companion.jpg',
    rateIndicator: 'Perfect for VIP & Family Outings',
  },
]

const KEY_BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'Experienced Highway Captains',
    desc: 'Verified, background-checked commercial drivers with 10+ years on Pune-Ahilyanagar & Maharashtra corridors.',
  },
  {
    icon: Compass,
    title: '100% Customized Routes',
    desc: 'You decide door-to-door pickup points, scenic stopovers, scheduled food breaks, and drop locations.',
  },
  {
    icon: Clock,
    title: 'Strict Punctuality Guarantee',
    desc: 'Buses arrive at your pickup address 15 minutes prior to scheduled departure, verified via live GPS telemetry.',
  },
  {
    icon: CheckCircle2,
    title: 'Transparent Fixed Quotes',
    desc: 'Zero surge, zero hidden charges. Inclusive of toll taxes, fuel, driver allowance, and inter-district permits.',
  },
]

export default function BusHireSection() {
  const [selectedCoach, setSelectedCoach] = useState(
    COACH_OPTIONS[0]?.name || '44-Seater Luxury AC Coach'
  )
  const [pickupCity, setPickupCity] = useState('Ahilyanagar')
  const [dropCity, setDropCity] = useState('Pune')
  const [travelDate, setTravelDate] = useState('2026-12-05')
  const [passengerCount, setPassengerCount] = useState('44')
  const [contactPhone, setContactPhone] = useState('')
  const [inquirySubmitted, setInquirySubmitted] = useState(false)
  const [activeMobileIdx, setActiveMobileIdx] = useState(0)
  const mobileScrollRef = useRef<HTMLDivElement>(null)

  const handleMobileScroll = () => {
    if (!mobileScrollRef.current) return
    const container = mobileScrollRef.current
    const cardWidth = container.clientWidth * 0.82
    if (cardWidth <= 0) return
    const newIdx = Math.round(container.scrollLeft / cardWidth)
    setActiveMobileIdx(Math.min(Math.max(newIdx, 0), COACH_OPTIONS.length - 1))
  }

  const scrollToSlide = (idx: number) => {
    if (!mobileScrollRef.current) return
    const container = mobileScrollRef.current
    const cards = container.querySelectorAll<HTMLElement>('[data-coach-card]')
    if (cards[idx]) {
      cards[idx].scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      })
      setActiveMobileIdx(idx)
    }
  }

  const handleWhatsAppInquiry = (e: React.FormEvent) => {
    e.preventDefault()
    const message = `Hello Uday Travels, I would like to inquire about Bus Hire:%0A%0A• Coach: ${selectedCoach}%0A• From: ${pickupCity}%0A• To: ${dropCity}%0A• Date: ${travelDate}%0A• Passengers: ${passengerCount}%0A• Phone: ${contactPhone || 'Not provided'}%0A%0APlease provide available vehicles and estimated quotation.`
    const whatsappUrl = `https://wa.me/919822000000?text=${message}`
    window.open(whatsappUrl, '_blank')
    setInquirySubmitted(true)
  }

  return (
    <section
      id="bus-hire"
      className="w-full bg-[#FAF9F6] text-stone-900 py-16 sm:py-20 md:py-28 relative border-t border-stone-200/90 overflow-hidden font-sans"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 relative z-10">
        {/* SECTION HEADER MATCHING "MAKE THE ROAD YOURS" FONT & THEME */}
        <div className="text-left max-w-4xl mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-[#B45309] text-[11px] font-black tracking-widest uppercase mb-3.5 shadow-2xs">
            <Sparkles size={13} className="text-[#F8B018] stroke-[2.5]" />
            <span>Dedicated Charter &amp; Group Rentals</span>
          </div>

          <h2
            className="font-chakra font-black uppercase text-3xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-[4.75rem] leading-[0.88] tracking-[-0.03em] drop-shadow-xs"
            style={{ fontFamily: "'Chakra Petch', sans-serif" }}
          >
            <span className="text-[#0B0F19] block">
              BUS HIRE FOR<br />
              <span className="text-[#F8B018] drop-shadow-[0_2px_12px_rgba(248,176,24,0.35)]">
                EVERY SPECIAL JOURNEY.
              </span>
            </span>
          </h2>

          <p className="mt-3.5 sm:mt-5 max-w-2xl text-stone-600 text-sm sm:text-base md:text-lg leading-relaxed font-normal">
            Whether you are planning a grand wedding celebration, a family pilgrimage to Shirdi, a
            school field trip, or corporate offsites across Maharashtra — charter our sanitized,
            verified luxury coaches with professional highway captains.
          </p>
        </div>

        {/* 3 COACH OPTIONS CARDS (HORIZONTAL SCROLL ON MOBILE, 3-COLUMN GRID ON DESKTOP) */}
        <div
          ref={mobileScrollRef}
          onScroll={handleMobileScroll}
          className="flex md:grid md:grid-cols-3 gap-5 sm:gap-6 lg:gap-8 overflow-x-auto md:overflow-visible pb-4 md:pb-0 snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0 items-stretch"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {COACH_OPTIONS.map((coach) => (
            <div
              key={coach.id}
              data-coach-card
              className="w-[84vw] max-w-[340px] flex-shrink-0 snap-center md:w-auto md:max-w-none md:flex-shrink group bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-stone-200/90 shadow-[0_6px_24px_-6px_rgba(0,0,0,0.07)] hover:shadow-[0_20px_40px_-12px_rgba(248,176,24,0.25)] hover:border-[#F8B018] hover:-translate-y-1.5 transition-all duration-300 ease-out flex flex-col justify-between"
            >
              <div>
                {/* PHOTO CONTAINER */}
                <div className="relative rounded-xl sm:rounded-2xl overflow-hidden aspect-[16/10] sm:aspect-[16/9] bg-stone-100 shadow-xs mb-4 sm:mb-5">
                  <img
                    src={coach.image}
                    alt={coach.name}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 select-none"
                    loading="lazy"
                  />
                  {/* BADGE */}
                  <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-xs tracking-tight shadow-md flex items-center gap-1.5 border border-amber-300/60 backdrop-blur-xs">
                    <Bus size={13} className="text-[#0B0F19] stroke-[2.5]" />
                    <span>{coach.badge}</span>
                  </div>
                </div>

                {/* CAPACITY PILL */}
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 mb-2">
                  <Users size={14} className="text-[#F8B018] stroke-[2.5]" />
                  <span>{coach.capacity}</span>
                  <span className="text-stone-300">•</span>
                  <span className="text-stone-500 font-medium">{coach.seating}</span>
                </div>

                {/* TITLE */}
                <h3
                  className="font-chakra font-black uppercase text-lg sm:text-xl md:text-[22px] text-stone-900 group-hover:text-amber-800 transition-colors tracking-tight leading-snug"
                  style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                >
                  {coach.name}
                </h3>

                {/* DESCRIPTION */}
                <p className="mt-2 text-stone-600 text-xs sm:text-sm leading-relaxed font-normal">
                  {coach.description}
                </p>

                {/* FEATURES LIST */}
                <div className="mt-4 pt-4 border-t border-stone-100 space-y-2">
                  {coach.features.map((feat, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-stone-700">
                      <CheckCircle2
                        size={14}
                        className="text-[#F8B018] shrink-0 mt-0.5 stroke-[2.5]"
                      />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* ACTION FOOTER */}
              <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">{coach.rateIndicator}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCoach(coach.name)
                    const formEl = document.getElementById('hire-inquiry-form')
                    if (formEl) formEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-[#F8B018] text-[#B45309] hover:text-[#0B0F19] font-black text-xs transition-colors cursor-pointer"
                >
                  <span>Select Coach</span>
                  <ArrowRight size={13} strokeWidth={2.5} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* MOBILE PAGINATION PILLS */}
        <div className="flex md:hidden items-center justify-center gap-2 mt-4 pt-1">
          {COACH_OPTIONS.map((c, idx) => (
            <button
              key={c.id}
              onClick={() => scrollToSlide(idx)}
              aria-label={`Go to coach ${idx + 1}`}
              className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                activeMobileIdx === idx ? 'w-7 bg-[#F8B018]' : 'w-2 bg-stone-300 hover:bg-stone-400'
              }`}
            />
          ))}
        </div>

        {/* VALUE BENEFITS 4-GRID */}
        <div className="mt-14 sm:mt-18 pt-10 sm:pt-14 border-t border-stone-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-7">
          {KEY_BENEFITS.map((benefit, i) => {
            const Icon = benefit.icon
            return (
              <div
                key={i}
                className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-2xs hover:border-[#F8B018]/60 transition-colors"
              >
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200/60 text-[#D97706] flex items-center justify-center mb-3.5 shadow-2xs">
                  <Icon size={20} strokeWidth={2.4} />
                </div>
                <h4
                  className="font-chakra font-black uppercase text-base text-stone-900 tracking-tight"
                  style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                >
                  {benefit.title}
                </h4>
                <p className="mt-1.5 text-stone-600 text-xs sm:text-sm leading-relaxed">
                  {benefit.desc}
                </p>
              </div>
            )
          })}
        </div>

        {/* FAST QUOTATION & INQUIRY FORM */}
        <div
          id="hire-inquiry-form"
          className="mt-12 sm:mt-16 bg-white rounded-2xl sm:rounded-3xl border border-stone-200/90 shadow-xl p-6 sm:p-8 md:p-10"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left 5 Cols: Description and direct call options */}
            <div className="lg:col-span-5 space-y-4">
              <span className="text-xs font-black uppercase tracking-wider text-[#B45309]">
                Instant Quotation
              </span>
              <h3
                className="font-chakra font-black uppercase text-2xl sm:text-3xl text-stone-900 tracking-tight leading-tight"
                style={{ fontFamily: "'Chakra Petch', sans-serif" }}
              >
                REQUEST A QUICK <span className="text-[#F8B018]">BUS HIRE QUOTE</span>
              </h3>
              <p className="text-stone-600 text-xs sm:text-sm leading-relaxed">
                Fill out your travel details and send directly via WhatsApp to receive an itemized,
                custom quote within 15 minutes from our fleet desk.
              </p>

              <div className="pt-2 space-y-3">
                <a
                  href="tel:+919822000000"
                  className="flex items-center gap-3 p-3.5 rounded-xl bg-stone-50 hover:bg-amber-50 border border-stone-200/80 text-stone-900 text-xs sm:text-sm font-bold transition-colors group cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] flex items-center justify-center shrink-0">
                    <PhoneCall size={16} strokeWidth={2.5} />
                  </div>
                  <div>
                    <div className="text-[10px] text-stone-500 font-semibold uppercase">
                      Direct Hotline
                    </div>
                    <div className="text-stone-900 font-extrabold group-hover:text-amber-800">
                      +91 98220 00000
                    </div>
                  </div>
                </a>

                <div className="flex items-center gap-2 text-xs text-stone-500">
                  <Clock size={14} className="text-[#F8B018]" />
                  <span>Fleet dispatch desk available 24/7 for charter support.</span>
                </div>
              </div>
            </div>

            {/* Right 7 Cols: Interactive Form */}
            <form onSubmit={handleWhatsAppInquiry} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Pickup City */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                    Pickup Location
                  </label>
                  <div className="relative">
                    <MapPin
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#D97706]"
                    />
                    <input
                      type="text"
                      value={pickupCity}
                      onChange={(e) => setPickupCity(e.target.value)}
                      placeholder="e.g. Ahilyanagar / Pune"
                      required
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#F8B018] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {/* Drop City */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                    Destination / Route
                  </label>
                  <div className="relative">
                    <MapPin
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#D97706]"
                    />
                    <input
                      type="text"
                      value={dropCity}
                      onChange={(e) => setDropCity(e.target.value)}
                      placeholder="e.g. Pune / Shirdi / Mumbai"
                      required
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#F8B018] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {/* Travel Date */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                    Travel Date
                  </label>
                  <div className="relative">
                    <Calendar
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      type="date"
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      required
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#F8B018] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {/* Coach Selection */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                    Coach Type
                  </label>
                  <div className="relative">
                    <Bus
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <select
                      value={selectedCoach}
                      onChange={(e) => setSelectedCoach(e.target.value)}
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#F8B018] focus:bg-white transition-colors"
                    >
                      {COACH_OPTIONS.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Passenger Count */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                    Expected Passengers
                  </label>
                  <div className="relative">
                    <Users
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={passengerCount}
                      onChange={(e) => setPassengerCount(e.target.value)}
                      placeholder="e.g. 44"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#F8B018] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {/* Contact Phone */}
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
                    Your Contact Number
                  </label>
                  <div className="relative">
                    <PhoneCall
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400"
                    />
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="e.g. 98220 12345"
                      className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-semibold text-stone-900 focus:outline-none focus:border-[#F8B018] focus:bg-white transition-colors"
                    />
                  </div>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-98 text-[#0B0F19] font-black text-xs sm:text-sm shadow-md transition-all cursor-pointer"
                >
                  <MessageCircle size={16} strokeWidth={2.5} />
                  <span>Get Instant Quote on WhatsApp</span>
                </button>
              </div>

              {inquirySubmitted && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  <span>
                    WhatsApp inquiry launched. Our fleet operations desk will reply shortly!
                  </span>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  )
}
