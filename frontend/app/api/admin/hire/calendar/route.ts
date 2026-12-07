export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/admin-guard'
import { HireRepository } from '@/lib/hire/hire.repo'
import { todayIST } from '@/lib/time/ist'
import { handleHireApiError } from '@/lib/hire/api-error'

export async function GET(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

  try {
    const { searchParams } = new URL(req.url)
    const month = searchParams.get('month') || todayIST().slice(0, 7)
    const calendar = await HireRepository.getCalendarMonth(month)
    return NextResponse.json(calendar)
  } catch (err) {
    return handleHireApiError(err, 'AdminHireCalendarGET')
  }
}

export async function POST(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

  try {
    const body = await req.json()
    const block = await HireRepository.addManualBlock({
      busId: String(body.busId || ''),
      date: String(body.date || ''),
      reason: String(body.reason || ''),
      adminBy: guard.adminId || 'admin',
    })
    return NextResponse.json({ block }, { status: 201 })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireCalendarPOST')
  }
}

export async function DELETE(req: Request) {
  const guard = await requireAdmin(req)
  if (!guard.success) return guard.response

  try {
    const { searchParams } = new URL(req.url)
    const blockId = searchParams.get('blockId') || ''
    if (!blockId) {
      return NextResponse.json(
        { error: { code: 'INVALID_REQUEST', message: 'blockId query param required' } },
        { status: 400 }
      )
    }
    await HireRepository.removeManualBlock(blockId)
    return NextResponse.json({ success: true })
  } catch (err) {
    return handleHireApiError(err, 'AdminHireCalendarDELETE')
  }
}
