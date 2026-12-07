export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/admin-guard'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export async function POST(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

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
