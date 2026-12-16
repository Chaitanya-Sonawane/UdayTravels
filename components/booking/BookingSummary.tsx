'use client'

import React, { useState, useEffect, useRef } from 'react'
import { FareSection } from './FareSection'
import { TripTimeline } from './TripTimeline'
import { PassengerList, Passenger } from './PassengerList'
import { formatCurrency } from '@/lib/formatCurrency'
import { Lock, AlertTriangle, Zap, Copy, Check } from 'lucide-react'
import { useUserLanguage } from '@/lib/i18n/user-language'

export type BookingSummaryProps = {
  holdSeconds: number
  pricePerSeat: number
  trip: {
    seatType?: string
    departure: {
      time: string
      date: string
      place: string
      boardingPoint: string
      boardingLandmark?: string
    }
    arrival: {
      time: string
      date: string
      place: string
      dropPoint: string
      dropLandmark?: string
    }
    duration: string
  }
  passengers: Passenger[]
  contact?: { phone?: string; email?: string }
  walletDiscount?: number
  proceedButtonText?: string
  isProceeding?: boolean
  children?: React.ReactNode
  onExpire?: () => void
  onProceed?: () => void
  onInstantTestPay?: () => void
  isLiveMode?: boolean
}

export function BookingSummary({
  holdSeconds,
  pricePerSeat,
  trip,
  passengers,
  contact,
  walletDiscount,
  proceedButtonText,
  isProceeding,
  children,
  onExpire,
  onProceed,
  onInstantTestPay,
  isLiveMode,
}: BookingSummaryProps) {
  const { isMr } = useUserLanguage()
  const isLiveRazorpay =
    isLiveMode ??
    ((process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim().startsWith('rzp_live_') ||
      process.env.NEXT_PUBLIC_RAZORPAY_MODE === 'live')
  const [timeLeft, setTimeLeft] = useState(holdSeconds)
  const [copiedCard, setCopiedCard] = useState(false)
  const expiredRef = useRef(holdSeconds <= 0)
  const onExpireRef = useRef(onExpire)

  const handleCopyTestCard = () => {
    try {
      navigator.clipboard?.writeText('4100280000001007')
      setCopiedCard(true)
      setTimeout(() => setCopiedCard(false), 1800)
    } catch {}
  }

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  // Reset timer if holdSeconds prop changes
  useEffect(() => {
    setTimeLeft(holdSeconds)
    if (holdSeconds > 0) {
      expiredRef.current = false
    }
  }, [holdSeconds])

  // Countdown timer interval
  useEffect(() => {
    if (isProceeding) return
    if (timeLeft <= 0) return

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [timeLeft, isProceeding])

  // Safely trigger onExpire outside of render cycle when timeLeft hits 0
  useEffect(() => {
    if (isProceeding) return
    if (timeLeft <= 0 && !expiredRef.current) {
      expiredRef.current = true
      const timer = setTimeout(() => {
        onExpireRef.current?.()
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [timeLeft, isProceeding])

  // Computed total
  const total = pricePerSeat * passengers.length
  const payableTotal = walletDiscount ? Math.max(0, total - walletDiscount) : total

  // Time format mm:ss
  const mins = Math.floor(Math.max(0, timeLeft) / 60)
  const secs = Math.max(0, timeLeft) % 60
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`

  const isExpired = timeLeft <= 0 && !isProceeding

  return (
    <div className="w-full max-w-[620px] lg:max-w-5xl mx-auto flex flex-col gap-4 font-jakarta">
      {/* Expiry Warning Banner if expiring within 60 seconds */}
      {timeLeft > 0 && timeLeft <= 60 && !isProceeding && (
        <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-300 rounded-xl text-rose-800 text-xs font-semibold animate-pulse shadow-xs">
          <AlertTriangle size={16} className="text-rose-600 flex-shrink-0" />
          <span>
            {isMr ? (
              <>
                लवकर करा! तुमची सीट राखीव ठेवण्याची वेळ <strong>{formattedTime}</strong> मध्ये संपेल. सीट सुटू नये म्हणून कृपया पेमेंट पूर्ण करा.
              </>
            ) : (
              <>
                Hurry! Your seat hold expires in <strong>{formattedTime}</strong>. Please complete payment to avoid seat release.
              </>
            )}
          </span>
        </div>
      )}

      {/* Expired Notice */}
      {isExpired && !isProceeding && (
        <div className="flex items-center gap-2 p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-xs font-semibold shadow-xs">
          <AlertTriangle size={16} className="text-amber-600 flex-shrink-0" />
          <span>
            {isMr
              ? 'सीट राखीव ठेवण्याची वेळ संपली आहे. कृपया पुन्हा सीट निवडा.'
              : 'Seat hold session has expired. Seats may no longer be reserved. Please re-pick seats.'}
          </span>
        </div>
      )}

      {/* Main Responsive Layout for Laptop and Mobile */}
      <div className="lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start space-y-4 lg:space-y-0">
        {/* Left Column: Trip Timeline, Passengers, and Payment Methods */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/90 p-5 sm:p-6 divide-y divide-slate-100">
            {/* 1. Trip Timeline Section */}
            <TripTimeline passengerCount={passengers.length} trip={trip} />

            {/* 2. Passengers & Seats Section */}
            <PassengerList passengers={passengers} />
          </div>

          {/* Payment Methods Section (Passed as children) */}
          {children}
        </div>

        {/* Right Column: Fare Breakdown & Proceed CTA sticky on desktop */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-24">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xs border border-slate-200/90 p-5 sm:p-6">
            {/* 3. Fare Breakdown Section */}
            <FareSection
              pricePerSeat={pricePerSeat}
              passengerCount={passengers.length}
              total={total}
              walletDiscount={walletDiscount}
            />
          </div>

          {/* Main CTA Proceed Button matching user screenshot */}
          {onProceed && (
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={onProceed}
                disabled={isExpired || isProceeding}
                className="w-full py-4 px-6 rounded-xl bg-[#F8B018] hover:bg-[#E5A010] active:scale-[0.99] transition-all text-[#0B0F19] font-black text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed border border-amber-300"
              >
                <Lock size={16} className="text-[#0B0F19] stroke-[2.5]" />
                <span>
                  {proceedButtonText ||
                    (isExpired
                      ? (isMr ? 'वेळ संपली आहे' : 'Session Expired')
                      : isProceeding
                      ? (isMr ? 'सुरक्षित पेमेंट उघडत आहे...' : 'Opening Secure Payment...')
                      : (isMr ? `पेमेंट करा ${formatCurrency(payableTotal)}` : `Proceed to Pay ${formatCurrency(payableTotal)}`))}
                </span>
              </button>

              {onInstantTestPay && (
                <button
                  type="button"
                  onClick={onInstantTestPay}
                  disabled={isExpired || isProceeding}
                  className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-black active:scale-[0.98] transition-all text-amber-400 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer border border-amber-400/40 shadow-xs"
                >
                  <Zap size={16} className="text-amber-400 fill-amber-400 shrink-0" />
                  <span>{isMr ? '⚡ १-क्लिक टेस्ट बुकिंग (डेमो पेमेंट)' : '⚡ 1-Click Instant Test Booking (Demo / Sandbox)'}</span>
                </button>
              )}

              {/* Razorpay Test Mode Helper Box (hidden automatically when Live keys are active) */}
              {!isLiveRazorpay && (
                <div className="bg-amber-50/90 border border-amber-200/90 rounded-xl p-3 text-left space-y-2 text-xs text-amber-950 font-medium">
                  <div className="font-bold flex items-center gap-1.5 text-amber-900">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{isMr ? 'Razorpay टेस्ट पेमेंट माहिती:' : 'Razorpay Test Sandbox Guide:'}</span>
                  </div>
                  <div className="text-[11px] text-amber-900/90 space-y-1.5 pl-1">
                    {onInstantTestPay && (
                      <div>• <strong>Fastest:</strong> Click the black <strong>1-Click Instant Test Booking</strong> button above.</div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>• <strong>{isMr ? 'टेस्ट कार्ड (Visa):' : 'Test Card (Visa):'}</strong></span>
                      <code className="bg-amber-200/75 font-mono font-bold px-1.5 py-0.5 rounded text-amber-950 select-all">
                        4100 2800 0000 1007
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyTestCard}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-amber-300 bg-white hover:bg-amber-100 text-[10px] font-bold text-amber-950 cursor-pointer transition-colors"
                        title="Copy Razorpay test card number"
                      >
                        {copiedCard ? <Check size={10} className="text-emerald-600" /> : <Copy size={10} />}
                        <span>{copiedCard ? (isMr ? 'कॉपी झाले' : 'Copied') : (isMr ? 'कॉपी' : 'Copy')}</span>
                      </button>
                    </div>
                    <div className="pl-2.5 text-amber-900/85">
                      Expiry: <code className="bg-amber-200/60 font-mono font-bold px-1 rounded">12/30</code> &bull; CVV:{' '}
                      <code className="bg-amber-200/60 font-mono font-bold px-1 rounded">123</code> &bull; OTP:{' '}
                      <code className="bg-amber-200/60 font-mono font-bold px-1 rounded">1234</code>
                      <span className="text-[10px] block text-amber-800/80 mt-0.5">
                        Mastercard: <code className="font-mono font-semibold">5555 5100 0008 1006</code> &bull; RuPay:{' '}
                        <code className="font-mono font-semibold">6527 6589 0000 1005</code>
                      </span>
                    </div>
                    <div>• <strong>Razorpay UPI:</strong> {isMr ? 'पेमेंट पॉपअपमध्ये' : 'In the payment popup, enter'} <code className="bg-amber-200/70 font-mono font-bold px-1 rounded text-amber-950">success@razorpay</code>.</div>
                    <div>• <strong>Netbanking:</strong> {isMr ? 'कोणतीही टेस्ट बँक निवडा → Success वर क्लिक करा.' : <>Select any test bank &rarr; click <strong>Success</strong>.</>}</div>
                    <div className="text-rose-700 font-semibold">• <em>{isMr ? 'टेस्ट मोडमध्ये खरे UPI अ‍ॅप्स (GPay, PhonePe) चालणार नाहीत.' : 'Real UPI apps (GPay, PhonePe) are rejected by Razorpay in Test Mode.'}</em></div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default BookingSummary
