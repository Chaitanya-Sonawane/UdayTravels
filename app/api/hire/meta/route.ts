export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HIRE_FLEET_BUSES, DEFAULT_HIRE_DRIVERS } from '@/lib/hire/constants'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export const GET = withApiGateway(
  {
    name: 'hire.meta',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'hire_meta', max: 120, windowMs: 60_000, keyBy: 'ip' },
  },
  async () => {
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
)
