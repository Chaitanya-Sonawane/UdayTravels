export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { getAdminPassengerHistory } from '@/lib/admin/passenger-history'

export const GET = withApiGateway(
  {
    name: 'admin.passengerHistory.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_passenger_history', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const q = searchParams.get('q') || ''
    const route = searchParams.get('route') || 'ALL'
    const date = searchParams.get('date') || 'ALL'
    const limit = Number(searchParams.get('limit') || 100)

    try {
      const payload = await getAdminPassengerHistory({ q, route, date, limit })
      return NextResponse.json(payload, {
        status: 200,
        headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
      })
    } catch (err: any) {
      console.error('[Admin Passenger History API] Error:', err)
      return NextResponse.json(
        {
          error: {
            code: 'INTERNAL_ERROR',
            message: err?.message || 'Failed to fetch passenger booking and cancellation history',
          },
        },
        { status: 500 }
      )
    }
  }
)
