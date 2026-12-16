'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Phone, Mail, MessageCircle, MapPin, Clock, ArrowUpRight } from 'lucide-react'
import {
  normalizeTelHref,
  normalizeWhatsAppHref,
  useSiteSettings,
} from '@/lib/client/site-settings'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

export default function ContactPage() {
  const s = useSiteSettings()
  const { isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
  const [openContact, setOpenContact] = useState<string | null>('01')

  const toggleContact = (id: string) => {
    setOpenContact((prev) => (prev === id ? null : id))
  }

  const contacts = [
    {
      id: '01',
      title: isMr ? 'फोन मदत केंद्र आणि बुकिंग संपर्क' : 'Telephone Helpline & Dispatch Desk',
      content: (
        <div className="space-y-4 text-neutral-300 text-sm md:text-base leading-relaxed">
          <p>
            {isMr
              ? 'बसची वेळ, स्टॉपची माहिती किंवा तिकीट बुकिंगमधील कोणत्याही मदतीसाठी २४ तास थेट फोन करा.'
              : 'Direct 24/7 telephonic booking queries, departure times, pickup coordination, and route assistance.'}
          </p>
          <div className="pt-1 flex flex-wrap gap-4 font-mono text-sm">
            <a
              href={normalizeTelHref(s.contactPhone)}
              className="px-5 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-white font-bold inline-flex items-center gap-2 hover:bg-[#F8B018] hover:text-[#0B0F19] hover:border-transparent transition-colors"
            >
              <Phone size={15} className="text-[#F8B018] group-hover:text-inherit" /> {s.contactPhone}
            </a>
            {s.secondaryPhone && (
              <a
                href={normalizeTelHref(s.secondaryPhone)}
                className="px-5 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-white font-bold inline-flex items-center gap-2 hover:bg-[#F8B018] hover:text-[#0B0F19] hover:border-transparent transition-colors"
              >
                <Phone size={15} className="text-[#F8B018] group-hover:text-inherit" /> {s.secondaryPhone}
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      id: '02',
      title: isMr ? 'व्हॉट्सअ‍ॅप त्वरित मदत व QR तिकीट सेवा' : 'WhatsApp Instant Support & QR E-Ticket Delivery',
      content: (
        <div className="space-y-4 text-neutral-300 text-sm md:text-base leading-relaxed">
          <p>
            {isMr
              ? 'बसचे लाईव्ह लोकेशन, तिकीट माहिती किंवा कोणत्याही मदतीसाठी व्हॉट्सअ‍ॅपवर थेट मेसेज करा.'
              : 'Connect directly with our customer desk on WhatsApp for live location sharing, seat re-issues, and rapid replies.'}
          </p>
          <div className="pt-1">
            <a
              href={normalizeWhatsAppHref(s.whatsappNumber)}
              target="_blank"
              rel="noreferrer"
              className="px-5 py-3 rounded-xl bg-[#25D366] text-white font-bold inline-flex items-center gap-2 hover:bg-[#20ba5a] transition-colors"
            >
              <MessageCircle size={16} /> {isMr ? `व्हॉट्सअ‍ॅपवर मेसेज करा (${s.whatsappNumber})` : `Chat on WhatsApp (${s.whatsappNumber})`}
            </a>
          </div>
        </div>
      ),
    },
    {
      id: '03',
      title: isMr ? 'ईमेल आणि ग्रुप बस बुकिंग संपर्क' : 'Official Email & Corporate Booking Requests',
      content: (
        <div className="space-y-4 text-neutral-300 text-sm md:text-base leading-relaxed">
          <p>
            {isMr
              ? 'पावती, ग्रुप बस बुकिंग किंवा तक्रारींसाठी आमच्या अधिकृत ईमेलवर संपर्क साधा.'
              : 'Send corporate bus charter requests, invoice inquiries, or formal feedback to our central office desk.'}
          </p>
          <div className="pt-1">
            <a
              href={`mailto:${s.supportEmail}`}
              className="px-5 py-3 rounded-xl border border-white/15 bg-white/[0.04] text-white font-bold inline-flex items-center gap-2 hover:bg-white/[0.08] transition-colors"
            >
              <Mail size={15} className="text-[#F8B018]" /> {s.supportEmail}
            </a>
          </div>
        </div>
      ),
    },
    {
      id: '04',
      title: isMr ? 'मुख्य ऑफिस आणि तिकीट काउंटर (अहिल्यानगर)' : 'Head Office & Operating Counter (Ahilyanagar)',
      content: (
        <div className="space-y-4 text-neutral-300 text-sm md:text-base leading-relaxed">
          <p className="font-medium text-white">
            {s.address}
          </p>
          <div className="flex items-center gap-2 text-xs text-neutral-400 pt-1">
            <Clock size={14} className="text-[#F8B018]" /> {isMr ? `ऑफिस वेळ: ${s.workingHours}` : `Counter operating hours: ${s.workingHours}`}
          </div>
          <div className="pt-2">
            <a
              href="https://www.google.com/maps/search/?api=1&query=Shop+no.+13%2C+Santachaya+Apartment%2C+Gulmohar+Road%2C+Savedi%2C+Ahilyanagar%2C+Maharashtra+414003"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-bold text-[#F8B018] hover:text-[#ffb020] underline inline-flex items-center gap-1 transition-colors"
            >
              Open office location in Google Maps <ArrowUpRight size={13} />
            </a>
          </div>
        </div>
      ),
    },
  ]

  return (
    <main className={nativeAppMode ? 'native-light-surface min-h-screen bg-[#F7F7F5] text-gray-950 font-sans' : 'min-h-screen bg-[#0B0F19] text-white font-jakarta'}>
      {nativeAppMode ? (
        <NativeAppHeader backHref="/" title={isMr ? 'संपर्क साधा' : 'Contact Us'} />
      ) : (
        <header className="border-b border-white/10 bg-[#0B0F19]/90 px-5 py-5 md:px-10 flex items-center justify-between sticky top-0 z-30 backdrop-blur-md">
          <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-400 hover:text-white transition-colors">
            <ArrowLeft size={16} /> Back to home
          </Link>
          <div className="flex items-center gap-3">
            <LanguageToggle variant="dark" compact />
            <Link href="/" className="inline-flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0" title="Uday Travels Home">
              <span className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans text-[11px] sm:text-sm tracking-tight shadow-md transition-transform group-hover:scale-105 shrink-0" style={{ backgroundColor: '#F8B018', color: '#0B0F19', fontWeight: 900 }}>
                UT
              </span>
              <span className="font-chakra text-sm sm:text-xl font-black uppercase tracking-tight text-white leading-none whitespace-nowrap hidden sm:inline">
                UDAY <span className="text-[#F8B018]">TRAVELS</span>
              </span>
            </Link>
          </div>
        </header>
      )}

      <section className={nativeAppMode ? 'max-w-lg w-full mx-auto px-4 py-4 space-y-4' : 'max-w-[1440px] w-full mx-auto px-5 py-12 md:py-20 md:px-10 xl:px-16 space-y-12'}>
        <div className="border-b border-white/10 pb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#F8B018] font-mono font-bold block mb-2">
              {isMr ? '२४ तास प्रवासी मदत केंद्र' : '24/7 Traveller Support'}
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-6xl font-black uppercase text-white font-[family-name:var(--font-archivo)] tracking-tight">
              {isMr ? 'संपर्क साधा' : 'Get in touch'}
            </h1>
            <p className="text-neutral-400 mt-3 text-sm md:text-base max-w-2xl leading-relaxed">
              {isMr
                ? 'बसचे वेळापत्रक, चढण्याचे ठिकाण किंवा तिकीट बुकिंगबद्दल काही प्रश्न असल्यास आमची टीम सदैव मदतीसाठी तयार आहे.'
                : 'Have questions about your bus schedule, pickup point, or booking? Our team is always here to assist you.'}
            </p>
          </div>
          <Link
            href="/availability"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-[#F8B018] text-[#0B0F19] font-bold text-xs hover:bg-[#ffb020] transition-colors shrink-0 shadow-md self-start md:self-auto"
          >
            {isMr ? 'उपलब्ध बसेस पहा' : 'Check Bus Availability'} <ArrowUpRight size={15} />
          </Link>
        </div>

        {/* Minimalist Dark Accordion List */}
        <div className="border-t border-white/10">
          {contacts.map((c) => {
            const isOpen = openContact === c.id
            return (
              <div key={c.id} className="border-b border-white/10 transition-colors">
                <button
                  type="button"
                  onClick={() => toggleContact(c.id)}
                  className="w-full py-5 md:py-6 flex items-center justify-between text-left group cursor-pointer select-none transition-colors"
                  aria-expanded={isOpen}
                >
                  <div className="flex items-center gap-4 sm:gap-6 min-w-0 pr-4">
                    <span className={`font-mono text-xs sm:text-sm font-semibold transition-colors shrink-0 ${
                      isOpen ? 'text-[#F8B018] font-bold' : 'text-white/40 group-hover:text-white/80'
                    }`}>
                      {c.id}
                    </span>
                    <span className={`text-base sm:text-lg md:text-xl font-bold tracking-tight truncate transition-colors ${
                      isOpen ? 'text-white' : 'text-neutral-300 group-hover:text-white'
                    }`}>
                      {c.title}
                    </span>
                  </div>

                  <div
                    className={`w-2.5 h-2.5 rounded-full shrink-0 transition-all duration-300 ${
                      isOpen
                        ? 'bg-[#F8B018] ring-4 ring-[#F8B018]/30 scale-125'
                        : 'bg-white/20 group-hover:bg-white/40'
                    }`}
                  />
                </button>

                <div className={`accordion-content-grid ${isOpen ? 'is-open' : ''}`}>
                  <div className="accordion-content-inner">
                    <div className="pl-8 sm:pl-12 md:pl-14 pr-2 pb-8 pt-2">
                      {c.content}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div>
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#F8B018] block mb-1">
              {isMr ? 'आज प्रवास करायचा आहे का?' : 'Need a ride today?'}
            </span>
            <strong className="text-white text-lg sm:text-xl font-bold block">
              {isMr ? 'अहिल्यानगर ↔ पुणे थेट बस सेवा' : 'Ahilyanagar ↔ Pune Express Coaches'}
            </strong>
            <span className="text-xs text-neutral-400">
              {isMr ? 'सकाळ, दुपार आणि संध्याकाळच्या नियमित वेळापत्रकानुसार बसेस.' : 'Scheduled departures throughout the morning, afternoon, and evening.'}
            </span>
          </div>
          <Link
            href="/availability"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-[#F8B018] text-[#0B0F19] font-bold text-xs hover:bg-[#ffb020] transition-colors shrink-0 shadow-md"
          >
            {isMr ? 'बस उपलब्धता पहा' : 'Check Bus Availability'} <ArrowUpRight size={14} />
          </Link>
        </div>

        <div className="pt-8 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
          <div className="flex items-center gap-2.5">
            <span className="w-5 h-5 bg-[#F8B018] text-[#0B0F19] font-black rounded flex items-center justify-center text-[10px]">UT</span>
            <span>{isMr ? 'उदय ट्रॅव्हल्स © २०२६. सर्व हक्क राखीव.' : 'Uday Travels © 2026. All rights reserved.'}</span>
          </div>
          <Link href="/" className="text-neutral-400 hover:text-white transition-colors">
            {isMr ? 'मुख्य पानावर जा →' : 'Back to home →'}
          </Link>
        </div>
      </section>
    </main>
  )
}
