'use client'

import React from 'react'
import { useUserLanguage } from '@/lib/i18n/user-language'

const BOOKING_STEPS = ['Bus', 'Passengers', 'Seats', 'Review', 'Payment'] as const
const BOOKING_STEPS_MR = ['बस', 'प्रवासी', 'सीट', 'तपासणी', 'पेमेंट'] as const

interface BookingProgressProps {
  /** 0-based active step index (0=Bus, 1=Passengers, 2=Seats, 3=Review, 4=Payment) */
  currentStep: number
}

/**
 * Shared 5-step booking progress bar with responsive spacing and step connectors.
 */
export function BookingProgress({ currentStep }: BookingProgressProps) {
  const { isMr } = useUserLanguage()
  const labels = isMr ? BOOKING_STEPS_MR : BOOKING_STEPS

  return (
    <nav className="booking-progress" aria-label={isMr ? 'तिकीट बुकिंग टप्पे' : 'Booking progress'}>
      <div className="booking-progress-track">
        {labels.map((step, index) => {
          const isCompleted = index < currentStep
          const isCurrent = index === currentStep
          const isReached = index <= currentStep

          return (
            <React.Fragment key={step}>
              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={`booking-step ${isReached ? 'active' : ''} ${
                  isCurrent ? 'current' : isCompleted ? 'completed' : 'upcoming'
                }`}
              >
                <b>{index + 1}</b>
                <span className="booking-step-label">{step}</span>
              </span>
              {index < BOOKING_STEPS.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`booking-step-line ${index < currentStep ? 'filled' : ''}`}
                />
              )}
            </React.Fragment>
          )
        })}
      </div>
    </nav>
  )
}
