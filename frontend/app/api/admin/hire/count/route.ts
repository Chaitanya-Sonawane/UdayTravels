export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/admin-guard'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export async function GET(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

  try {
    const { searchParams } = new URL(req.url)
    const withStats = searchParams.get('withStats') === '1'
    const refresh = searchParams.get('refresh') === '1'

    if (withStats) {
      const stats = await HireRepository.getDashboardStats(refresh)
      return NextResponse.json({
        requestedCount: stats.requestedCount,
        stats,
      })
    }

    const requestedCount = await HireRepository.getRequestedBadgeCount()
    return NextResponse.json({ requestedCount })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireCountGET')
  }
}
