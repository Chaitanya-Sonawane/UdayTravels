export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/admin-guard'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export async function GET(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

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

export async function PUT(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

  try {
    const body = await req.json()
    const rates = await HireRepository.updateRates(body, guard.adminId || 'admin')
    return NextResponse.json({ rates })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireRatesPUT')
  }
}

export async function POST(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

  try {
    const body = await req.json()
    const distance = await HireRepository.upsertDistance(body, guard.adminId || 'admin')
    return NextResponse.json({ distance })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireDistancesPOST')
  }
}

export async function DELETE(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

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
