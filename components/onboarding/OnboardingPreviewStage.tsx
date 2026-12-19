'use client'

import React, { useState } from 'react'
import { CreditCard, Lock, MapPin, Sparkles, Wallet } from 'lucide-react'
import { ThemedDropdown } from '@/components/ui/ThemedDropdown'
import { BUS_TEMPLATES } from '@/lib/domain/seats/bus-templates'

export interface OnboardingPreviewStageProps {
  stepId: 'pickup-drop' | 'seat-selection' | 'payment'
}

const DEMO_PICKUP_OPTIONS = [
  { value: 'office', label: 'Office (Gulmohar Road)', subLabel: '05:30 AM' },
  { value: 'ekveera', label: 'Ekveera Chowk', subLabel: '05:35 AM' },
  { value: 'premdan', label: 'Premdan Chowk', subLabel: '05:45 AM' },
  { value: 'delhi-gate', label: 'Delhi Gate', subLabel: '05:55 AM' },
  { value: 'nepti-naka', label: 'Nepti Naka Chowk', subLabel: '06:05 AM' },
]

const DEMO_DROP_OPTIONS = [
  { value: 'wagholi', label: 'Wagholi' },
  { value: 'kharadi', label: 'Kharadi Byepass' },
  { value: 'yerwada', label: 'Yerwada' },
  { value: 'sangamwadi', label: 'Sangamwadi' },
  { value: 'wakadewadi', label: 'Wakadewadi' },
]

/**
 * Safe read-only interactive component previews used during Steps 3–5 when
 * unauthenticated visitors view the guided tour without hitting auth-gated APIs.
 */
export function OnboardingPreviewStage({ stepId }: OnboardingPreviewStageProps) {
  const [pickupId, setPickupId] = useState('office')
  const [dropId, setDropId] = useState('wakadewadi')
  const [selectedSeat, setSelectedSeat] = useState<string>('A1')
  const [useWalletPreview, setUseWalletPreview] = useState(false)

  if (stepId === 'pickup-drop') {
    return (
      <div className="w-full max-w-[460px] mx-auto font-jakarta">
        <section
          data-tour="pickup-drop"
          className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xl text-slate-900"
        >
          <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center">
                <MapPin size={16} />
              </div>
              <h2 className="text-sm font-bold text-slate-900">Choose your stops</h2>
            </div>
            <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200/80 px-2 py-0.5 rounded-full">
              Ahilyanagar → Pune
            </span>
          </div>

          <div className="space-y-3.5">
            <ThemedDropdown
              id="tour-pickup-select"
              label="Pick-up point (Ahilyanagar)"
              placeholder="Select pickup point"
              value={pickupId}
              options={DEMO_PICKUP_OPTIONS}
              onChange={setPickupId}
            />
            <ThemedDropdown
              id="tour-drop-select"
              label="Drop point (Pune)"
              placeholder="Select drop point"
              value={dropId}
              options={DEMO_DROP_OPTIONS}
              onChange={setDropId}
            />
          </div>
        </section>
      </div>
    )
  }

  if (stepId === 'seat-selection') {
    const template = BUS_TEMPLATES.BUS_55
    const previewRows = [
      ...(template.frontRow ? [{ rowLabel: 'FR', ...template.frontRow }] : []),
      ...template.rows.slice(0, 3),
    ]
    const bookedSeats = new Set(['1', 'B3', 'B4'])
    const ladiesReserved = new Set(['B5'])

    return (
      <div className="w-full max-w-[440px] mx-auto font-jakarta">
        <div
          data-tour="seat-selection"
          className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4 shadow-xl text-slate-900 space-y-3"
        >
          {/* Real Seat Suggestion Card */}
          <aside className="p-3 bg-gradient-to-br from-amber-50 via-amber-50/90 to-orange-50/80 border-2 border-[#F8B018]/60 rounded-xl shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#F8B018]/25 border border-[#F8B018]/50 flex items-center justify-center text-amber-900 shrink-0">
                  <Sparkles size={14} className="text-[#B45309]" />
                </span>
                <strong className="text-xs font-extrabold text-amber-950 truncate">
                  Recommended Seating Option
                </strong>
              </div>
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-950 bg-[#F8B018] px-2 py-0.5 rounded-full shrink-0">
                Top Pick
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 bg-amber-100/70 border border-amber-300/90 rounded-lg px-3 py-2">
              <div>
                <strong className="text-xs sm:text-sm font-black text-amber-950 block">
                  Seat A1
                </strong>
                <span className="text-[10px] font-medium text-amber-900/80">
                  Fresh front window zone
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSeat('A1')}
                className="py-1.5 px-3 text-[11px] font-black rounded-lg bg-gradient-to-r from-amber-500 via-[#F8B018] to-orange-500 text-gray-950 border border-amber-300 cursor-pointer shrink-0"
              >
                Use suggestion (A1)
              </button>
            </div>
          </aside>

          {/* Real Seat Layout Grid Preview */}
          <div
            className="flow-bus-shell flow-seat-map !p-2.5 sm:!p-3 !rounded-xl border border-slate-200 bg-slate-50/70 !overflow-visible"
            style={
              {
                '--seat-w': 'clamp(33px, 9.2vw, 44px)',
                '--seat-h': '32px',
                '--seat-gap': '5px',
                '--row-gap': '7px',
                '--aisle-size': '20px',
                '--left-bench': 'calc(2 * var(--seat-w) + var(--seat-gap))',
                '--right-bench': 'calc(3 * var(--seat-w) + 2 * var(--seat-gap))',
              } as React.CSSProperties
            }
          >
            <div className="flow-bus-front-header !mb-1.5 !text-[10px]">
              <span>Entrance</span>
              <strong>Front</strong>
              <span>Driver</span>
            </div>
            <div className="flow-seat-rows space-y-1.5">
              {previewRows.map((row) => (
                <div className="flow-seat-row" key={row.rowLabel}>
                  <div className="flow-seat-col-left">
                    {row.leftSeats.map((seatId) => {
                      const isBooked = bookedSeats.has(seatId)
                      const isSel = selectedSeat === seatId
                      return (
                        <button
                          key={seatId}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setSelectedSeat(seatId)}
                          className={`flow-seat !text-[11px] ${
                            isSel
                              ? 'is-selected'
                              : isBooked
                              ? 'taken booked is-booked'
                              : seatId === 'A1'
                              ? 'available suggested'
                              : 'available'
                          }`}
                        >
                          {seatId}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flow-seat-aisle !text-[10px]">{row.rowLabel}</div>
                  <div className="flow-seat-col-right">
                    {row.rightSeats.map((seatId) => {
                      const isBooked = bookedSeats.has(seatId)
                      const isLadies = ladiesReserved.has(seatId)
                      const isSel = selectedSeat === seatId
                      return (
                        <button
                          key={seatId}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setSelectedSeat(seatId)}
                          className={`flow-seat !text-[11px] ${
                            isSel
                              ? 'is-selected'
                              : isBooked
                              ? 'taken booked is-booked'
                              : isLadies
                              ? 'ladies-reserved'
                              : 'available'
                          }`}
                        >
                          {seatId}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Step 5: Payment Section & Payment Button preview
  return (
    <div className="w-full max-w-[440px] mx-auto font-jakarta">
      <div
        data-tour="payment-section"
        className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xl text-slate-900 space-y-3.5"
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 text-xs">
          <div>
            <span className="font-bold text-slate-900 block">Ahilyanagar → Pune · Seat A1</span>
            <span className="text-slate-500">Office · 05:30 AM → Wakadewadi</span>
          </div>
          <span className="font-black font-mono text-base text-slate-950">₹200</span>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <CreditCard size={14} className="text-amber-600" />
            <span>CHOOSE PAYMENT METHOD</span>
          </div>

          <button
            type="button"
            onClick={() => setUseWalletPreview(false)}
            className={`w-full text-left p-3 rounded-xl border-2 transition-all cursor-pointer flex items-center justify-between ${
              !useWalletPreview
                ? 'border-[#F8B018] bg-white shadow-2xs'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-4 h-4 rounded-full block ${
                  !useWalletPreview
                    ? 'border-4 border-[#F8B018] bg-[#F8B018]'
                    : 'border-2 border-slate-300 bg-white'
                }`}
              />
              <div>
                <span className="text-xs sm:text-sm font-bold text-slate-900 block">
                  Razorpay Secure
                </span>
                <span className="text-[11px] text-slate-500 block">UPI / Cards / NetBanking</span>
              </div>
            </div>
            <span className="font-black font-mono text-sm text-slate-900">₹200</span>
          </button>

          <button
            type="button"
            onClick={() => setUseWalletPreview(true)}
            className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
              useWalletPreview
                ? 'border-[#F8B018] bg-amber-50/40'
                : 'border-slate-200 bg-slate-50/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Wallet size={16} className="text-purple-700" />
              <span className="text-xs font-bold text-slate-800">Uday Travels Wallet</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">₹0.00</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {}}
          className="w-full py-3.5 px-5 rounded-xl bg-[#F8B018] text-[#0B0F19] font-black text-sm flex items-center justify-center gap-2 shadow-md border border-amber-300 cursor-default"
        >
          <Lock size={15} className="text-[#0B0F19] stroke-[2.5]" />
          <span>Proceed to Pay ₹200</span>
        </button>
      </div>
    </div>
  )
}
