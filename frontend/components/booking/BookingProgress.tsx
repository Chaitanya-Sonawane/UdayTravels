import React from 'react'

const BOOKING_STEPS = ['Bus', 'Passengers', 'Seats', 'Review', 'Payment'] as const

interface BookingProgressProps {
  /** 0-based active step index (0=Bus, 1=Passengers, 2=Seats, 3=Review, 4=Payment) */
  currentStep: number
}

/**
 * Shared 5-step booking progress bar with responsive spacing and step connectors.
 */
export function BookingProgress({ currentStep }: BookingProgressProps) {
  return (
    <nav className="booking-progress" aria-label="Booking progress">
      <div className="booking-progress-track">
        {BOOKING_STEPS.map((step, index) => {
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
