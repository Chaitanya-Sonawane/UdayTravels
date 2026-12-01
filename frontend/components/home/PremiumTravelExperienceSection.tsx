'use client'

import React, { useRef, useState } from 'react'
import { Bus, ShieldCheck, HeartHandshake, Navigation, UserCheck } from 'lucide-react'

interface FeatureCardItem {
  id: string
  badge: string
  title: string
  description: string
  image: string
  link: string
  icon: React.ElementType
}

const FEATURE_CARDS: FeatureCardItem[] = [
  {
    id: 'bus-hire',
    badge: 'Bus Hire',
    title: 'Bus Hire Option',
    description:
      'Book our dedicated luxury buses for family vacations, wedding events, corporate retreats, and group pilgrimages. Clean coaches with professional drivers and customized travel routes.',
    image: '/images/features/fleet-bus.jpg',
    link: '/availability',
    icon: Bus,
  },
  {
    id: 'companion',
    badge: 'Travel Companion',
    title: 'Seamless Booking & Journey',
    description:
      'Planning your next getaway is easier than ever. Book your tickets on the go and embark on hassle-free trips with loved ones.',
    image: '/images/features/travel-companion.jpg',
    link: '/availability',
    icon: HeartHandshake,
  },
  {
    id: 'comfort',
    badge: 'In-Bus Comfort',
    title: 'Unmatched Comfort on Board',
    description:
      'Relax and enjoy scenic views while snacking and listening to your favorite tunes in our spacious, modern, and air-conditioned interiors.',
    image: '/images/features/in-bus-comfort.jpg',
    link: '/availability',
    icon: ShieldCheck,
  },
  {
    id: 'gps-tracking',
    badge: 'Live GPS Tracking',
    title: 'Real-Time Journey Tracking',
    description:
      'Stay updated on every kilometer along the NH60 corridor. Track your live coach location, upcoming pickup stops, and accurate arrival ETAs right from your phone.',
    image: '/images/features/gps-tracking.jpg',
    link: '/track',
    icon: Navigation,
  },
  {
    id: 'women-safe',
    badge: 'Safe Seating',
    title: 'Women-Safe & Family Seating',
    description:
      'Travel with complete peace of mind. Our smart reservation engine protects adjacent seats for solo women passengers and ensures families sit comfortably together.',
    image: '/images/features/women-safe-seating.jpg',
    link: '/availability',
    icon: UserCheck,
  },
]

export default function PremiumTravelExperienceSection() {
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [activeMobileIndex, setActiveMobileIndex] = useState(0)

  const handleScroll = () => {
    if (!scrollContainerRef.current) return
    const container = scrollContainerRef.current
    const scrollLeft = container.scrollLeft
    const cardWidth = container.clientWidth * 0.82
    if (cardWidth <= 0) return
    const newIndex = Math.round(scrollLeft / cardWidth)
    setActiveMobileIndex(Math.min(Math.max(newIndex, 0), FEATURE_CARDS.length - 1))
  }

  const scrollToCard = (index: number) => {
    if (!scrollContainerRef.current) return
    const container = scrollContainerRef.current
    const cardElements = container.querySelectorAll<HTMLElement>('[data-card-item]')
    if (cardElements[index]) {
      cardElements[index].scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      })
      setActiveMobileIndex(index)
    }
  }

  return (
    <section
      id="premium-experience"
      className="w-full bg-white text-stone-900 py-16 sm:py-20 md:py-24 relative border-t border-stone-200/90 overflow-hidden font-sans"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 relative z-10">
        {/* SECTION HEADER MATCHING "MAKE THE ROAD YOURS" FONT & DESIGN COLOR SCHEME (ADAPTED FOR WHITE BACKDROP) */}
        <div className="text-left max-w-4xl mb-10 sm:mb-14 md:mb-16">
          <h2
            className="font-chakra font-black uppercase text-3xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-[4.75rem] leading-[0.88] tracking-[-0.03em] drop-shadow-xs"
            style={{ fontFamily: "'Chakra Petch', sans-serif" }}
          >
            <span className="text-[#0B0F19] block">
              EXPERIENCE PREMIUM<br />
              <span className="text-[#F8B018] drop-shadow-[0_2px_12px_rgba(248,176,24,0.35)]">
                TRAVEL WITH UDAY TRAVELS.
              </span>
            </span>
          </h2>
        </div>

        {/* 5 CARDS IN BALANCED PATTERN (SWIPEABLE HORIZONTAL ROW ON MOBILE, CENTERED 3+2 FLOW ON DESKTOP) */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex md:flex-wrap md:justify-center gap-5 sm:gap-6 lg:gap-8 overflow-x-auto md:overflow-visible pb-4 md:pb-0 snap-x snap-mandatory scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {FEATURE_CARDS.map((card) => {
            const Icon = card.icon

            return (
              <div
                key={card.id}
                data-card-item
                className="w-[84vw] max-w-[340px] flex-shrink-0 snap-center md:w-[calc((100%-3.1rem)/3)] lg:w-[calc((100%-4.1rem)/3)] md:max-w-none md:flex-shrink-0 group bg-white rounded-2xl sm:rounded-3xl p-4 sm:p-5 border border-stone-200/90 shadow-[0_6px_24px_-6px_rgba(0,0,0,0.07)] hover:shadow-[0_20px_40px_-12px_rgba(248,176,24,0.25)] hover:border-[#F8B018] hover:-translate-y-1.5 transition-all duration-300 ease-out flex flex-col justify-start"
              >
                {/* TOP 16:9 HORIZONTAL PHOTO WITH BRAND GOLD BADGE */}
                <div className="relative rounded-xl sm:rounded-2xl overflow-hidden aspect-[16/10] sm:aspect-[16/9] bg-stone-100 shadow-xs mb-4 sm:mb-5">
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

                {/* CARD TITLE */}
                <h3
                  className="font-chakra font-black uppercase text-lg sm:text-xl md:text-[22px] text-stone-900 group-hover:text-amber-700 transition-colors tracking-tight leading-snug"
                  style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                >
                  {card.title}
                </h3>

                {/* CARD DESCRIPTION */}
                <p className="mt-2.5 text-stone-600 text-xs sm:text-sm leading-relaxed font-normal">
                  {card.description}
                </p>
              </div>
            )
          })}
        </div>

        {/* MOBILE HORIZONTAL SCROLL PAGINATION PILLS (VISIBLE ONLY ON MOBILE) */}
        <div className="flex md:hidden items-center justify-center gap-2 mt-4 pt-1">
          {FEATURE_CARDS.map((card, idx) => (
            <button
              key={card.id}
              onClick={() => scrollToCard(idx)}
              aria-label={`Go to slide ${idx + 1}`}
              className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                activeMobileIndex === idx
                  ? 'w-7 bg-[#F8B018]'
                  : 'w-2 bg-stone-300 hover:bg-stone-400'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
