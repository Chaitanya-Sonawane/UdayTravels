export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository, type HireStatusFilter } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

const VALID_TABS: HireStatusFilter[] = [
  'requested',
  'quoted',
  'confirmed',
  'assigned',
  'completed',
  'rejected_cancelled',
]

export const GET = withApiGateway(
  {
    name: 'admin.hire.requests.list',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_requests', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    try {
      const { searchParams } = new URL(req.url)
      const rawTab = (searchParams.get('status') || 'requested') as HireStatusFilter
      const statusTab = VALID_TABS.includes(rawTab) ? rawTab : 'requested'
      const cursorId = searchParams.get('cursor') || null
      const search = searchParams.get('search') || null
      const limit = Math.min(20, Math.max(1, Number(searchParams.get('limit') || 20)))

      const result = await HireRepository.listRequests({
        statusTab,
        cursorId,
        limit,
        search,
      })

      return NextResponse.json(result)
    } catch (err) {
      return handleHireApiError(err, 'AdminHireRequestsGET')
    }
  }
)
