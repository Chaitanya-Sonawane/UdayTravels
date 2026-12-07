import {
  DEFAULT_HIRE_RATES,
  HIRE_ESTIMATE_DISCLAIMER,
  buildPairKey,
  diffDaysBetweenDates,
  getDatesInRange,
  type HireBusSeater,
  type HireDistanceDoc,
  type HireRateDoc,
} from './constants'
import type { HireEstimateResult, HireTripType } from './schema'

export interface EstimateInput {
  pickupLocation: string
  dropLocation: string
  tripType: HireTripType
  startDate: string
  returnDate?: string | null
  busType: HireBusSeater
  ac: boolean
  rates?: HireRateDoc
  distanceDoc?: HireDistanceDoc | null
}

/**
 * Pure hire fare estimator implementing:
 * estimate = max(totalKm, minKmPerDay * days) * rate + driverAllowance * days + nightHalt * nights
 */
export function calculateHireEstimate(input: EstimateInput): HireEstimateResult {
  const rates = input.rates || DEFAULT_HIRE_RATES
  const endDate = input.tripType === 'roundTrip' && input.returnDate ? input.returnDate : input.startDate
  const dates = getDatesInRange(input.startDate, endDate)
  const days = Math.max(1, dates.length || 1)
  const nights = Math.max(0, days - 1)
  const ratePerKm = Number(rates.perKmRate[input.busType] || 0) + (input.ac ? Number(rates.acExtraPerKm || 0) : 0)
  const driverAllowanceTotal = Number(rates.driverAllowancePerDay || 0) * days
  const nightHaltTotal = Number(rates.nightHaltCharge || 0) * nights

  // Local trips use minKmPerDay * days even without city-to-city distance table
  if (input.tripType === 'local') {
    const chargeableKm = Number(rates.minKmPerDay || 250) * days
    const amount = Math.round(chargeableKm * ratePerKm + driverAllowanceTotal + nightHaltTotal)
    const suggestedAdvance = Math.round((amount * Number(rates.advancePercent || 0)) / 100)
    return {
      available: true,
      amount,
      label: `INR ${amount.toLocaleString('en-IN')}`,
      disclaimer: HIRE_ESTIMATE_DISCLAIMER,
      pairKey: null,
      distanceKm: null,
      totalKm: chargeableKm,
      chargeableKm,
      days,
      nights,
      ratePerKm,
      driverAllowanceTotal,
      nightHaltTotal,
      suggestedAdvance,
    }
  }

  const pairKey = buildPairKey(input.pickupLocation, input.dropLocation)
  const distanceKm = input.distanceDoc?.km ? Number(input.distanceDoc.km) : null

  if (!distanceKm || distanceKm <= 0) {
    return {
      available: false,
      amount: null,
      label: 'Quote on request',
      disclaimer: HIRE_ESTIMATE_DISCLAIMER,
      pairKey: pairKey || null,
      distanceKm: null,
      totalKm: null,
      chargeableKm: null,
      days,
      nights,
      ratePerKm,
      driverAllowanceTotal,
      nightHaltTotal,
      suggestedAdvance: null,
    }
  }

  const totalKm = input.tripType === 'roundTrip' ? distanceKm * 2 : distanceKm
  const chargeableKm = Math.max(totalKm, Number(rates.minKmPerDay || 250) * days)
  const amount = Math.round(chargeableKm * ratePerKm + driverAllowanceTotal + nightHaltTotal)
  const suggestedAdvance = Math.round((amount * Number(rates.advancePercent || 0)) / 100)

  return {
    available: true,
    amount,
    label: `INR ${amount.toLocaleString('en-IN')}`,
    disclaimer: HIRE_ESTIMATE_DISCLAIMER,
    pairKey,
    distanceKm,
    totalKm,
    chargeableKm,
    days,
    nights,
    ratePerKm,
    driverAllowanceTotal,
    nightHaltTotal,
    suggestedAdvance,
  }
}

export function calculateRefundSuggestion(params: {
  startDate: string
  cancelDate: string
  paidAmount: number
  rates?: HireRateDoc
}): { daysBefore: number; refundPercent: number; refundAmount: number } {
  const paid = Math.max(0, Number(params.paidAmount || 0))
  const daysBefore = Math.max(0, diffDaysBetweenDates(params.startDate, params.cancelDate))
  const tiers = [...(params.rates?.refundPercentByDaysBefore || DEFAULT_HIRE_RATES.refundPercentByDaysBefore)].sort(
    (a, b) => b.days - a.days
  )
  const matched = tiers.find((t) => daysBefore >= t.days) || { days: 0, percent: 0 }
  const refundPercent = Number(matched.percent || 0)
  const refundAmount = Math.round((paid * refundPercent) / 100)
  return { daysBefore, refundPercent, refundAmount }
}
