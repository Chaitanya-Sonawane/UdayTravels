'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  X,
  AlertTriangle,
  Clock,
  BusFront,
  MapPin,
  Users,
  Wallet,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ArrowRight,
  Check,
  Ticket as TicketIcon,
  Info,
  Calendar,
  Copy,
} from 'lucide-react'
import {
  formatDateWithDay,
  formatTime12h,
  calculateCancellationTimeline,
  compute2575Refund,
  CancellationTimeline,
} from '@/lib/time/cancellation-format'
import { getApiAuthHeaders } from '@/lib/firebase/client'
import { useUserLanguage } from '@/lib/i18n/user-language'

export interface CancellationModalProps {
  ticketNo: string
  isOpen: boolean
  onClose: () => void
  onSuccess?: (result: any) => void
  isStandalonePage?: boolean
  initialTicket?: any
  initialTimeline?: CancellationTimeline
}

function getCityCode(city?: string): string {
  const c = String(city || '').trim().toLowerCase()
  if (!c) return 'UDY'
  if (c.includes('ahilya') || c.includes('ahmednagar') || c === 'nagar') return 'AHM'
  if (c.includes('pune')) return 'PUN'
  return c.replace(/[^a-z]/g, '').slice(0, 3).toUpperCase() || 'UDY'
}

export function CancellationModal({
  ticketNo,
  isOpen,
  onClose,
  onSuccess,
  isStandalonePage = false,
  initialTicket,
  initialTimeline,
}: CancellationModalProps) {
  const { isMr } = useUserLanguage()
  const [ticket, setTicket] = useState<any>(() => initialTicket || null)
  const [loading, setLoading] = useState(() => !initialTicket)
  const [error, setError] = useState('')
  const [walletBalancePaise, setWalletBalancePaise] = useState<number>(0)
  const [cancelling, setCancelling] = useState(false)
  const [cancelledResult, setCancelledResult] = useState<any>(null)
  const [confirmYesNoOpen, setConfirmYesNoOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  // Selected seats for cancellation (allows partial/seat-by-seat cancellation for multi-passenger bookings)
  const [selectedSeats, setSelectedSeats] = useState<string[]>(() => {
    if (initialTicket?.passengers) {
      return initialTicket.passengers.map((p: any) => p.seat)
    }
    return []
  })

  // Live countdown state
  const [timeline, setTimeline] = useState<CancellationTimeline | null>(() => {
    if (initialTimeline) return initialTimeline
    if (initialTicket) {
      const depTime = initialTicket.pickup?.pickupTime || initialTicket.pickup?.time || '06:00'
      return calculateCancellationTimeline({
        travelDate: initialTicket.travelDate,
        departureTime: depTime,
      })
    }
    return null
  })

  // Ensure selectedSeats defaults to all passengers when ticket is loaded
  useEffect(() => {
    if (ticket?.passengers?.length && selectedSeats.length === 0 && !cancelledResult) {
      setSelectedSeats(ticket.passengers.map((p: any) => p.seat))
    }
  }, [ticket, cancelledResult])

  const toggleSeat = (seatId: string) => {
    if (selectedSeats.includes(seatId)) {
      setSelectedSeats(selectedSeats.filter((s) => s !== seatId))
    } else {
      setSelectedSeats([...selectedSeats, seatId])
    }
  }

  const selectAllSeats = () => {
    if (!ticket?.passengers) return
    setSelectedSeats(ticket.passengers.map((p: any) => p.seat))
  }

  const deselectAllSeats = () => {
    setSelectedSeats([])
  }

  // 1. Fetch fresh ticket from database
  useEffect(() => {
    if (!isOpen || !ticketNo || initialTicket) return
    let active = true

    async function loadData() {
      let hasCachedTicket = false
      if (typeof window !== 'undefined' && ticketNo) {
        try {
          const stored = localStorage.getItem(`uday_ticket_${ticketNo}`)
          if (stored) {
            const parsed = JSON.parse(stored)
            if (parsed && active) {
              setTicket(parsed)
              if (parsed.passengers?.length) {
                setSelectedSeats(parsed.passengers.map((p: any) => p.seat))
              }
              const depTime = parsed.pickup?.pickupTime || parsed.pickup?.time || '06:00'
              setTimeline(
                calculateCancellationTimeline({
                  travelDate: parsed.travelDate,
                  departureTime: depTime,
                })
              )
              setLoading(false)
              hasCachedTicket = true
            }
          }
        } catch {}
      }
      if (!hasCachedTicket) {
        setLoading(true)
      }
      setError('')
      setCancelledResult(null)
      try {
        const headers = await getApiAuthHeaders()
        const [ticketRes, walletRes] = await Promise.all([
          fetch(`/api/tickets/${ticketNo}`, { headers }),
          fetch('/api/wallet', { headers }).catch(() => null),
        ])

        if (!ticketRes.ok) {
          if (typeof window !== 'undefined' && ticketNo) {
            try {
              const stored = localStorage.getItem(`uday_ticket_${ticketNo}`)
              if (stored) {
                const parsed = JSON.parse(stored)
                if (parsed && (parsed.ticketNo === ticketNo || !parsed.ticketNo)) {
                  if (active) {
                    setTicket(parsed)
                    setLoading(false)
                    return
                  }
                }
              }
            } catch {}
          }
          const errData = await ticketRes.json().catch(() => null)
          throw new Error(errData?.error?.message || 'Failed to load ticket details')
        }

        const ticketData = await ticketRes.json()
        if (active) {
          setTicket(ticketData)
          if (ticketData.passengers && ticketData.passengers.length > 0) {
            setSelectedSeats(ticketData.passengers.map((p: any) => p.seat))
          }

          const depTime = ticketData.pickup?.pickupTime || ticketData.pickup?.time || '06:00'
          const initialTl = calculateCancellationTimeline({
            travelDate: ticketData.travelDate,
            departureTime: depTime,
          })
          setTimeline(initialTl)
        }

        if (walletRes && walletRes.ok) {
          const walletData = await walletRes.json()
          if (active) {
            setWalletBalancePaise(walletData.availablePaise || walletData.balancePaise || 0)
          }
        }
      } catch (err: unknown) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Error retrieving ticket from server')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadData()
    return () => {
      active = false
    }
  }, [ticketNo, isOpen])

  // 2. Live 1-second interval timer for the countdown
  useEffect(() => {
    if (!ticket || !isOpen || cancelledResult) return

    const depTime = ticket.pickup?.pickupTime || ticket.pickup?.time || '06:00'

    const timer = setInterval(() => {
      const updatedTl = calculateCancellationTimeline({
        travelDate: ticket.travelDate,
        departureTime: depTime,
        now: new Date(),
      })
      setTimeline(updatedTl)
    }, 1000)

    return () => clearInterval(timer)
  }, [ticket, isOpen, cancelledResult])

  if (!isOpen) return null

  // Execute Actual Cancellation after Yes/No confirmation
  const handleConfirmCancel = async () => {
    if (!ticket || cancelling || timeline?.isClosed || selectedSeats.length === 0) return
    setConfirmYesNoOpen(false)
    setCancelling(true)
    setError('')
    try {
      const headers = await getApiAuthHeaders()
      const res = await fetch(`/api/tickets/${ticket.ticketNo}/cancel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          reason: 'Customer requested cancellation from cancellation screen',
          selectedSeats,
          ticket,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error?.message || 'Cancellation request was rejected by server')
      }

      if (typeof window !== 'undefined') {
        try {
          const updated = {
            ...ticket,
            status: 'CANCELLED',
            cancelledAt: new Date().toISOString(),
          }
          localStorage.setItem(`uday_ticket_${ticket.ticketNo}`, JSON.stringify(updated))

          const myTickets = JSON.parse(localStorage.getItem('uday_my_tickets') || '[]')
          if (Array.isArray(myTickets)) {
            const updatedList = myTickets.map((t: any) =>
              t.ticketNo === ticket.ticketNo
                ? { ...t, status: 'CANCELLED', cancelledAt: new Date().toISOString() }
                : t
            )
            localStorage.setItem('uday_my_tickets', JSON.stringify(updatedList))
          }

          const cancelledList = JSON.parse(localStorage.getItem('uday_cancelled_tickets') || '[]')
          if (!cancelledList.includes(ticket.ticketNo)) {
            cancelledList.push(ticket.ticketNo)
            localStorage.setItem('uday_cancelled_tickets', JSON.stringify(cancelledList))
          }
        } catch {}
      }

      setCancelledResult({
        ...data,
        cancelledSeats: selectedSeats,
      })
      if (onSuccess) {
        onSuccess(data)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to complete cancellation')
    } finally {
      setCancelling(false)
    }
  }

  // Ask Yes / No confirmation before processing cancellation
  const handleRequestCancel = () => {
    if (!ticket || cancelling || timeline?.isClosed || selectedSeats.length === 0) return
    setConfirmYesNoOpen(true)
  }

  // Calculated values
  const dateWithDay = ticket ? formatDateWithDay(ticket.travelDate) : ''
  const depTimeRaw = ticket ? ticket.pickup?.pickupTime || ticket.pickup?.time || '06:00' : '06:00'
  const departureTime12h = ticket ? formatTime12h(depTimeRaw, ticket.travelDate) : ''
  const busNumber = ticket?.busNumber || 'MH-12-UT-2026'
  const busLayoutLabel = ticket?.seatLayout || 'NH60 Express'
  const busType = `${busLayoutLabel} · AC Express`
  const arrivalTime12h = ticket?.drop?.time ? formatTime12h(ticket.drop.time, ticket.travelDate) : null

  const totalSeatsCount = ticket?.passengers?.length || 1
  const selectedSeatsCount = selectedSeats.length
  const fullPaidPaise = ticket?.fare?.totalPaise || (ticket?.fare?.total ? ticket.fare.total * 100 : 20000)

  const activePaidPaise =
    selectedSeatsCount === totalSeatsCount
      ? fullPaidPaise
      : selectedSeatsCount > 0
      ? Math.round((fullPaidPaise / totalSeatsCount) * selectedSeatsCount)
      : 0

  const refundSplit = compute2575Refund(activePaidPaise)

  const walletDebitPaise = ticket?.payment?.walletDebitPaise || 0
  const razorpayPaise = ticket?.payment?.razorpayPaise || 0
  let paymentMode = 'Gateway (UPI / Card)'
  if (walletDebitPaise > 0 && razorpayPaise > 0) {
    paymentMode = 'Mixed (Gateway + Wallet)'
  } else if (walletDebitPaise > 0 && razorpayPaise === 0) {
    paymentMode = 'Uday Travels Wallet'
  }

  const newWalletBalancePaise = walletBalancePaise + refundSplit.walletCreditPaise
  const perSeatAmountFormatted = (fullPaidPaise / (totalSeatsCount * 100)).toFixed(2)

  const confirmButtonText = isMr
    ? selectedSeatsCount === 0
      ? 'रद्द करण्यासाठी किमान १ सीट निवडा'
      : selectedSeatsCount === totalSeatsCount
      ? 'तिकीट रद्द करा'
      : `सीट रद्द करा (${selectedSeats.join(', ')})`
    : selectedSeatsCount === 0
      ? 'Select at least 1 seat to cancel'
      : selectedSeatsCount === totalSeatsCount
      ? 'Cancel Ticket'
      : `Cancel Seat${selectedSeats.length > 1 ? 's' : ''} (${selectedSeats.join(', ')})`

  const fromCity = ticket?.route?.from || 'Ahilyanagar'
  const toCity = ticket?.route?.to || 'Pune'
  const fromCode = getCityCode(fromCity)
  const toCode = getCityCode(toCity)

  const copyTicketId = () => {
    if (!ticket?.ticketNo) return
    navigator.clipboard?.writeText(ticket.ticketNo)
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

  // Yes / No Confirmation Window Overlay
  const yesNoDialog = confirmYesNoOpen && ticket && (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-yes-no-title"
      data-testid="cancel-yes-no-dialog"
      className="fixed inset-0 z-[160] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div className="bg-white rounded-3xl border border-gray-200 shadow-2xl max-w-md w-full p-6 space-y-5 font-jakarta">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <AlertTriangle size={24} />
          </div>
          <div>
            <h2 id="confirm-yes-no-title" className="text-lg font-black text-gray-950">
              Confirm Ticket Cancellation?
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed">
              Are you sure you want to cancel{' '}
              <strong>
                {selectedSeatsCount === totalSeatsCount
                  ? `all ${totalSeatsCount} seat(s)`
                  : `seat(s) ${selectedSeats.join(', ')}`}
              </strong>{' '}
              for Booking <strong className="font-mono text-gray-950">{ticket.ticketNo}</strong>?
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-3.5 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-gray-600">Route &amp; Date</span>
            <strong className="text-gray-900">
              {fromCity} → {toCity} · {dateWithDay}
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">25% Cancellation Charge (Not Refunded)</span>
            <strong className="font-mono text-rose-700">− {refundSplit.cancellationFeeFormatted}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">75% Uday Wallet Credit</span>
            <strong className="font-mono text-amber-950">{refundSplit.walletCreditFormatted}</strong>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            data-testid="confirm-no-keep-button"
            onClick={() => setConfirmYesNoOpen(false)}
            className="w-full py-3 px-4 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            No, Keep Ticket
          </button>
          <button
            type="button"
            data-testid="confirm-yes-cancel-button"
            onClick={handleConfirmCancel}
            className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs sm:text-sm shadow-sm shadow-rose-600/20 transition-colors cursor-pointer"
          >
            Yes, Cancel Ticket
          </button>
        </div>
      </div>
    </div>
  )

  // Standalone /cancel Page Layout matching Booking Confirmation 2-column Boarding Pass UI
  if (isStandalonePage) {
    return (
      <div className="w-full font-jakarta">
        {/* Centered Hero Header */}
        <div className="text-center mb-7 space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <div className="w-14 h-14 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
              <div className="w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-md shadow-rose-500/25">
                {cancelledResult ? <Check size={22} strokeWidth={3} /> : <AlertTriangle size={20} />}
              </div>
            </div>
            <div className="text-center sm:text-left">
              <h1 className="text-2xl sm:text-[28px] font-black text-gray-950 tracking-tight leading-tight">
                {cancelledResult
                  ? (isMr ? 'तिकीट रद्द झाले!' : 'Booking Cancelled!')
                  : (isMr ? 'तिकीट रद्द करा' : 'Cancel Booking')}
              </h1>
              <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
                {cancelledResult
                  ? (isMr ? 'तुमचे तिकीट रद्द झाले आहे आणि ७५% पैसे वॉलेटमध्ये जमा झाले आहेत.' : 'Your ticket has been cancelled and refund split processed.')
                  : (isMr ? 'तिकीट रद्द करण्यापूर्वी सीट आणि वॉलेट परतावा तपासून घ्या.' : 'Uday Travels Policy & Ticket Details — review seats & refund before cancelling.')}
              </p>
            </div>
          </div>

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={copyTicketId}
              className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-amber-50 border border-[#F8B018]/60 hover:bg-amber-100/70 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="text-xs font-medium text-gray-600">Booking ID</span>
              <strong className="font-mono text-xs sm:text-sm font-black text-gray-950 tracking-wide">
                {ticket?.ticketNo || ticketNo}
              </strong>
              <Copy size={13} className={copied ? 'text-emerald-600' : 'text-gray-500'} />
              {copied && <span className="text-[11px] font-bold text-emerald-700">Copied!</span>}
            </button>
          </div>
        </div>

        {loading && (
          <div className="py-20 text-center flex flex-col items-center justify-center bg-white rounded-3xl border border-gray-200 shadow-xs">
            <Loader2 size={36} className="animate-spin text-[#F8B018]" />
            <p className="text-xs font-bold uppercase tracking-widest text-gray-500 mt-3">
              Loading ticket details...
            </p>
          </div>
        )}

        {error && !cancelledResult && (
          <div className="mb-5 p-4 rounded-2xl border border-red-300 bg-red-50 text-red-950 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold">Cancellation Request Notice</strong>
                <p className="mt-0.5 leading-relaxed">{error}</p>
                {(error.includes('link your phone') || error.includes('sign in')) && (
                  <Link
                    href="/account"
                    className="mt-2 inline-flex items-center gap-1.5 font-bold text-amber-800 hover:text-amber-950 underline"
                  >
                    Go to Account &amp; Link Phone Number &rarr;
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {cancelledResult && (
          <div className="max-w-xl mx-auto bg-white rounded-3xl border border-emerald-200 p-6 sm:p-8 text-center space-y-5 shadow-md animate-in fade-in-50 duration-300">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 size={34} />
            </div>
            <div>
              <h2 className="text-xl font-black text-gray-900">Booking Cancelled Successfully</h2>
              <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-md mx-auto">
                Ticket <strong>{cancelledResult.ticketNo}</strong> has been cancelled. A confirmation has been prepared for SMS &amp; Email.
              </p>
            </div>

            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-left text-xs space-y-2.5">
              <div className="flex justify-between border-b border-emerald-200/60 pb-2">
                <span className="text-gray-600">25% Cancellation Charge (Not Refunded):</span>
                <strong className="text-rose-700 font-mono text-sm">{cancelledResult.cancellationFee || refundSplit.cancellationFeeFormatted}</strong>
              </div>
              <div className="flex justify-between border-b border-emerald-200/60 pb-2">
                <span className="text-gray-600">Credited to Uday Wallet (75%):</span>
                <strong className="text-emerald-800 font-mono text-sm">{cancelledResult.walletCredit}</strong>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-gray-600">Bus &amp; Journey:</span>
                <span className="font-semibold text-gray-900">{cancelledResult.busNumber} · {cancelledResult.dateWithDay}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Link
                href="/account"
                className="w-full py-3.5 bg-[#F8B018] text-[#0B0F19] font-black text-xs rounded-xl hover:bg-[#e09b0b] transition-colors shadow-xs flex items-center justify-center gap-2"
              >
                <Wallet size={16} />
                <span>Go to Wallet</span>
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3.5 bg-gray-100 text-gray-800 font-bold text-xs rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
              >
                View Ticket Status
              </button>
            </div>
          </div>
        )}

        {!loading && ticket && !cancelledResult && (
          <div className="lg:grid lg:grid-cols-12 lg:gap-7 lg:items-start">
            {/* Left Column (8/12): Gold Boarding Pass E-Ticket & Seat Selection */}
            <div className="lg:col-span-8 space-y-5">
              <article
                data-testid="cancellation-ticket-card"
                className="bg-white rounded-3xl border border-[#F8B018]/65 overflow-hidden shadow-md"
              >
                {/* Gold Header Strip */}
                <div className="px-5 sm:px-6 py-3.5 bg-[#F8B018] text-[#0B0F19] flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-[#0B0F19] text-[#F8B018] font-black text-[11px] flex items-center justify-center tracking-tight">
                      UT
                    </span>
                    <span className="font-black text-sm sm:text-base tracking-wide uppercase">
                      UDAY TRAVELS
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/90 text-emerald-800 font-black text-[10px] uppercase tracking-wider">
                      {ticket.status}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span>Cancellation Review</span>
                      <TicketIcon size={15} />
                    </span>
                  </div>
                </div>

                <div className="p-5 sm:p-6 space-y-5">
                  {/* Top Route + PNR Header */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                      <div>
                        <div className="text-lg sm:text-xl font-black text-gray-950 tracking-tight">
                          {`${fromCity} (${fromCode})`}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mt-1">
                          <MapPin size={12} className="text-[#F8B018] shrink-0" />
                          <span>{ticket.pickup?.name}</span>
                        </div>
                      </div>

                      <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                        <ArrowRight size={15} className="text-gray-800" />
                      </div>

                      <div>
                        <div className="text-lg sm:text-xl font-black text-gray-950 tracking-tight">
                          {`${toCity} (${toCode})`}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium mt-1">
                          <MapPin size={12} className="text-[#F8B018] shrink-0" />
                          <span>{ticket.drop?.name}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      <small className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                        Ticket No. / PNR
                      </small>
                      <strong data-testid="ticket-pnr" className="text-base font-black font-mono text-gray-950">
                        {ticket.ticketNo}
                      </strong>
                    </div>
                  </div>

                  {/* Highlighted Departure Time + Journey Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-2xl bg-gradient-to-r from-amber-50/90 via-amber-50/40 to-gray-50 border border-[#F8B018]/35 p-4">
                    <div className="sm:col-span-5 text-center sm:text-left sm:border-r sm:border-amber-200/70 sm:pr-4">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-amber-900 block">
                        Scheduled Departure Time (IST)
                      </span>
                      <div
                        data-testid="ticket-departure-time"
                        className="text-3xl sm:text-4xl font-black text-gray-950 font-mono tracking-tight mt-0.5"
                      >
                        {departureTime12h}
                      </div>
                      <p data-testid="ticket-journey-date" className="text-xs font-bold text-amber-950 mt-1 flex items-center justify-center sm:justify-start gap-1">
                        <Calendar size={12} className="text-[#D97706]" />
                        <span>{dateWithDay}</span>
                      </p>
                    </div>

                    <div className="sm:col-span-7 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-gray-400 block">Bus Registration</span>
                        <strong data-testid="ticket-bus-number" className="text-sm font-black font-mono text-gray-950">
                          {busNumber}
                        </strong>
                        <span className="block text-[11px] text-gray-500 mt-0.5 truncate" title={busType}>
                          {ticket.busName || 'Uday Express'} · {busLayoutLabel}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-gray-400 block">Reporting &amp; Arrival</span>
                        <strong className="text-xs font-bold text-gray-900 block">
                          Reporting Time: {ticket.pickup?.time || departureTime12h}
                        </strong>
                        {arrivalTime12h && (
                          <span className="block text-[11px] text-gray-500 mt-0.5">
                            Est. Arrival: <b className="text-gray-800">{arrivalTime12h}</b>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Interactive Seats & Passengers Section */}
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-gray-900">
                        <Users size={16} className="text-[#D97706]" />
                        <span className="text-xs font-bold uppercase tracking-wider text-gray-900">
                          Select Seats to Cancel ({selectedSeats.length}/{ticket.passengers.length})
                        </span>
                      </div>
                      {ticket.passengers.length > 1 && (
                        <div className="flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={selectAllSeats}
                            className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 transition-colors cursor-pointer"
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            onClick={deselectAllSeats}
                            className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors cursor-pointer"
                          >
                            Clear
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      {ticket.passengers.map((p: any, idx: number) => {
                        const isSelected = selectedSeats.includes(p.seat)
                        const seatCharge25 = (Number(perSeatAmountFormatted) * 0.25).toFixed(2)
                        const seatRefund75 = (Number(perSeatAmountFormatted) * 0.75).toFixed(2)

                        return (
                          <div
                            key={p.seat}
                            role="checkbox"
                            aria-checked={isSelected}
                            tabIndex={0}
                            onClick={() => toggleSeat(p.seat)}
                            onKeyDown={(e) => {
                              if (e.key === ' ' || e.key === 'Enter') {
                                e.preventDefault()
                                toggleSeat(p.seat)
                              }
                            }}
                            className={`p-3.5 rounded-2xl border transition-all cursor-pointer select-none ${
                              isSelected
                                ? 'bg-rose-50/50 border-rose-300 shadow-2xs ring-1 ring-rose-200/60'
                                : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                    isSelected
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : 'border-gray-300 bg-white'
                                  }`}
                                >
                                  {isSelected && <Check size={13} strokeWidth={3} />}
                                </div>

                                <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-950 font-black text-xs flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>

                                <span
                                  className={`px-2.5 py-1 rounded-lg font-mono font-black text-xs shrink-0 ${
                                    isSelected
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-gray-100 text-gray-800 border border-gray-200'
                                  }`}
                                >
                                  Seat {p.seat}
                                </span>

                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-xs sm:text-sm text-gray-900 truncate">{p.name}</span>
                                    <span className="text-[11px] text-gray-500 font-medium">
                                      ({p.age} yrs, {p.gender === 'female' ? 'Female' : 'Male'})
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-gray-500 block font-mono">
                                    Seat Fare: <strong className="text-gray-900">₹{perSeatAmountFormatted}</strong>
                                  </span>
                                </div>
                              </div>

                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg border shrink-0 ${
                                  isSelected
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-gray-100 text-gray-600 border-gray-200'
                                }`}
                              >
                                {isSelected ? 'Cancel Seat' : 'Keep Confirmed'}
                              </span>
                            </div>

                            {isSelected && (
                              <div className="mt-2.5 pt-2 border-t border-rose-200/70 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-rose-900 gap-0.5">
                                <span className="font-medium text-rose-800">Wallet credit for this seat:</span>
                                <span className="font-mono font-semibold text-rose-950">
                                  ₹{seatRefund75} (75% wallet) · ₹{seatCharge25} (25% cancelled, not refunded)
                                </span>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </article>

              {/* Back to Ticket Confirmation Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-2xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 font-bold text-xs cursor-pointer shadow-2xs"
                >
                  ← Back to E-Ticket
                </button>
                <span className="text-xs text-gray-500">
                  Payment Method: <strong className="text-gray-900">{paymentMode}</strong>
                </span>
              </div>
            </div>

            {/* Right Column (4/12): Policy Countdown, Refund Breakdown & Cancel Action */}
            <div className="lg:col-span-4 space-y-4 mt-6 lg:mt-0 lg:sticky lg:top-24">
              {/* 1. Refund Breakdown Box */}
              <section
                data-testid="refund-breakdown-box"
                className="rounded-2xl border border-gray-200/90 bg-white p-5 space-y-3.5 text-xs shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                      <Wallet size={15} />
                    </span>
                    <strong className="text-gray-950 text-xs sm:text-sm font-black">
                      Refund Breakdown &amp; Wallet Credit
                    </strong>
                  </div>
                </div>

                <div className="flex justify-between items-center text-gray-600 font-medium">
                  <span>Total Amount Paid</span>
                  <strong data-testid="ticket-amount-paid" className="text-gray-950 font-mono font-black text-sm">
                    {refundSplit.totalPaidFormatted}
                  </strong>
                </div>

                <div className="flex justify-between items-center text-gray-900 bg-rose-50/60 p-3 rounded-xl border border-rose-200/80">
                  <div>
                    <strong className="block font-bold text-xs text-rose-950">25% Cancellation Charge (Not Refunded):</strong>
                    <span className="text-[11px] text-rose-700/90 block mt-0.5">Cancelled fee — not refunded to Bank / UPI</span>
                  </div>
                  <strong data-testid="cancellation-charge-amount" className="font-mono text-sm font-black text-rose-700 pl-2">
                    − {refundSplit.cancellationFeeFormatted}
                  </strong>
                </div>

                <div className="flex justify-between items-center text-gray-900 bg-amber-50/60 p-3 rounded-xl border border-amber-200/80">
                  <div>
                    <strong className="block font-bold text-xs text-amber-950">75% Credited to Uday Wallet:</strong>
                    <span className="text-[11px] text-amber-700/80 block mt-0.5">Instant credit for next trip</span>
                  </div>
                  <strong data-testid="refund-wallet-amount" className="font-mono text-sm font-black text-amber-950 pl-2">
                    {refundSplit.walletCreditFormatted}
                  </strong>
                </div>

                <div className="pt-2.5 border-t border-gray-100 flex justify-between items-center text-gray-700">
                  <div>
                    <span className="block text-gray-900 text-xs font-bold">New wallet balance after cancellation:</span>
                    <span className="text-[10px] text-gray-500 font-mono">
                      Current: ₹{(walletBalancePaise / 100).toFixed(2)} + {refundSplit.walletCreditFormatted}
                    </span>
                  </div>
                  <strong data-testid="new-wallet-balance" className="font-mono text-sm text-emerald-700 font-black">
                    ₹{(newWalletBalancePaise / 100).toFixed(2)}
                  </strong>
                </div>

                {/* Primary Action Buttons inside Summary Card */}
                <div className="pt-2 space-y-2">
                  <button
                    type="button"
                    data-testid="confirm-cancellation-button"
                    onClick={handleRequestCancel}
                    disabled={cancelling || timeline?.isClosed || selectedSeatsCount === 0}
                    className={`w-full py-3.5 px-4 rounded-xl font-black text-sm shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      timeline?.isClosed || selectedSeatsCount === 0
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-300'
                        : 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20 active:scale-[0.99]'
                    }`}
                  >
                    {cancelling ? (
                      <>
                        <Loader2 size={16} className="animate-spin" /> {isMr ? 'तिकीट रद्द होत आहे...' : 'Processing Cancellation...'}
                      </>
                    ) : (
                      <span>{confirmButtonText}</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    disabled={cancelling}
                    className="w-full py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-bold text-xs cursor-pointer transition-colors"
                  >
                    {isMr ? 'तिकीट कायम ठेवा (मागे जा)' : 'Keep My Booking (Go Back)'}
                  </button>
                </div>
              </section>

              {/* 2. Cancellation Deadline Box */}
              {timeline && (
                <div
                  data-testid="cancellation-deadline-box"
                  className={`rounded-2xl p-4 sm:p-5 border shadow-xs ${
                    timeline.isClosed || timeline.isUnderOneHourAfterCutoff
                      ? 'border-red-400 bg-red-50/90 text-red-950'
                      : 'border-amber-200/90 bg-amber-50/60 text-amber-950'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        timeline.isClosed || timeline.isUnderOneHourAfterCutoff
                          ? 'bg-red-200 text-red-800'
                          : 'bg-amber-200/80 text-amber-900'
                      }`}
                    >
                      {timeline.isClosed ? <ShieldAlert size={20} /> : <Clock size={20} />}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">
                        Cancellation Policy &amp; Deadline
                      </span>
                      <p className="text-xs font-bold mt-0.5">
                        Allowed until: <span className="underline decoration-amber-400">{timeline.allowedUntilFormatted}</span>
                      </p>
                      <div
                        data-testid="cancellation-countdown"
                        className={`mt-1.5 font-mono text-xs sm:text-sm font-black ${
                          timeline.isClosed ? 'text-red-700' : 'text-gray-950'
                        }`}
                      >
                        {timeline.countdownText}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. Important Notes Card */}
              <div className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-100 text-[#B45309] flex items-center justify-center shrink-0">
                      <Info size={15} />
                    </span>
                    <h2 className="text-sm font-black text-gray-950">Important Notes</h2>
                  </div>
                  <Link href="/policies" className="text-[11px] font-bold text-[#D97706] hover:text-[#B45309]">
                    View Travel Policy →
                  </Link>
                </div>
                <ul className="space-y-1.5 text-xs text-gray-600 list-disc pl-4">
                  <li>Cancellations close 4 hours prior to departure.</li>
                  <li>25% cancellation charge applies (not refunded); 75% credits instantly to Uday Wallet.</li>
                  <li>Cancelled seats are immediately released for other riders.</li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {yesNoDialog}
      </div>
    )
  }

  // Modal Overlay View (opened from /ticket/[ticketNo] or /bookings)
  const content = (
    <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl border border-gray-200/90 overflow-hidden max-w-xl sm:max-w-2xl w-full flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[88dvh] font-jakarta">
      <header className="px-5 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-[#F8B018] text-[#0B0F19] shrink-0">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-xl bg-[#0B0F19] text-[#F8B018] font-black flex items-center justify-center text-xs shadow-xs shrink-0">
            UT
          </span>
          <div>
            <h1 id="cancel-booking-title" className="text-base font-black leading-none">Cancel Booking</h1>
            <p className="text-[11px] text-amber-950/85 font-semibold mt-1">
              Uday Travels Policy &amp; Ticket Details
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-full flex items-center justify-center text-[#0B0F19]/80 hover:text-[#0B0F19] hover:bg-black/10 transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X size={18} />
        </button>
      </header>

      <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
        {loading && (
          <div className="py-20 text-center flex flex-col items-center justify-center">
            <Loader2 size={36} className="animate-spin text-[#F8B018]" />
          </div>
        )}

        {error && !cancelledResult && (
          <div className="p-4 rounded-xl border border-red-300 bg-red-50 text-red-950 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-red-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block font-bold">Cancellation Request Notice</strong>
                <p className="mt-0.5 leading-relaxed">{error}</p>
                {(error.includes('link your phone') || error.includes('sign in')) && (
                  <Link
                    href="/account"
                    className="mt-2 inline-flex items-center gap-1.5 font-bold text-amber-800 hover:text-amber-950 underline"
                  >
                    Go to Account &amp; Link Phone Number &rarr;
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {cancelledResult && (
          <div className="py-6 text-center space-y-4 animate-in fade-in-50 duration-300">
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">Booking Cancelled Successfully</h2>
              <p className="text-xs text-gray-600 mt-1 max-w-sm mx-auto">
                Ticket <strong>{cancelledResult.ticketNo}</strong> has been cancelled. A confirmation has been prepared for SMS &amp; Email.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 text-left text-xs space-y-2">
              <div className="flex justify-between border-b border-emerald-200/60 pb-2">
                <span className="text-gray-600">25% Cancellation Charge (Not Refunded):</span>
                <strong className="text-rose-700 font-mono text-sm">{cancelledResult.cancellationFee || refundSplit.cancellationFeeFormatted}</strong>
              </div>
              <div className="flex justify-between border-b border-emerald-200/60 pb-2">
                <span className="text-gray-600">Credited to Uday Wallet (75%):</span>
                <strong className="text-emerald-800 font-mono text-sm">{cancelledResult.walletCredit}</strong>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-gray-600">Bus &amp; Journey:</span>
                <span className="font-semibold text-gray-900">{cancelledResult.busNumber} · {cancelledResult.dateWithDay}</span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <Link
                href="/account"
                className="w-full py-3.5 bg-[#F8B018] text-[#0B0F19] font-black text-xs rounded-xl hover:bg-[#e09b0b] transition-colors shadow-xs flex items-center justify-center gap-2"
              >
                <Wallet size={16} />
                <span>Go to Wallet</span>
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 bg-gray-100 text-gray-700 font-bold text-xs rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
              >
                Return to Bookings
              </button>
            </div>
          </div>
        )}

        {!loading && ticket && !cancelledResult && (
          <>
            <article
              data-testid="cancellation-ticket-card"
              className="rounded-2xl border border-gray-200/90 bg-white p-4 sm:p-5 shadow-xs space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                <div>
                  <small className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    Ticket No. / PNR (Booking ID)
                  </small>
                  <strong data-testid="ticket-pnr" className="text-base sm:text-lg font-black text-gray-900 font-mono tracking-tight">
                    {ticket.ticketNo}
                  </strong>
                </div>
                <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs">
                  {ticket.status}
                </span>
              </div>

              <div className="bg-gradient-to-b from-amber-500/10 to-amber-500/5 border border-[#F8B018]/30 rounded-2xl p-4 sm:p-5 text-center shadow-2xs">
                <span className="text-[11px] font-bold uppercase tracking-widest text-amber-900 block mb-1">
                  Scheduled Departure Time (IST)
                </span>
                <div
                  data-testid="ticket-departure-time"
                  className="text-4xl sm:text-5xl font-black text-gray-950 font-mono tracking-tight leading-none my-1"
                >
                  {departureTime12h}
                </div>
                <p data-testid="ticket-journey-date" className="text-xs font-bold text-amber-950 mt-2">
                  {dateWithDay}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                <div className="bg-gray-50/70 p-3 rounded-xl border border-gray-100">
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Route</span>
                  <strong className="text-gray-900 text-sm block mt-0.5">
                    {fromCity} → {toCity}
                  </strong>
                  {arrivalTime12h && (
                    <span className="text-gray-500 text-[11px] block mt-0.5">
                      Est. Arrival: <b className="text-gray-800">{arrivalTime12h}</b>
                    </span>
                  )}
                </div>

                <div className="bg-gray-50/70 p-3 rounded-xl border border-gray-100">
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Bus Registration</span>
                  <strong data-testid="ticket-bus-number" className="text-gray-900 text-sm block mt-0.5 font-mono">
                    {busNumber}
                  </strong>
                  <span className="text-gray-500 text-[11px] block mt-0.5 truncate" title={busType}>
                    {ticket.busName || 'Uday Bus'} · {busLayoutLabel}
                  </span>
                </div>
              </div>

              <div className="bg-amber-50/40 rounded-xl p-3 sm:p-3.5 border border-amber-200/60 text-xs flex items-start gap-3">
                <MapPin size={18} className="text-[#D97706] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] uppercase font-bold text-amber-800/90 block">Boarding Point &amp; Reporting</span>
                  <strong className="text-gray-900 text-sm block truncate mt-0.5">
                    {ticket.pickup.name}
                  </strong>
                  <span className="text-gray-600 text-[11px] block mt-1">
                    Reporting Time: <b className="text-gray-900 font-semibold">{ticket.pickup.time || departureTime12h}</b> (Please report 15 mins prior)
                  </span>
                </div>
              </div>

              <div className="text-xs pt-1 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-gray-900">
                    <Users size={16} className="text-[#D97706]" />
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-900">
                      Seats &amp; Passengers ({selectedSeats.length}/{ticket.passengers.length} selected to cancel)
                    </span>
                  </div>
                  {ticket.passengers.length > 1 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={selectAllSeats}
                        className="text-[11px] font-bold px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 transition-colors cursor-pointer shadow-2xs"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={deselectAllSeats}
                        className="text-[11px] font-medium px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 transition-colors cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>

                {ticket.passengers.length > 1 && (
                  <div className="bg-gray-50 rounded-xl px-3.5 py-2.5 border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                    <span className="text-gray-600 font-medium">
                      {selectedSeats.length === ticket.passengers.length
                        ? 'All seats selected for cancellation'
                        : selectedSeats.length === 0
                        ? 'Select at least 1 seat to proceed'
                        : `${selectedSeats.length} of ${ticket.passengers.length} seats selected`}
                    </span>
                    <span className="font-mono font-bold text-gray-900">
                      ₹{perSeatAmountFormatted} / seat × {selectedSeats.length} = ₹{(Number(perSeatAmountFormatted) * selectedSeats.length).toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="space-y-2.5">
                  {ticket.passengers.map((p: any) => {
                    const isSelected = selectedSeats.includes(p.seat)
                    const seatCharge25 = (Number(perSeatAmountFormatted) * 0.25).toFixed(2)
                    const seatRefund75 = (Number(perSeatAmountFormatted) * 0.75).toFixed(2)

                    return (
                      <div
                        key={p.seat}
                        role="checkbox"
                        aria-checked={isSelected}
                        tabIndex={0}
                        onClick={() => toggleSeat(p.seat)}
                        onKeyDown={(e) => {
                          if (e.key === ' ' || e.key === 'Enter') {
                            e.preventDefault()
                            toggleSeat(p.seat)
                          }
                        }}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer select-none ${
                          isSelected
                            ? 'bg-rose-50/50 border-rose-300 shadow-2xs ring-1 ring-rose-200/60'
                            : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                isSelected
                                  ? 'bg-rose-600 border-rose-600 text-white shadow-2xs'
                                  : 'border-gray-300 bg-white'
                              }`}
                            >
                              {isSelected && <Check size={13} strokeWidth={3} />}
                            </div>

                            <span
                              className={`w-8 h-8 rounded-xl font-mono font-black text-xs flex items-center justify-center shrink-0 shadow-2xs ${
                                isSelected
                                  ? 'bg-rose-600 text-white border border-rose-600'
                                  : 'bg-gray-100 text-gray-800 border border-gray-200'
                              }`}
                            >
                              {p.seat}
                            </span>

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-xs sm:text-sm text-gray-900 truncate">{p.name}</span>
                                <span className="text-[11px] text-gray-500 font-medium">
                                  ({p.age} yrs, {p.gender === 'female' ? 'Female' : 'Male'})
                                </span>
                              </div>
                              <span className="text-[11px] text-gray-500 block font-mono mt-0.5">
                                Seat Fare: <strong className="text-gray-900 font-bold">₹{perSeatAmountFormatted}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg border block text-center transition-all ${
                                isSelected
                                  ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                                  : 'bg-gray-100 text-gray-600 border-gray-200'
                              }`}
                            >
                              {isSelected ? (isMr ? 'ही सीट रद्द करा' : 'Cancel Seat') : (isMr ? 'कायम ठेवा' : 'Keep Confirmed')}
                            </span>
                          </div>
                        </div>

                        {isSelected && (
                          <div className="mt-2.5 pt-2.5 border-t border-rose-200/70 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-rose-900/90 gap-0.5">
                            <span className="font-medium text-rose-800">
                              {isMr ? 'या सीटसाठी वॉलेट परतावा:' : 'Wallet credit for this seat:'}
                            </span>
                            <span className="font-mono font-semibold text-rose-950">
                              {isMr
                                ? `₹${seatRefund75} (७५% वॉलेट) · ₹${seatCharge25} (२५% रद्द शुल्क)`
                                : `₹${seatRefund75} (75% wallet) · ₹${seatCharge25} (25% cancelled, not refunded)`}
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Payment Method</span>
                  <span className="font-semibold text-gray-800">{paymentMode}</span>
                </div>
                <div className="text-right">
                  <span className="text-gray-400 block text-[10px] uppercase font-bold">Total Amount Paid</span>
                  <strong data-testid="ticket-amount-paid" className="text-base sm:text-lg font-black text-gray-950 font-mono">
                    {refundSplit.totalPaidFormatted}
                  </strong>
                </div>
              </div>
            </article>

            {timeline && (
              <div
                data-testid="cancellation-deadline-box"
                className={`rounded-2xl p-4 sm:p-5 border shadow-xs transition-colors ${
                  timeline.isClosed || timeline.isUnderOneHourAfterCutoff
                    ? 'border-red-400 bg-red-50/90 text-red-950'
                    : 'border-amber-200/90 bg-amber-50/60 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                      timeline.isClosed || timeline.isUnderOneHourAfterCutoff
                        ? 'bg-red-200 text-red-800'
                        : 'bg-amber-200/80 text-amber-900'
                    }`}
                  >
                    {timeline.isClosed ? <ShieldAlert size={22} /> : <Clock size={22} />}
                  </div>

                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider block opacity-75">
                      Cancellation Policy &amp; Deadline
                    </span>

                    <p className="text-xs sm:text-sm font-bold mt-0.5">
                      Cancellation allowed until: <span className="underline decoration-amber-400 decoration-2">{timeline.allowedUntilFormatted}</span>
                    </p>

                    <div
                      data-testid="cancellation-countdown"
                      className={`mt-2 font-mono text-sm sm:text-base font-black tracking-tight flex items-center gap-1.5 ${
                        timeline.isClosed ? 'text-red-700' : 'text-gray-950'
                      }`}
                    >
                      {timeline.countdownText}
                    </div>

                    {timeline.isClosed && (
                      <p className="text-[11px] text-red-700 mt-1 leading-normal font-medium">
                        The cutoff window (4 hours prior to scheduled departure) has ended. Cancellations cannot be processed.
                      </p>
                    )}

                    {!timeline.isClosed && timeline.isUnderOneHourAfterCutoff && (
                      <p className="text-[11px] text-red-700 mt-1 leading-normal font-semibold">
                        Warning: Less than 1 hour remains before the cancellation window closes.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <section
              data-testid="refund-breakdown-box"
              className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 space-y-3.5 text-xs shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2">
                  <Wallet size={18} className="text-[#D97706]" />
                  <strong className="text-gray-900 text-xs sm:text-sm uppercase tracking-wide font-extrabold">
                    {isMr ? 'परतावा आणि वॉलेट जमा तपशील' : 'Refund Breakdown & Wallet Credit'}
                  </strong>
                </div>
                {ticket.passengers.length > 1 && (
                  <span className="text-[11px] font-mono font-bold text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-lg shadow-2xs">
                    {isMr ? `${ticket.passengers.length} पैकी ${selectedSeatsCount} सीट` : `${selectedSeatsCount} of ${ticket.passengers.length} seat(s)`}
                  </span>
                )}
              </div>

              <div className="flex justify-between items-center text-gray-600 font-medium">
                <div>
                  <span className="block text-gray-700 font-semibold">{isMr ? 'एकूण भरलेली रक्कम:' : 'Total Amount Paid:'}</span>
                  {ticket.passengers.length > 1 && selectedSeatsCount !== totalSeatsCount && (
                    <span className="text-[10px] text-gray-400 block font-normal">
                      {isMr ? `निवडलेल्या ${selectedSeatsCount} सीटसाठी रक्कम` : `Prorated for ${selectedSeatsCount} selected seat${selectedSeatsCount === 1 ? '' : 's'}`}
                    </span>
                  )}
                </div>
                <strong className="text-gray-950 font-mono font-bold text-sm">
                  {refundSplit.totalPaidFormatted}
                </strong>
              </div>

              <div className="flex justify-between items-center text-gray-900 bg-rose-50/50 p-3 sm:p-3.5 rounded-xl border border-rose-200/80 shadow-2xs">
                <div>
                  <strong className="block font-bold text-xs text-rose-950">
                    {isMr ? '२५% रद्द शुल्क (परत मिळणार नाही):' : '25% Cancellation Charge (Not Refunded):'}
                  </strong>
                  <span className="text-[11px] text-rose-700/90 block mt-0.5">
                    {isMr ? 'रद्द शुल्क — बँक किंवा UPI खात्यात परत येत नाही' : 'Cancelled fee — not refunded to Bank / UPI'}
                  </span>
                </div>
                <strong data-testid="cancellation-charge-amount" className="font-mono text-sm sm:text-base font-black text-rose-700 self-center pl-3">
                  − {refundSplit.cancellationFeeFormatted}
                </strong>
              </div>

              <div className="flex justify-between items-center text-gray-900 bg-amber-50/50 p-3 sm:p-3.5 rounded-xl border border-amber-200/80 shadow-2xs">
                <div>
                  <strong className="block font-bold text-xs text-amber-950">
                    {isMr ? '७५% रक्कम उदय वॉलेटमध्ये जमा:' : '75% Credited to Uday Wallet:'}
                  </strong>
                  <span className="text-[11px] text-amber-700/80 block mt-0.5">
                    {isMr ? 'पुढील प्रवासासाठी लगेच वापरता येईल' : 'Instant store credit for your next journey'}
                  </span>
                </div>
                <strong data-testid="refund-wallet-amount" className="font-mono text-sm sm:text-base font-black text-amber-950 self-center pl-3">
                  {refundSplit.walletCreditFormatted}
                </strong>
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-between items-center text-gray-700">
                <div>
                  <span className="block text-gray-900 text-xs font-bold">
                    {isMr ? 'रद्द केल्यानंतर नवीन वॉलेट शिल्लक:' : 'New wallet balance after cancellation:'}
                  </span>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {isMr
                      ? `सध्याची: ₹${(walletBalancePaise / 100).toFixed(2)} + जमा: ${refundSplit.walletCreditFormatted}`
                      : `Current: ₹${(walletBalancePaise / 100).toFixed(2)} + Credit: ${refundSplit.walletCreditFormatted}`}
                  </span>
                </div>
                <strong data-testid="new-wallet-balance" className="font-mono text-sm sm:text-base text-emerald-700 font-black">
                  ₹{(newWalletBalancePaise / 100).toFixed(2)}
                </strong>
              </div>
            </section>
          </>
        )}
      </div>

      {!loading && ticket && !cancelledResult && (
        <footer className="p-4 sm:p-5 border-t border-gray-100 bg-gray-50/80 shrink-0 space-y-2">
          <button
            type="button"
            data-testid="confirm-cancellation-button"
            onClick={handleRequestCancel}
            disabled={cancelling || timeline?.isClosed || selectedSeatsCount === 0}
            className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm leading-snug tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
              timeline?.isClosed || selectedSeatsCount === 0
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed border border-gray-300'
                : 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-600/20 active:scale-[0.99]'
            }`}
          >
            {cancelling ? (
              <>
                <Loader2 size={16} className="animate-spin" /> {isMr ? 'तिकीट रद्द होत आहे...' : 'Processing Cancellation...'}
              </>
            ) : (
              <span>{isMr ? `रद्द करणे पक्के करा (${refundSplit.walletCreditFormatted} वॉलेटमध्ये)` : confirmButtonText}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            disabled={cancelling}
            className="w-full py-2 text-center text-xs text-gray-500 hover:text-gray-800 font-semibold cursor-pointer"
          >
            {isMr ? 'तिकीट कायम ठेवा (मागे जा)' : 'Keep My Booking (Go Back)'}
          </button>
        </footer>
      )}
    </div>
  )

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-booking-title"
        className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      >
        {content}
      </div>
      {yesNoDialog}
    </>
  )
}
export default CancellationModal
