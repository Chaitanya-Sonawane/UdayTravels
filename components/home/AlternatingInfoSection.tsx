'use client'

import React from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { normalizeTelHref, useSiteSettings } from '@/lib/client/site-settings'
import { useUserLanguage } from '@/lib/i18n/user-language'
import {
  ImageReveal,
  MaskedTextReveal,
  ScrollParallax,
  SectionTransition,
  StaggeredCards,
} from '@/components/animations'

export default function AlternatingInfoSection() {
  const s = useSiteSettings()
  const { isMr } = useUserLanguage()
  return (
    <div
      className="w-full bg-white text-gray-900 selection:bg-[#F8B018] selection:text-black font-jakarta"
      style={{ fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" }}
    >
      <div className="max-w-[1560px] xl:max-w-[1680px] 2xl:max-w-[1800px] mx-auto px-5 sm:px-8 md:px-12 lg:px-16 py-20 sm:py-28 md:py-36 space-y-28 sm:space-y-36 md:space-y-44">

        {/* ======================================================== */}
        {/* ROW 1: ABOUT US (Header Inside Text Col Left, Image Right)*/}
        {/* ======================================================== */}
        <section id="about-us" className="w-full">
          <SectionTransition scrub={0.85} distance={40} scaleFrom={0.99}>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-14 lg:gap-20 items-center">
              {/* Text Left (6 cols on Desktop) */}
              <ScrollParallax layer="text" intensity={0.07} className="md:col-span-6 space-y-6">
                {/* Big Header inside text column */}
                <MaskedTextReveal scrub={0.8} distance={42} start="top 90%" end="top 55%">
                  <h2
                    className="font-chakra font-black uppercase text-3xl sm:text-4xl md:text-5xl lg:text-[52px] xl:text-[58px] leading-[1.08] tracking-[-0.03em] text-left"
                    style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                  >
                    {isMr ? (
                      <>
                        <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">उदय ट्रॅव्हल्स</span>
                        <span className="text-[#0B0F19] inline">बद्दल माहिती</span>
                      </>
                    ) : (
                      <>
                        <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">ABOUT</span>
                        <span className="text-[#0B0F19] inline">UDAY TRAVELS</span>
                      </>
                    )}
                  </h2>
                </MaskedTextReveal>

                <StaggeredCards itemSelector="[data-stagger-item]" stagger={0.09} distance={34} scrub={false} className="space-y-6">
                  <div data-stagger-item className="text-gray-700 text-sm sm:text-base lg:text-[17px] leading-relaxed space-y-4 font-normal">
                {isMr ? (
                  <>
                    <p>
                      उदय ट्रॅव्हल्स ही <strong className="font-bold text-gray-900">अहिल्यानगर आणि पुणे</strong> दरम्यान चालणारी खात्रीशीर आणि वेळेवर पोहोचवणारी बस सेवा आहे. विद्यार्थी, नोकरदार, कुटुंबे आणि रोज प्रवास करणाऱ्यांसाठी आम्ही आरामदायी व सुरक्षित प्रवास देतो.
                    </p>
                    <p>
                      आमचे तिकीट दर अतिशय सोपे आणि पारदर्शक आहेत — प्रति सीट फक्त <strong className="font-bold text-gray-900">₹२०० ठराविक दर</strong>. प्रवास सोपा व्हावा म्हणून आम्ही आधुनिक <strong className="font-bold text-gray-900">ऑनलाईन बुकिंग आणि तिकीट सुविधा</strong> दिली आहे.
                    </p>
                    <p>
                      प्रवासी घरबसल्या सीट निवडून, सुरक्षित ऑनलाईन पेमेंट करू शकतात आणि तिकीट थेट <strong className="font-bold text-gray-900">व्हॉट्सअ‍ॅप व एसएमएसद्वारे QR पास</strong> स्वरूपात मिळवू शकतात. कुटुंब आणि महिलांच्या सुरक्षित आसन व्यवस्थेचीही खास काळजी घेतली जाते.
                    </p>
                    <p>
                      <strong className="font-bold text-gray-900">लाईव्ह GPS बस ट्रॅकिंग</strong> मुळे तुमची बस सध्या कुठे आहे हे मोबाईलवर पाहता येते. सोपा, सुरक्षित आणि वेळेवर प्रवास हीच उदय ट्रॅव्हल्सची ओळख आहे.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Uday Travels is a reliable bus transportation service connecting <strong className="font-bold text-gray-900">Ahilyanagar and Pune</strong>. We provide affordable, punctual, and comfortable travel for students, professionals, families, and daily commuters.
                    </p>
                    <p>
                      Our services operate with a simple and transparent <strong className="font-bold text-gray-900">flat fare of ₹200 per seat</strong>. We use a modern <strong className="font-bold text-gray-900">digital booking and travel management platform</strong> to simplify the entire journey.
                    </p>
                    <p>
                      Passengers can select seats, book tickets, make secure online payments, and receive <strong className="font-bold text-gray-900">QR tickets via WhatsApp and SMS</strong>. Our system also manages family seating and passenger safety preferences during booking.
                    </p>
                    <p>
                      With <strong className="font-bold text-gray-900">real-time GPS bus tracking</strong>, passengers can monitor their bus location and journey progress. By combining reliable transportation with smart digital solutions, Uday Travels delivers a <strong className="font-bold text-gray-900">safer, simpler, and more convenient travel experience</strong>.
                    </p>
                  </>
                )}
              </div>

              <ul data-stagger-item className="list-disc pl-5 space-y-2.5 text-gray-700 text-sm sm:text-[15px] lg:text-base pt-1">
                {isMr ? (
                  <>
                    <li><strong className="font-bold text-gray-900">थेट मार्ग:</strong> अहिल्यानगर आणि पुणे दरम्यान महामार्गाने रोजची थेट बस सेवा.</li>
                    <li><strong className="font-bold text-gray-900">ठराविक तिकीट दर:</strong> प्रति सीट फक्त ₹२००, कोणतेही जास्तीचे किंवा लपवलेले शुल्क नाही.</li>
                    <li><strong className="font-bold text-gray-900">सोयीस्कर थांबे:</strong> अहिल्यानगरमध्ये २० आणि पुण्यात १२ प्रमुख चढण्या-उतरण्याचे थांबे.</li>
                    <li><strong className="font-bold text-gray-900">झटपट QR तिकीट:</strong> कागदाशिवाय डिजिटल तिकीट लगेच मोबाईलवर व PDF स्वरूपात उपलब्ध.</li>
                  </>
                ) : (
                  <>
                    <li><strong className="font-bold text-gray-900">Corridor:</strong> Direct daily highway express connectivity between Ahilyanagar and Pune via NH60.</li>
                    <li><strong className="font-bold text-gray-900">Fixed Fare:</strong> Flat ₹200 per seat with no surge pricing, hidden fees, or festival markups.</li>
                    <li><strong className="font-bold text-gray-900">Boarding &amp; Drops:</strong> 20 convenient pick-up points across Ahilyanagar and 12 drop-off stops across Pune.</li>
                    <li><strong className="font-bold text-gray-900">Instant Ticketing:</strong> Paperless verified QR pass delivered directly to your WhatsApp and SMS.</li>
                  </>
                )}
              </ul>

              {/* Action Yellow Button */}
              <div data-stagger-item className="pt-3">
                <Link
                  href="/availability"
                  className="inline-flex items-center gap-2.5 px-8 py-4 rounded-none bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-black text-sm sm:text-base shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer group"
                >
                  <span>{isMr ? 'बसचे वेळापत्रक आणि रिकाम्या सीट पहा' : 'Check bus availability & schedules'}</span>
                  <ArrowUpRight size={18} className="stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
              </div>
                </StaggeredCards>
            </ScrollParallax>

            {/* Image Right (6 cols on Desktop) - Big in height, width and length */}
            <ScrollParallax layer="image" intensity={0.13} className="md:col-span-6 flex items-center justify-center">
              <ImageReveal
                direction="left"
                scaleFrom={1.08}
                scrub={0.95}
                parallax={false}
                overflowVisible
                className="w-full max-w-[760px] xl:max-w-[840px] flex items-center justify-center p-2 sm:p-4"
              >
                <img
                  src="/images/sections/about-bus-white-theme.png"
                  alt="Uday Travels bus with city skyline"
                  className="w-full h-auto min-h-[340px] sm:min-h-[420px] md:min-h-[480px] lg:min-h-[540px] max-h-[760px] object-contain scale-110 sm:scale-115 md:scale-120 transition-transform duration-500 ease-out hover:scale-125 animate-float-gentle drop-shadow-md"
                />
              </ImageReveal>
            </ScrollParallax>
          </div>
          </SectionTransition>
        </section>

        {/* ======================================================== */}
        {/* ROW 2: DEDICATED TRAVELLER SUPPORT (Image Left, Header Right) */}
        {/* ======================================================== */}
        <section id="support" className="w-full pt-20 sm:pt-28 border-t border-gray-100">
          <SectionTransition scrub={0.85} distance={40} scaleFrom={0.99}>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-14 lg:gap-20 items-center">
            {/* Image Left (6 cols on Desktop) - Big in height, width and length */}
            <ScrollParallax layer="image" intensity={0.13} className="md:col-span-6 order-2 md:order-1 flex items-center justify-center">
              <ImageReveal
                direction="right"
                scaleFrom={1.08}
                scrub={0.95}
                parallax={false}
                overflowVisible
                className="w-full max-w-[760px] xl:max-w-[840px] flex items-center justify-center p-2 sm:p-4"
              >
                <img
                  src="/images/sections/support-passenger-white-theme.png"
                  alt="Traveller happy with Uday Travels service"
                  className="w-full h-auto min-h-[340px] sm:min-h-[420px] md:min-h-[480px] lg:min-h-[540px] max-h-[760px] object-contain scale-110 sm:scale-115 md:scale-120 transition-transform duration-500 ease-out hover:scale-125 animate-float-gentle-delayed drop-shadow-md"
                />
              </ImageReveal>
            </ScrollParallax>

            {/* Text Right (6 cols on Desktop) - Dedicated Traveller Support */}
            <ScrollParallax layer="text" intensity={0.07} className="md:col-span-6 order-1 md:order-2 space-y-6">
              {/* Big Header inside text column */}
              <MaskedTextReveal scrub={0.8} distance={42} start="top 90%" end="top 55%">
                <h2
                  className="font-chakra font-black uppercase text-2xl sm:text-3xl md:text-4xl lg:text-[44px] xl:text-[50px] leading-[1.08] tracking-[-0.03em] text-left"
                  style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                >
                  {isMr ? (
                    <>
                      <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">प्रवाशांसाठी</span>
                      <span className="text-[#0B0F19] inline">तत्पर मदत सेवा</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">DEDICATED</span>
                      <span className="text-[#0B0F19] inline">TRAVELLER SUPPORT</span>
                    </>
                  )}
                </h2>
              </MaskedTextReveal>

              <StaggeredCards itemSelector="[data-stagger-item]" stagger={0.09} distance={34} scrub={false} className="space-y-6">
              <div data-stagger-item className="text-gray-700 text-sm sm:text-base lg:text-[17px] leading-relaxed space-y-4 font-normal">
                {isMr ? (
                  <>
                    <p>
                      <strong className="font-bold text-gray-900">अहिल्यानगर ते पुणे</strong> रोजच्या प्रवासात तुम्हाला कोणतीही अडचण येऊ नये म्हणून आमची मदत टीम नेहमी सज्ज असते.
                    </p>
                    <p>
                      तिकीट बुक करताना, सीट बदलताना किंवा प्रवासादरम्यान काही मदत हवी असल्यास तुम्ही आमच्या हेल्पलाईनवर थेट फोन किंवा व्हॉट्सअ‍ॅप करू शकता.
                    </p>
                    <p>
                      <strong className="font-bold text-gray-900">लाईव्ह बस लोकेशन</strong>, तिकीट PDF डाउनलोड आणि तिकीट रद्द केल्यास वॉलेट परतावा सर्व काही एका क्लिकवर उपलब्ध आहे.
                    </p>
                    <p>
                      खात्रीशीर बस सेवेसोबत सोप्या डिजिटल सुविधेची जोड देऊन उदय ट्रॅव्हल्स तुमचा प्रवास अधिक <strong className="font-bold text-gray-900">सुरक्षित आणि आरामदायी</strong> करते.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Uday Travels is a reliable bus transportation service connecting <strong className="font-bold text-gray-900">Ahilyanagar and Pune</strong>, providing affordable, punctual, and comfortable travel for students, professionals, families, and daily commuters.
                    </p>
                    <p>
                      With a transparent <strong className="font-bold text-gray-900">flat fare of ₹200 per seat</strong>, we combine dependable bus services with a modern digital booking and travel management platform.
                    </p>
                    <p>
                      Passengers can select seats, book tickets, make secure online payments, and receive <strong className="font-bold text-gray-900">QR tickets through WhatsApp and SMS</strong>. Our system also supports family seating, passenger safety preferences, and <strong className="font-bold text-gray-900">real-time GPS bus tracking</strong>, making it easier for passengers to monitor their journey.
                    </p>
                    <p>
                      By combining reliable transportation with smart digital solutions, Uday Travels aims to deliver a <strong className="font-bold text-gray-900">safer, simpler, and more convenient travel experience</strong>.
                    </p>
                  </>
                )}
              </div>

              <ul data-stagger-item className="list-disc pl-5 space-y-2.5 text-gray-700 text-sm sm:text-[15px] lg:text-base pt-1">
                {isMr ? (
                  <>
                    <li>
                      <strong className="font-bold text-gray-900">हेल्पलाईन नंबर:</strong>{' '}
                      <a href={normalizeTelHref(s.contactPhone)} className="text-gray-900 hover:text-black underline font-bold transition-colors">
                        {s.contactPhone}
                      </a>{' '}
                      — बसची वेळ व पिकअप माहितीसाठी त्वरित कॉल करा.
                    </li>
                    <li>
                      <strong className="font-bold text-gray-900">ईमेल मदत:</strong>{' '}
                      <a href={`mailto:${s.supportEmail}`} className="text-gray-900 hover:text-black underline font-bold transition-colors">
                        {s.supportEmail}
                      </a>{' '}
                      वर पावती, ग्रुप बुकिंग आणि तक्रारींसाठी संपर्क साधा.
                    </li>
                    <li>
                      <strong className="font-bold text-gray-900">लाईव्ह GPS ट्रॅकिंग:</strong> बस सुटण्यापूर्वी ६० मिनिटे आधी लाईव्ह लोकेशन लिंक सुरू होते.
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <strong className="font-bold text-gray-900">Helpline:</strong>{' '}
                      <a href={normalizeTelHref(s.contactPhone)} className="text-gray-900 hover:text-black underline font-bold transition-colors">
                        {s.contactPhone}
                      </a>{' '}
                      — Immediate telephone assistance for schedule updates and pickup coordination.
                    </li>
                    <li>
                      <strong className="font-bold text-gray-900">Email Assistance:</strong>{' '}
                      <a href={`mailto:${s.supportEmail}`} className="text-gray-900 hover:text-black underline font-bold transition-colors">
                        {s.supportEmail}
                      </a>{' '}
                      for formal invoices, corporate inquiries, and feedback.
                    </li>
                    <li>
                      <strong className="font-bold text-gray-900">Live GPS Tracking:</strong> Real-time tracking link active from 60 minutes prior to departure.
                    </li>
                  </>
                )}
              </ul>

              {/* Action Yellow Button */}
              <div data-stagger-item className="pt-3">
                <Link
                  href="/help"
                  className="inline-flex items-center gap-2.5 px-8 py-4 rounded-none bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-black text-sm sm:text-base shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer group"
                >
                  <span>{isMr ? 'मदत केंद्र आणि नेहमीचे प्रश्न पहा' : 'Visit Help Center & FAQs'}</span>
                  <ArrowUpRight size={18} className="stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
              </div>
              </StaggeredCards>
            </ScrollParallax>
          </div>
          </SectionTransition>
        </section>

        {/* ======================================================== */}
        {/* ROW 3: TRAVEL POLICY (Header Inside Text Col Left, Image Right) */}
        {/* ======================================================== */}
        <section id="policy" className="w-full pt-20 sm:pt-28 border-t border-gray-100">
          <SectionTransition scrub={0.85} distance={40} scaleFrom={0.99}>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-14 lg:gap-20 items-center">
            {/* Text Left (6 cols on Desktop) */}
            <ScrollParallax layer="text" intensity={0.07} className="md:col-span-6 space-y-6">
              {/* Big Header inside text column */}
              <MaskedTextReveal scrub={0.8} distance={42} start="top 90%" end="top 55%">
                <h2
                  className="font-chakra font-black uppercase text-2xl sm:text-3xl md:text-4xl lg:text-[40px] xl:text-[46px] leading-[1.08] tracking-[-0.03em] text-left"
                  style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                >
                  {isMr ? (
                    <>
                      <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">प्रवास आणि</span>
                      <span className="text-[#0B0F19] inline">तिकीट रद्द नियम</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">FAIR TRAVEL &amp;</span>
                      <span className="text-[#0B0F19] inline">CANCELLATION POLICY</span>
                    </>
                  )}
                </h2>
              </MaskedTextReveal>

              <StaggeredCards itemSelector="[data-stagger-item]" stagger={0.09} distance={34} scrub={false} className="space-y-6">
              <div data-stagger-item className="text-gray-700 text-sm sm:text-base lg:text-[17px] leading-relaxed space-y-4 font-normal">
                {isMr ? (
                  <>
                    <p>
                      बस सुटण्यापूर्वी <strong className="font-bold text-gray-900">किमान ४ तास आधी</strong> तिकीट रद्द केल्यास, तिकिटाच्या रकमेपैकी <strong className="font-bold text-gray-900">७५% रक्कम लगेच तुमच्या उदय ट्रॅव्हल्स वॉलेटमध्ये जमा</strong> होते (या पैशांना मुदत नाही), आणि उरलेले <strong className="font-bold text-gray-900">२५% रद्द शुल्क</strong> कापले जाते.
                    </p>
                    <p>
                      बस सुटायला ४ तासांपेक्षा कमी वेळ राहिला असल्यास किंवा बस सुटल्यानंतर तिकिटाचे पैसे परत मिळणार नाहीत.
                    </p>
                    <p>
                      प्रवाशांनी बसच्या वेळेपूर्वी <strong className="font-bold text-gray-900">किमान १५ मिनिटे आधी</strong> स्टॉपवर हजर राहावे, जवळ सरकारी ओळखपत्र व QR तिकीट ठेवावे. एका प्रवाशासाठी <strong className="font-bold text-gray-900">१५ किलोपर्यंत सामान</strong> मोफत आहे.
                    </p>
                    <p>
                      महिलांच्या सुरक्षिततेसाठी एकट्या प्रवासी महिलेशेजारी अनोळखी पुरुष प्रवाशाची सीट दिली जात नाही.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Uday Travels allows ticket cancellations up to <strong className="font-bold text-gray-900">4 hours before the scheduled departure</strong>. For eligible cancellations, <strong className="font-bold text-gray-900">75% of the fare is credited instantly to the Uday Travels Wallet</strong> with no expiry, while the remaining <strong className="font-bold text-gray-900">25% is cancelled as a non-refundable cancellation charge</strong> (not refunded to Bank/UPI).
                    </p>
                    <p>
                      Cancellations made within 4 hours of departure or after the bus has departed are non-refundable.
                    </p>
                    <p>
                      Passengers should report at least <strong className="font-bold text-gray-900">15 minutes before departure</strong>, carry a valid government-approved photo ID and digital QR ticket, and may carry up to <strong className="font-bold text-gray-900">15 kg of personal luggage</strong>.
                    </p>
                    <p>
                      Our seating system also supports passenger safety by <strong className="font-bold text-gray-900">restricting unrelated mixed-gender seating</strong>, while verified families and groups can sit together.
                    </p>
                  </>
                )}
              </div>

              <ul data-stagger-item className="list-disc pl-5 space-y-2.5 text-gray-700 text-sm sm:text-[15px] lg:text-base pt-1">
                {isMr ? (
                  <>
                    <li><strong className="font-bold text-gray-900">२५% रद्द शुल्क:</strong> ४ तास आधी तिकीट रद्द केल्यास २५% शुल्क कापले जाते.</li>
                    <li><strong className="font-bold text-gray-900">७५% रक्कम वॉलेटमध्ये:</strong> ७५% पैसे लगेच उदय वॉलेटमध्ये जमा होतात, जे पुढच्या प्रवासात वापरता येतात.</li>
                    <li><strong className="font-bold text-gray-900">सामानाची मर्यादा:</strong> प्रत्येक प्रवाशामागे १५ किलोपर्यंत वैयक्तिक सामान मोफत नेता येते.</li>
                    <li><strong className="font-bold text-gray-900">महिला सुरक्षा:</strong> एकट्या महिला प्रवाशांशेजारी सुरक्षित आसन व्यवस्था.</li>
                  </>
                ) : (
                  <>
                    <li><strong className="font-bold text-gray-900">25% Non-Refundable Charge:</strong> The remaining 25% fare is cancelled as a cancellation fee and is not refunded.</li>
                    <li><strong className="font-bold text-gray-900">75% Instant Wallet:</strong> Stored safely in your account with zero expiry for future bookings.</li>
                    <li><strong className="font-bold text-gray-900">Luggage Allowance:</strong> Up to 15 kg personal luggage per passenger; hazardous items strictly prohibited.</li>
                    <li><strong className="font-bold text-gray-900">Gender Protection:</strong> Women traveling alone will never be assigned adjacent seats next to unrelated male passengers.</li>
                  </>
                )}
              </ul>

              {/* Action Yellow Button */}
              <div data-stagger-item className="pt-3">
                <Link
                  href="/policies"
                  className="inline-flex items-center gap-2.5 px-8 py-4 rounded-none bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-black text-sm sm:text-base shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer group"
                >
                  <span>{isMr ? 'संपूर्ण नियम व अटी वाचा' : 'Read comprehensive policy details'}</span>
                  <ArrowUpRight size={18} className="stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </Link>
              </div>
              </StaggeredCards>
            </ScrollParallax>

            {/* Image Right (6 cols on Desktop) - Big in height, width and length */}
            <ScrollParallax layer="image" intensity={0.13} className="md:col-span-6 flex items-center justify-center">
              <ImageReveal
                direction="left"
                scaleFrom={1.08}
                scrub={0.95}
                parallax={false}
                overflowVisible
                className="w-full max-w-[760px] xl:max-w-[840px] flex items-center justify-center p-2 sm:p-4"
              >
                <img
                  src="/images/sections/policy-refund-white-theme.png"
                  alt="Traveller celebrating refund receipt"
                  className="w-full h-auto min-h-[340px] sm:min-h-[420px] md:min-h-[480px] lg:min-h-[540px] max-h-[760px] object-contain scale-110 sm:scale-115 md:scale-120 transition-transform duration-500 ease-out hover:scale-125 animate-float-gentle drop-shadow-md"
                />
              </ImageReveal>
            </ScrollParallax>
          </div>
          </SectionTransition>
        </section>

        {/* ======================================================== */}
        {/* ROW 4: GET IN TOUCH WITH UDAY TRAVELS (Image Left, Header Right) */}
        {/* ======================================================== */}
        <section id="contact" className="w-full pt-20 sm:pt-28 border-t border-gray-100">
          <SectionTransition scrub={0.85} distance={40} scaleFrom={0.99}>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 md:gap-14 lg:gap-20 items-center">
            {/* Image Left (6 cols on Desktop) - Big in height, width and length */}
            <ScrollParallax layer="image" intensity={0.13} className="md:col-span-6 order-2 md:order-1 flex items-center justify-center">
              <ImageReveal
                direction="right"
                scaleFrom={1.08}
                scrub={0.95}
                parallax={false}
                overflowVisible
                className="w-full max-w-[760px] xl:max-w-[840px] flex items-center justify-center p-2 sm:p-4"
              >
                <img
                  src="/images/sections/contact-office-white-theme.png"
                  alt="Customer booking online from home"
                  className="w-full h-auto min-h-[340px] sm:min-h-[420px] md:min-h-[480px] lg:min-h-[540px] max-h-[760px] object-contain scale-110 sm:scale-115 md:scale-120 transition-transform duration-500 ease-out hover:scale-125 animate-float-gentle-delayed drop-shadow-md"
                />
              </ImageReveal>
            </ScrollParallax>

            {/* Text Right (6 cols on Desktop) - Get In Touch With Uday Travels */}
            <ScrollParallax layer="text" intensity={0.07} className="md:col-span-6 order-1 md:order-2 space-y-6">
              {/* Big Header inside text column */}
              <MaskedTextReveal scrub={0.8} distance={42} start="top 90%" end="top 55%">
                <h2
                  className="font-chakra font-black uppercase text-2xl sm:text-3xl md:text-4xl lg:text-[42px] xl:text-[48px] leading-[1.08] tracking-[-0.03em] text-left"
                  style={{ fontFamily: "'Chakra Petch', sans-serif" }}
                >
                  {isMr ? (
                    <>
                      <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">आमच्याशी</span>
                      <span className="text-[#0B0F19] inline">संपर्क साधा</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#8E9BAE] mr-2.5 sm:mr-3.5 inline">GET IN TOUCH</span>
                      <span className="text-[#0B0F19] inline">WITH UDAY TRAVELS</span>
                    </>
                  )}
                </h2>
              </MaskedTextReveal>

              <StaggeredCards itemSelector="[data-stagger-item]" stagger={0.09} distance={34} scrub={false} className="space-y-6">
              <p data-stagger-item className="text-gray-700 text-sm sm:text-base lg:text-[17px] leading-relaxed font-normal">
                {isMr
                  ? 'तिकीट बुकिंग, प्रवास वेळापत्रक किंवा कोणत्याही मदतीसाठी आम्ही सदैव तयार आहोत. तुम्ही फोन, ईमेल किंवा आमच्या ऑफिसला भेट देऊन संपर्क साधू शकता.'
                  : 'We’re here to help with your bookings, travel queries, ticket support, and other assistance. You can reach the Uday Travels team through phone, email, or by visiting our booking counter.'}
              </p>

              <ul data-stagger-item className="list-disc pl-5 space-y-2.5 text-gray-700 text-sm sm:text-[15px] lg:text-base pt-1">
                <li>
                  <strong className="font-bold text-gray-900">{isMr ? 'मुख्य ऑफिस आणि बुकिंग केंद्र:' : 'Head Office & Booking Counter:'}</strong>{' '}
                  {s.address}
                </li>
                <li>
                  <strong className="font-bold text-gray-900">{isMr ? 'कामाची वेळ:' : 'Working Hours:'}</strong>{' '}
                  {s.workingHours}.
                </li>
                <li>
                  <strong className="font-bold text-gray-900">{isMr ? 'फोन मदत केंद्र:' : 'Phone Support:'}</strong>{' '}
                  <a href={normalizeTelHref(s.contactPhone)} className="text-gray-900 hover:text-black underline font-bold transition-colors">
                    {s.contactPhone}
                  </a>{' '}
                  {isMr ? '— बुकिंग आणि प्रवासासंबंधी मदतीसाठी कॉल करा.' : '— Call us for assistance, booking help, and ticket-related queries.'}
                </li>
                <li>
                  <strong className="font-bold text-gray-900">{isMr ? 'ईमेल मदत:' : 'Email Support:'}</strong>{' '}
                  <a href={`mailto:${s.supportEmail}`} className="text-gray-900 hover:text-black underline font-bold transition-colors">
                    {s.supportEmail}
                  </a>{' '}
                  {isMr ? '— तक्रारी, अभिप्राय किंवा ग्रुप बुकिंगसाठी संपर्क करा.' : '— Contact us for support, feedback, and corporate enquiries.'}
                </li>
              </ul>

              {/* Action Row: Yellow Theme Square Box Button for Google Maps */}
              <div data-stagger-item className="pt-3 flex flex-wrap items-center gap-4">
                <a
                  href="https://www.google.com/maps/search/?api=1&query=Shop+no.+13%2C+Santachaya+Apartment%2C+Gulmohar+Road%2C+Savedi%2C+Ahilyanagar%2C+Maharashtra+414003"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2.5 px-8 py-4 rounded-none bg-[#F8B018] hover:bg-[#E5A010] text-[#0B0F19] font-black text-sm sm:text-base shadow-sm hover:shadow-md active:scale-95 transition-all cursor-pointer group"
                >
                  <span>{isMr ? 'गुगल मॅपवर आमचे ऑफिस पहा' : 'Find Our Office on Google Maps'}</span>
                  <ArrowUpRight size={18} className="stroke-[2.5] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </a>
              </div>
              </StaggeredCards>
            </ScrollParallax>
          </div>
          </SectionTransition>
        </section>

      </div>
    </div>
  )
}
