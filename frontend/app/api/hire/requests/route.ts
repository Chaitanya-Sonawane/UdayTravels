export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'
import { checkRateLimit, getClientIp } from '@/lib/server/rate-limit'

export async function GET(req: Request) {
  const ip = getClientIp(req)
  const limit = checkRateLimit({ key: `hire_lookup:${ip}`, max: 30, windowMs: 5 * 60 * 1000 })
  if (!limit.allowed) return limit.response

  try {
    const { searchParams } = new URL(req.url)
    const requestId = searchParams.get('requestId') || ''
    const mobile = searchParams.get('mobile') || ''
    if (!requestId || !mobile) {
      return NextResponse.json(
        { error: { code: 'INVALID_QUERY', message: 'requestId and 10-digit mobile are required' } },
        { status: 400 }
      )
    }

    const request = await HireRepository.lookupCustomerRequest(requestId, mobile)
    if (!request) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'No matching hire request found for this ID and mobile' } },
        { status: 404 }
      )
    }
    return NextResponse.json({ request })
  } catch (err) {
    return handleHireApiError(err, 'HireRequestLookupGET')
  }
}

export async function POST(req: Request) {
  const ip = getClientIp(req)
  const limit = checkRateLimit({ key: `hire_create:${ip}`, max: 12, windowMs: 15 * 60 * 1000 })
  if (!limit.allowed) return limit.response

  try {
    const body = await req.json()
    const created = await HireRepository.createRequest(body)
    return NextResponse.json({ request: created }, { status: 201 })
  } catch (err) {
    return handleHireApiError(err, 'HireRequestCreatePOST')
  }
}
