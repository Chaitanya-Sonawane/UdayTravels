export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { RoutesRepository } from '@/lib/data/routes.repo'

export const GET = withApiGateway(
  {
    name: 'routes.list',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'routes_list', max: 600, windowMs: 60_000, keyBy: 'ip' },
  },
  async ({ req }) => {
    try {
      const { searchParams } = new URL(req.url)
      const activeOnly = searchParams.get('activeOnly') === 'true'
      const routes = activeOnly
        ? await RoutesRepository.getActiveRoutes()
        : await RoutesRepository.getAllRoutes()
      return NextResponse.json({ success: true, routes }, { status: 200 })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to fetch routes'
      return NextResponse.json({ success: false, error: message }, { status: 500 })
    }
  }
)

export const POST = withApiGateway(
  {
    name: 'routes.save',
    auth: 'ADMIN',
    rateLimit: { bucket: 'routes_save', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_ROUTE_SAVED',
  },
  async ({ req }) => {
    try {
      const body = await req.json()
      if (!body.id || !body.source || !body.destination) {
        return NextResponse.json(
          { success: false, error: 'id, source, and destination are required' },
          { status: 400 }
        )
      }

      await RoutesRepository.saveRoute(body)
      return NextResponse.json({ success: true, route: body }, { status: 200 })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save route'
      return NextResponse.json({ success: false, error: message }, { status: 500 })
    }
  }
)
