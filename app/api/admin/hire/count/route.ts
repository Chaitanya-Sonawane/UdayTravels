export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export const GET = withApiGateway(
  {
    name: 'admin.hire.count',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_count', max: 120, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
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
)
