export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export const GET = withApiGateway(
  {
    name: 'admin.hire.rates.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_rates', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async () => {
    try {
      const [rates, distances] = await Promise.all([
        HireRepository.getRates(),
        HireRepository.listDistances(),
      ])
      return NextResponse.json({ rates, distances })
    } catch (err) {
      return handleHireApiError(err, 'AdminHireRatesGET')
    }
  }
)

export const PUT = withApiGateway(
  {
    name: 'admin.hire.rates.update',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_rates_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_RATES_UPDATED',
  },
  async ({ req, ctx }) => {
    try {
      const body = await req.json()
      const rates = await HireRepository.updateRates(body, ctx.adminId || 'admin')
      return NextResponse.json({ rates })
    } catch (err) {
      return handleHireApiError(err, 'AdminHireRatesPUT')
    }
  }
)

export const POST = withApiGateway(
  {
    name: 'admin.hire.rates.distanceUpsert',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_rates_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_DISTANCE_UPSERT',
  },
  async ({ req, ctx }) => {
    try {
      const body = await req.json()
      const distance = await HireRepository.upsertDistance(body, ctx.adminId || 'admin')
      return NextResponse.json({ distance })
    } catch (err) {
      return handleHireApiError(err, 'AdminHireDistancesPOST')
    }
  }
)

export const DELETE = withApiGateway(
  {
    name: 'admin.hire.rates.distanceDelete',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_rates_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_DISTANCE_DELETE',
  },
  async ({ req }) => {
    try {
      const { searchParams } = new URL(req.url)
      const pairKey = searchParams.get('pairKey') || ''
      if (!pairKey) {
        return NextResponse.json(
          { error: { code: 'INVALID_REQUEST', message: 'pairKey query param required' } },
          { status: 400 }
        )
      }
      await HireRepository.deleteDistance(pairKey)
      return NextResponse.json({ success: true })
    } catch (err) {
      return handleHireApiError(err, 'AdminHireDistancesDELETE')
    }
  }
)
