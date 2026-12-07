export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository } from '@/lib/hire/hire.repo'
import { todayIST } from '@/lib/time/ist'
import { handleHireApiError } from '@/lib/hire/api-error'

export const GET = withApiGateway(
  {
    name: 'admin.hire.calendar.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_calendar', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    try {
      const { searchParams } = new URL(req.url)
      const month = searchParams.get('month') || todayIST().slice(0, 7)
      const calendar = await HireRepository.getCalendarMonth(month)
      return NextResponse.json(calendar)
    } catch (err) {
      return handleHireApiError(err, 'AdminHireCalendarGET')
    }
  }
)

export const POST = withApiGateway(
  {
    name: 'admin.hire.calendar.block',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_calendar_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_CALENDAR_BLOCK',
  },
  async ({ req, ctx }) => {
    try {
      const body = await req.json()
      const block = await HireRepository.addManualBlock({
        busId: String(body.busId || ''),
        date: String(body.date || ''),
        reason: String(body.reason || ''),
        adminBy: ctx.adminId || 'admin',
      })
      return NextResponse.json({ block }, { status: 201 })
    } catch (err) {
      return handleHireApiError(err, 'AdminHireCalendarPOST')
    }
  }
)

export const DELETE = withApiGateway(
  {
    name: 'admin.hire.calendar.unblock',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_hire_calendar_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_HIRE_CALENDAR_UNBLOCK',
  },
  async ({ req }) => {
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
)
