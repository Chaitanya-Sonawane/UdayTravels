'use client'

import React from 'react'
import Link from 'next/link'
import { ArrowRight, Sparkles, Bus, ShieldCheck, HeartHandshake } from 'lucide-react'

interface FeatureCardItem {
  id: string
  badge: string
  title: string
  description: string
  image: string
  link: string
  buttonText: string
  icon: React.ElementType
}

const FEATURE_CARDS: FeatureCardItem[] = [
  {
    id: 'fleet',
    badge: 'Our Fleet',
    title: 'Premium Buses & Luxury Coaches',
    description:
      'Travel in style with our state-of-the-art Uday Travels premium fleet, offering top-tier comfort, safety, and reliability for every journey.',
    image: '/images/features/our-fleet.png',
    link: '/availability',
    buttonText: 'Read More',
    icon: Bus,
  },
  {
    id: 'companion',
    badge: 'Travel Companion',
    title: 'Seamless Booking & Journey',
    description:
      'Planning your next getaway is easier than ever. Book your tickets on the go and embark on hassle-free trips with loved ones.',
    image: '/images/features/travel-companion.png',
    link: '/availability',
    buttonText: 'Read More',
    icon: HeartHandshake,
  },
  {
    id: 'comfort',
    badge: 'In-Bus Comfort',
    title: 'Unmatched Comfort on Board',
    description:
      'Relax and enjoy scenic views while snacking and listening to your favorite tunes in our spacious, modern, and air-conditioned interiors.',
    image: '/images/features/in-bus-comfort.png',
    link: '/availability',
    buttonText: 'Read More',
    icon: ShieldCheck,
  },
]

export default function PremiumTravelExperienceSection() {
  return (
    <section
      id="premium-experience"
      className="w-full bg-[#FAF9F6] text-stone-900 py-16 sm:py-20 md:py-24 relative border-t border-stone-200/80 overflow-hidden font-sans"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 relative z-10">
        {/* SECTION HEADER */}
        <div className="text-center max-w-3xl mx-auto mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 border border-amber-200/80 text-[#B45309] text-xs font-black tracking-widest uppercase mb-3.5 shadow-2xs">
            <Sparkles size={13} className="text-[#F8B018] stroke-[2.5]" />
            <span>Pune ⇄ Ahilyanagar Highway Express</span>
          </div>

          <h2
            className="font-chakra font-black uppercase text-2xl sm:text-3xl md:text-4xl lg:text-5xl leading-[1.1] tracking-[-0.03em] text-stone-950"
            style={{ fontFamily: "'Chakra Petch', sans-serif" }}
          >
            EXPERIENCE PREMIUM TRAVEL{' '}
            <span className="text-[#D97706] sm:text-[#F8B018] drop-shadow-xs">WITH UDAY TRAVELS</span>
          </h2>

          <p className="mt-3.5 sm:mt-4 text-stone-600 text-sm sm:text-base md:text-lg font-medium leading-relaxed">
            Your ultimate journey starts here with comfort, convenience, and luxury.
          </p>
        </div>

        {/* 3 CARDS RESPONSIVE GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7 lg:gap-8 items-stretch">
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon

            return (
              <div
                key={card.id}
                className="group bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-stone-200/90 shadow-[0_10px_30px_-15px_rgba(0,0,0,0.07)] hover:shadow-[0_24px_50px_-12px_rgba(248,176,24,0.22)] hover:border-[#F8B018] hover:-translate-y-2 transition-all duration-500 ease-out flex flex-col justify-between"
              >
                {/* TOP IMAGE WITH FLOATING BRAND BADGE */}
                <div>
                  <div className="relative rounded-xl sm:rounded-2xl overflow-hidden aspect-[4/3] bg-stone-100 shadow-xs mb-4 sm:mb-5">
                    <img
                      src={card.image}
                      alt={card.title}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 select-none"
                      loading="lazy"
                    />

                    {/* BRAND GOLD BADGE OVERLAY */}
                    <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black text-xs tracking-tight shadow-md flex items-center gap-1.5 border border-amber-300/60 backdrop-blur-xs">
                      <Icon size={13} className="text-[#0B0F19] stroke-[2.5]" />
                      <span>{card.badge}</span>
                    </div>
                  </div>

                  {/* CARD TITLE & DESCRIPTION */}
                  <h3
                    className="font-chakra font-black uppercase text-lg sm:text-xl md:text-[22px] text-stone-900 group-hover:text-amber-800 transition-colors tracking-tight leading-snug"
                    style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                  >
                    {card.title}
                  </h3>

                  <p className="mt-2.5 text-stone-600 text-xs sm:text-sm leading-relaxed font-normal">
                    {card.description}
                  </p>
                </div>

                {/* BOTTOM READ MORE BUTTON */}
                <div className="pt-5 sm:pt-6 mt-auto">
                  <Link
                    href={card.link}
                    className="inline-flex items-center gap-2 px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-95 text-[#0B0F19] font-black text-xs sm:text-sm shadow-xs hover:shadow-md transition-all duration-300 cursor-pointer group/btn"
                  >
                    <span>{card.buttonText}</span>
                    <ArrowRight
                      size={15}
                      strokeWidth={2.8}
                      className="transition-transform group-hover/btn:translate-x-1"
                    />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
