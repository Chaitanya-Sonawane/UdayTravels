export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { BUS_TEMPLATES } from '@/lib/domain/seats/bus-templates'
import { RouteDefaultsRepository } from '@/lib/data/route-defaults.repo'

const UpdateDefaultRouteSchema = z.object({
  key: z.string().min(3).max(40),
  fare: z.coerce.number().min(50, 'Minimum fare is ₹50').max(5000, 'Maximum fare is ₹5000').optional(),
  templateId: z.enum(['BUS_55', 'BUS_44', 'BUS_33']).optional(),
  departureTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Departure time must be HH:mm (24h)')
    .optional(),
  arrivalTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Arrival time must be HH:mm (24h)')
    .optional(),
  busNumber: z.string().trim().min(4).max(30).optional(),
  active: z.boolean().optional(),
})

const CreateRouteScheduleSchema = z.object({
  routeId: z.enum(['AHM_PUN', 'PUN_AHM']),
  departureTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Departure time must be HH:mm (24h)'),
  arrivalTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Arrival time must be HH:mm (24h)')
    .optional(),
  fare: z.coerce.number().min(50, 'Minimum fare is ₹50').max(5000, 'Maximum fare is ₹5000').default(200),
  templateId: z.enum(['BUS_55', 'BUS_44', 'BUS_33']).default('BUS_55'),
  busNumber: z.string().trim().min(4).max(30).optional(),
})

function serializePatterns() {
  return (['BUS_55', 'BUS_44', 'BUS_33'] as const).map((id) => {
    const tpl = BUS_TEMPLATES[id]
    return {
      id: tpl.id,
      name: tpl.name,
      busNumber: tpl.busNumber,
      capacity: tpl.capacity,
      layoutType: tpl.layoutType,
      rearBenchCount: tpl.rearBench.length,
      rowCount: tpl.rows.length,
      description:
        id === 'BUS_55'
          ? 'Front 1|2,3,4 · 9 Rows (2+3) · 6-Seat Rear Bench (J1-J6)'
          : id === 'BUS_44'
            ? 'Front 1|2,3 · 9 Rows (2+2) · 5-Seat Rear Bench (J1-J5)'
            : '7 Serpentine Rows (1-28) · 5-Seat Rear Bench (33-29)',
    }
  })
}

export const GET = withApiGateway(
  {
    name: 'admin.routeDefaults.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_route_defaults_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
  },
  async () => {
    const routes = await RouteDefaultsRepository.getDefaults()
    return NextResponse.json({
      success: true,
      routes,
      patterns: serializePatterns(),
    })
  }
)

export const PUT = withApiGateway(
  {
    name: 'admin.routeDefaults.update',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_route_defaults_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: UpdateDefaultRouteSchema,
    auditAction: 'ADMIN_ROUTE_DEFAULTS_UPDATED',
  },
  async ({ ctx }) => {
    const routes = await RouteDefaultsRepository.updateDefaultRoute(ctx.body)
    const updated = routes.find((r) => r.key === ctx.body.key)
    return NextResponse.json({
      success: true,
      route: updated,
      routes,
      patterns: serializePatterns(),
      message: updated
        ? `Updated ${updated.key} (${updated.departureTime} · ₹${updated.fare} · ${updated.templateId}).`
        : 'Route defaults updated.',
    })
  }
)

export const POST = withApiGateway(
  {
    name: 'admin.routeDefaults.create',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_route_defaults_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: CreateRouteScheduleSchema,
    auditAction: 'ADMIN_ROUTE_SCHEDULE_ADDED',
  },
  async ({ ctx }) => {
    const routes = await RouteDefaultsRepository.addRoute(ctx.body)
    return NextResponse.json(
      {
        success: true,
        routes,
        patterns: serializePatterns(),
        message: `Added ${ctx.body.routeId} departure at ${ctx.body.departureTime} (${ctx.body.templateId} · ₹${ctx.body.fare}).`,
      },
      { status: 201 }
    )
  }
)

export const DELETE = withApiGateway(
  {
    name: 'admin.routeDefaults.delete',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_route_defaults_mut', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    auditAction: 'ADMIN_ROUTE_SCHEDULE_DELETED',
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const key = searchParams.get('key')
    if (!key) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Route key is required' } },
        { status: 400 }
      )
    }
    const routes = await RouteDefaultsRepository.deleteRoute(key)
    return NextResponse.json({
      success: true,
      routes,
      patterns: serializePatterns(),
      message: `Removed/paused schedule ${key}.`,
    })
  }
)
