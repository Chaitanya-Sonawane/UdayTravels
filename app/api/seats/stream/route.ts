export const runtime = 'nodejs'
import { withApiGateway } from '@/lib/server/gateway'
import { seatBus, SeatUpdatePayload } from '@/lib/server/realtime-bus'

export const dynamic = 'force-dynamic'

export const GET = withApiGateway(
  {
    name: 'seats.stream',
    auth: 'PUBLIC_STREAM',
    rateLimit: { bucket: 'seats_stream', max: 200, windowMs: 60_000, keyBy: 'ip' },
  },
  async ({ req }) => {
    const { searchParams } = new URL(req.url)
    const route = searchParams.get('route')
    const date = searchParams.get('date')
    const tripId = searchParams.get('tripId')

    if (!route || !date || !tripId) {
      return new Response(JSON.stringify({ error: 'Missing route, date, or tripId' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const channel = `seats:${route}_${date}_${tripId}`
    let cleanup: (() => void) | null = null

    const stream = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder()

        const send = (data: Record<string, unknown>) => {
          try {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
          } catch {
            // Stream might be closed by client
          }
        }

        // Initial connection greeting
        send({
          type: 'connected',
          channel,
          timestamp: new Date().toISOString(),
        })

        // Listener for real-time seat chart updates
        const onUpdate = (payload: SeatUpdatePayload) => {
          send({
            type: 'seat_update',
            ...payload,
          })
        }

        seatBus.on(channel, onUpdate)

        // 15-second heartbeat to keep connection alive
        const heartbeatTimer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': heartbeat\n\n'))
          } catch {
            cleanup?.()
          }
        }, 15000)

        const maxLifeTimer = setTimeout(() => {
          try {
            controller.close()
          } catch {}
          cleanup?.()
        }, 5 * 60 * 1000)

        const onAbort = () => cleanup?.()
        req.signal?.addEventListener('abort', onAbort, { once: true })

        cleanup = () => {
          seatBus.off(channel, onUpdate)
          clearInterval(heartbeatTimer)
          clearTimeout(maxLifeTimer)
          req.signal?.removeEventListener('abort', onAbort)
        }
      },
      cancel() {
        if (cleanup) cleanup()
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    })
  }
)
