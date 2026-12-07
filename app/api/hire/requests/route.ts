export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { HireRepository } from '@/lib/hire/hire.repo'
import { handleHireApiError } from '@/lib/hire/api-error'

export const GET = withApiGateway(
  {
    name: 'hire.requests.lookup',
    auth: 'PUBLIC_SCOPED',
    rateLimit: { bucket: 'hire_lookup', max: 30, windowMs: 5 * 60_000, keyBy: 'ip' },
  },
  async ({ req }) => {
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
)

export const POST = withApiGateway(
  {
    name: 'hire.requests.create',
    auth: 'PUBLIC_WRITE',
    rateLimit: { bucket: 'hire_create', max: 12, windowMs: 15 * 60_000, keyBy: 'ip' },
    maxBodyBytes: 32 * 1024,
    auditAction: 'HIRE_REQUEST_SUBMITTED',
  },
  async ({ req }) => {
    try {
      const body = await req.json()
      const created = await HireRepository.createRequest(body)
      return NextResponse.json({ request: created }, { status: 201 })
    } catch (err) {
      return handleHireApiError(err, 'HireRequestCreatePOST')
    }
  }
)
