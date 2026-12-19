'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgePercent, BusFront, ChevronDown, CircleHelp, CreditCard, Headset, MapPinned, MessageCircle, Phone, Search, Ticket, UserRound, WalletCards, type LucideIcon } from 'lucide-react'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { useUserLanguage } from '@/lib/i18n/user-language'
import { NativeAppHeader, useNativeCustomerAppMode } from '@/components/native/NativeAppHeader'

type HelpCategory = 'booking' | 'changes' | 'travel' | 'payments' | 'offers' | 'account' | 'other'
type HelpItem = { question: string; questionMr: string; answer: string; answerMr: string; category: HelpCategory }

const categories: { id: 'all' | HelpCategory; label: string; labelMr: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'All questions', labelMr: 'सर्व प्रश्न', icon: CircleHelp },
  { id: 'booking', label: 'Ticket booking', labelMr: 'तिकीट बुकिंग', icon: Ticket },
  { id: 'changes', label: 'Cancellation & refunds', labelMr: 'रद्द आणि परतावा', icon: WalletCards },
  { id: 'travel', label: 'Travel & bus issues', labelMr: 'प्रवास व बस माहिती', icon: BusFront },
  { id: 'payments', label: 'Payments', labelMr: 'पेमेंट आणि पैसे', icon: CreditCard },
  { id: 'offers', label: 'Offers', labelMr: 'ऑफर्स आणि सूट', icon: BadgePercent },
  { id: 'account', label: 'Account', labelMr: 'माझे खाते', icon: UserRound },
  { id: 'other', label: 'Other questions', labelMr: 'इतर मदत', icon: Headset },
]

const questions: HelpItem[] = [
  {
    category: 'booking',
    question: 'How much is a ticket between Ahilyanagar and Pune?',
    questionMr: 'अहिल्यानगर ते पुणे बसचे तिकीट किती आहे?',
    answer: 'The fare is a flat ₹200 per seat on our 3+2 air-cushioned coaches. You’ll see the total before you pay, with no hidden surcharges.',
    answerMr: 'तिकीट दर प्रति सीट फक्त ₹२०० आहे. पैसे भरण्यापूर्वी तुम्हाला एकूण रक्कम दिसेल — कोणतेही जास्तीचे शुल्क नाही.',
  },
  {
    category: 'booking',
    question: 'Can I choose seats next to my family?',
    questionMr: 'मी माझ्या कुटुंबासोबत बाजूबाजूच्या सीट घेऊ शकतो का?',
    answer: 'Yes. Add all travellers to the same booking and choose their seats together. Family bookings can sit together.',
    answerMr: 'होय, नक्कीच! एकाच बुकिंगमध्ये सर्व प्रवाशांची नावे टाका आणि एकत्र बसण्यासाठी बाजूबाजूच्या सीट निवडा.',
  },
  {
    category: 'booking',
    question: 'How long are selected seats held?',
    questionMr: 'निवडलेल्या सीट किती वेळ राखून ठेवल्या जातात?',
    answer: 'Seats are held temporarily while you complete checkout. If the hold expires before payment, return to the seat map and choose available seats again.',
    answerMr: 'पेमेंट पूर्ण करेपर्यंत सुमारे ५ मिनिटे तुमच्या सीट राखून ठेवल्या जातात. वेळ संपल्यास कृपया पुन्हा सीट निवडा.',
  },
  {
    category: 'changes',
    question: 'Can I cancel my ticket?',
    questionMr: 'बुक केलेले तिकीट रद्द करता येते का?',
    answer: 'You can request a cancellation from your digital ticket when the route rules allow it. Check the cancellation terms shown with your booking before confirming.',
    answerMr: 'होय. बस सुटण्यापूर्वी किमान ४ तास आधी तुम्ही "माझी तिकिटे" मधून तिकीट रद्द करू शकता.',
  },
  {
    category: 'changes',
    question: 'How are eligible cancellations refunded?',
    questionMr: 'तिकीट रद्द केल्यावर पैसे कसे परत मिळतात?',
    answer: 'The value of a cancelled ticket is retained as Uday Travels credit for a future journey, according to the cancellation policy.',
    answerMr: '४ तास आधी तिकीट रद्द केल्यास ७५% रक्कम लगेच तुमच्या उदय वॉलेटमध्ये जमा होते (२५% रद्द शुल्क कापले जाते). हे पैसे पुढच्या प्रवासात वापरता येतात.',
  },
  {
    category: 'travel',
    question: 'Where can I find my pickup and drop-off points?',
    questionMr: 'बसमध्ये चढण्याचा आणि उतरण्याचा स्टॉप कुठे दिसेल?',
    answer: 'Your e-ticket shows your selected pickup and drop-off locations, timings, and Google Maps pin links. Ahilyanagar pickup hubs include Office, Ekveera Chowk, Delhi Gate, Nepti Naka Chowk, and Ambika Nagar Stop; Pune drop-offs include Wakadewadi, Sangamwadi, Yerwada, Four Points, Kharadi Byepass, and Wagholi.',
    answerMr: 'तुमच्या डिजिटल तिकिटावर चढण्याचा व उतरण्याचा स्टॉप, वेळ आणि गुगल मॅपची लिंक दिलेली असते.',
  },
  {
    category: 'travel',
    question: 'When can I track my bus?',
    questionMr: 'बस सध्या कुठे आहे हे केव्हा पाहता येते?',
    answer: 'Live GPS tracking is available for eligible services from 60 minutes before departure. Open the tracking link on your ticket or use the Track page with your ticket details.',
    answerMr: 'बस सुटण्यापूर्वी ६० मिनिटे आधी लाईव्ह GPS ट्रॅकिंग सुरू होते. तिकिटावरील किंवा मुख्य मेन्यूतील "बस कुठे आहे पहा" लिंक उघडा.',
  },
  {
    category: 'travel',
    question: 'What should I bring for boarding?',
    questionMr: 'प्रवासासाठी सोबत काय आणायचे असते?',
    answer: 'Arrive at your pickup point at least 15 minutes before departure. Keep your digital ticket and a matching government photo ID ready. Up to 15 kg of personal luggage is permitted per traveller; hazardous materials are not allowed.',
    answerMr: 'बसच्या वेळेपूर्वी १५ मिनिटे आधी स्टॉपवर या. मोबाईलवरील QR तिकीट आणि सरकारी ओळखपत्र (आधार/पॅन) सोबत ठेवा. १५ किलोपर्यंत सामान मोफत नेता येते.',
  },
  {
    category: 'payments',
    question: 'What should I do if payment is pending?',
    questionMr: 'ऑनलाईन पेमेंट अडकले किंवा पैसे कापले गेले तर काय करावे?',
    answer: 'Please wait for the payment status to update before trying again. If money was debited but your booking is not confirmed, contact our support team with your payment reference so we can check it.',
    answerMr: 'कृपया थोडा वेळ थांबा. जर पैसे कापले गेले असतील आणि तिकीट दिसत नसेल, तर पेमेंट नंबरसह आमच्या हेल्पलाईनवर संपर्क साधा.',
  },
  {
    category: 'offers',
    question: 'Where can I find current offers?',
    questionMr: 'सध्याच्या ऑफर्स आणि सूट कुठे पाहता येतील?',
    answer: 'Any eligible offer will be shown during booking or checkout. Check the final fare before you pay to see whether a discount has been applied.',
    answerMr: 'कोणतीही ऑफर सुरू असल्यास ती तिकीट बुक करताना आणि मेन्यूतील "सूट आणि ऑफर्स" पानावर दिसते.',
  },
  {
    category: 'account',
    question: 'How do I find my ticket again?',
    questionMr: 'माझे बुक केलेले तिकीट पुन्हा कसे पाहू?',
    answer: 'Open Bookings from the main menu and look up your trip using the booking details supplied when you booked.',
    answerMr: 'वरच्या मेन्यूमधून "माझी तिकिटे" उघडा, तिथे तुमची सर्व नवीन आणि जुनी तिकिटे दिसतील.',
  },
  {
    category: 'other',
    question: 'How can I contact Uday Travels?',
    questionMr: 'उदय ट्रॅव्हल्सशी संपर्क कसा साधावा?',
    answer: 'Call or WhatsApp our support team at +91 94036 97061, or email udaytravels6787@gmail.com. We’re here to help with booking questions and journey updates.',
    answerMr: 'तुम्ही +91 94036 97061 वर फोन किंवा व्हॉट्सअ‍ॅप करू शकता, किंवा udaytravels6787@gmail.com वर ईमेल पाठवू शकता.',
  },
]

export default function HelpCenter() {
  const { isMr } = useUserLanguage()
  const nativeAppMode = useNativeCustomerAppMode()
  const [category, setCategory] = useState<'all' | HelpCategory>('all')
  const [query, setQuery] = useState('')
  const [openQuestion, setOpenQuestion] = useState(questions[0]?.question ?? '')

  const filteredQuestions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return questions.filter((item) => {
      const matchesCategory = normalizedQuery.length > 0 || category === 'all' || item.category === category
      const matchesQuery =
        !normalizedQuery ||
        `${item.question} ${item.answer} ${item.questionMr} ${item.answerMr}`.toLowerCase().includes(normalizedQuery)
      return matchesCategory && matchesQuery
    })
  }, [category, query])
  const activeCatObj = categories.find((item) => item.id === category)
  const activeCategory = isMr ? (activeCatObj?.labelMr ?? 'सर्व प्रश्न') : (activeCatObj?.label ?? 'All questions')

  const handleCategorySelect = (id: 'all' | HelpCategory) => {
    setCategory(id)
    setQuery('')
    setOpenQuestion(questions.find((item) => id === 'all' || item.category === id)?.question ?? '')
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      document.getElementById('faq-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <main className="help-page font-jakarta">
      {nativeAppMode ? (
        <NativeAppHeader backHref="/" title={isMr ? 'मदत केंद्र' : 'Help Centre'} />
      ) : (
        <div className="w-full bg-white border-b border-gray-200/90 shadow-2xs">
          <header className="help-header !border-b-0 bg-white">
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 group no-underline shrink-0" aria-label={isMr ? 'उदय ट्रॅव्हल्स मुख्य पान' : 'Uday Travels home'}>
              <span
                className="brand-logo-mark w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-[#F8B018] text-[#0B0F19] font-black flex items-center justify-center font-sans tracking-tight text-[11px] sm:text-sm shadow-md transition-transform group-hover:scale-105 shrink-0"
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
                {isMr ? 'तिकीट बुक करा' : 'Plan a trip'} <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </header>
        </div>
      )}

      <section className="help-hero-band">
        <div className="help-hero-copy">
          <p className="help-kicker"><span /> {isMr ? 'उदय ट्रॅव्हल्स • प्रवासी मदत केंद्र' : 'UDAY TRAVELS · TRAVELLER SUPPORT'}</p>
          {isMr ? (
            <h1>सोपा प्रवास,<br />सगळ्या प्रश्नांची <em>झटपट उत्तरे.</em></h1>
          ) : (
            <h1>Good journeys<br />start with <em>good answers.</em></h1>
          )}
          <p>
            {isMr
              ? 'सीट निवडण्यापासून बस ट्रॅकिंग आणि तिकीट रद्द करण्यापर्यंत सर्व प्रश्नांची सोपी माहिती.'
              : 'Quick help for every part of your trip, from picking a seat to reaching your destination.'}
          </p>
          <a href="tel:+919403697061" className="help-hero-phone"><Phone size={16} aria-hidden="true" /><span><small>{isMr ? 'थेट बोलण्यासाठी' : 'NEED A PERSON?'}</small><strong>{isMr ? 'कॉल करा +91 94036 97061' : 'Call +91 94036 97061'}</strong></span><ArrowRight size={17} aria-hidden="true" /></a>
        </div>
        <div className="help-hero-art" aria-hidden="true"><span className="help-sun" /><span className="help-orbit help-orbit-one" /><span className="help-orbit help-orbit-two" /><span className="help-art-label">{isMr ? <>प्रवासात<br />तुमच्या सोबत</> : <>ON THE<br />ROAD, WITH YOU</>}</span><BusFront className="help-art-bus" strokeWidth={1.2} /><span className="help-art-route"><i /> {isMr ? 'अहिल्यानगर → पुणे' : 'AHILYANAGAR → PUNE'} <i /></span></div>
      </section>

      <section className="help-workspace" aria-labelledby="faq-title">
        <aside className="help-sidebar">
          <div className="help-sidebar-heading"><span>{isMr ? 'मदत विभाग' : 'SUPPORT MENU'}</span><strong>{isMr ? 'कशाबद्दल मदत हवी आहे?' : 'What can we help with?'}</strong></div>
          <nav aria-label={isMr ? 'मदतीचे विषय' : 'Help topics'} className="help-category-list">
            {categories.map(({ id, label, labelMr, icon: Icon }) => (
              <button key={id} type="button" className={`help-category ${category === id && !query ? 'active' : ''}`} onClick={() => handleCategorySelect(id)} aria-pressed={category === id && !query}>
                <Icon size={18} aria-hidden="true" /><span>{isMr ? labelMr : label}</span><ArrowRight className="help-category-arrow" size={16} aria-hidden="true" />
              </button>
            ))}
          </nav>
          <div className="help-sidebar-note"><span className="help-online-dot" /><span><strong>{isMr ? 'त्वरित मदत उपलब्ध' : 'Real people, ready to help'}</strong><small>{isMr ? 'कधीही कॉल किंवा मेसेज करा' : 'Call or message us any time'}</small><a href="https://wa.me/919403697061" target="_blank" rel="noreferrer"><MessageCircle size={14} aria-hidden="true" /> {isMr ? 'व्हॉट्सअ‍ॅपवर विचारा' : 'Chat on WhatsApp'}</a></span></div>
        </aside>

        <div className="help-faq-panel">
          <div className="help-faq-heading">
            <div><p className="help-kicker">{isMr ? 'प्रवाशांचे प्रश्न' : 'ANSWERS FOR THE ROAD AHEAD'}</p><h2 id="faq-title">{isMr ? <>नेहमी विचारले<br className="help-title-break" /> जाणारे प्रश्न<span>.</span></> : <>Frequently asked<br className="help-title-break" /> questions<span>.</span></>}</h2></div>
            <div className="help-support-stamp"><Headset size={21} aria-hidden="true" /><span>{isMr ? 'उदय मदत केंद्र' : 'Uday support'}<small>{isMr ? 'नेहमी तुमच्या सेवेत' : 'Always in your corner'}</small></span></div>
          </div>

          <label className="help-search"><Search size={18} aria-hidden="true" /><span className="sr-only">{isMr ? 'प्रश्न शोधा' : 'Search help questions'}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isMr ? 'तुमचा प्रश्न येथे शोधा...' : 'Search for an answer...'} /></label>
          <div className="help-list-heading"><span>{query ? (isMr ? 'शोधलेले प्रश्न' : 'SEARCH RESULTS') : activeCategory.toUpperCase()}</span><span>{String(filteredQuestions.length).padStart(2, '0')} {isMr ? 'उत्तरे' : 'ANSWERS'}</span></div>
          <div className="help-faq-list">
            {filteredQuestions.length ? filteredQuestions.map((item) => {
              const isOpen = openQuestion === item.question
              const number = String(questions.indexOf(item) + 1).padStart(2, '0')
              const answerId = `help-answer-${number}`
              return <article className={`help-faq-row ${isOpen ? 'open' : ''}`} key={item.question}>
                <span className="help-faq-number">{number}</span>
                <div className="help-faq-body">
                  <button type="button" className="help-faq-question" aria-expanded={isOpen} aria-controls={answerId} onClick={() => setOpenQuestion(isOpen ? '' : item.question)}><span>{isMr ? item.questionMr : item.question}</span><i aria-hidden="true" /></button>
                  <div className="help-faq-answer" id={answerId} hidden={!isOpen}><p>{isMr ? item.answerMr : item.answer}</p></div>
                </div>
              </article>
            }) : <div className="help-empty"><CircleHelp size={24} aria-hidden="true" /><strong>{isMr ? 'या विषयावर उत्तर सापडले नाही' : 'No matching answers yet'}</strong><p>{isMr ? 'दुसरा शब्द शोधून पहा किंवा थेट आम्हाला फोन करा.' : 'Try another search or reach our support team directly.'}</p><a href="tel:+919403697061">{isMr ? 'कॉल करा' : 'Call support'}</a></div>}
          </div>
          <div className="help-bottom-note">
            <span>{isMr ? 'अजून मदत हवी आहे का?' : 'Still need a hand?'}</span>
            <div className="help-bottom-links">
              <a href="https://wa.me/919403697061" target="_blank" rel="noreferrer" className="help-bottom-wa">
                <MessageCircle size={14} aria-hidden="true" /> {isMr ? 'व्हॉट्सअ‍ॅप मेसेज' : 'Chat on WhatsApp'}
              </a>
              <a href="tel:+919403697061" className="help-bottom-phone">
                <Phone size={14} aria-hidden="true" /> {isMr ? 'फोन करा' : 'Call support'}
              </a>
              <a href="mailto:udaytravels6787@gmail.com" className="help-bottom-mail">
                {isMr ? 'ईमेल पाठवा' : 'Email team'} <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      <footer className="help-footer"><span>{isMr ? '© २०२६ उदय ट्रॅव्हल्स' : '© 2026 Uday Travels'}</span><span>{isMr ? 'सुरक्षित आणि सुखद प्रवासासाठी' : 'MADE FOR THE ROAD AHEAD'}</span><Link href="/">{isMr ? 'मुख्य पानावर जा' : 'Back home'} <ArrowLeft size={14} aria-hidden="true" /></Link></footer>
    </main>
  )
}
