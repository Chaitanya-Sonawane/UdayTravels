export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export const POST = withApiGateway(
  {
    name: 'admin.hire.cleanup',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_cleanup', max: 10, windowMs: 10 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_CLEANUP',
  },
  async () => {
    try {
      const result = await HireRepository.runRetentionCleanup()
      return NextResponse.json({
        success: true,
        ...result,
      })
    } catch (err) {
      return handleHireApiError(err, 'AdminHireCleanupPOST')
    }
  }
)
