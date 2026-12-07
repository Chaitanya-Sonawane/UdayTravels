export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { HIRE_FLEET_BUSES, DEFAULT_HIRE_DRIVERS } from '@/lib/hire/constants'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export async function GET() {
  try {
    const [rates, distances] = await Promise.all([
      HireRepository.getRates(),
      HireRepository.listDistances(),
    ])
    return NextResponse.json({
      fleet: HIRE_FLEET_BUSES,
      drivers: DEFAULT_HIRE_DRIVERS,
      rates,
      distances,
    })
  } catch (err) {
    return handleHireApiError(err, 'HireMetaGET')
  }
}
