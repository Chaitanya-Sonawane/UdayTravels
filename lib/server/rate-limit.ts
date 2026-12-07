import { NextResponse } from 'next/server'

interface RateBucket {
  count: number
  resetAt: number
}

const RATE_STORE_KEY = '__uday_rate_limit_store__'
const globalStore = globalThis as unknown as Record<string, Map<string, RateBucket> | undefined>
const buckets: Map<string, RateBucket> = globalStore[RATE_STORE_KEY] ?? new Map<string, RateBucket>()
globalStore[RATE_STORE_KEY] = buckets

export function getClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1'
}

export function buildRateLimitExceededResponse(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a few minutes before retrying.',
      },
    },
    {
      status: 429,
      headers: { 'Retry-After': String(Math.max(1, retryAfterSec)) },
    }
  )
}

export function checkRateLimit(params: {
  key: string
  max: number
  windowMs: number
}): { allowed: true } | { allowed: false; response: NextResponse } {
  // Skip rate limiting during automated Vitest test runs
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return { allowed: true }
  }

  const now = Date.now()
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) buckets.delete(k)
    }
  }

  const current = buckets.get(params.key)
  if (!current || current.resetAt <= now) {
    buckets.set(params.key, { count: 1, resetAt: now + params.windowMs })
    return { allowed: true }
  }

  if (current.count >= params.max) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000))
    return {
      allowed: false,
      response: buildRateLimitExceededResponse(retryAfterSec),
    }
  }

  current.count += 1
  return { allowed: true }
}

/**
 * Distributed sliding counter backed by Upstash Redis REST when configured,
 * falling back cleanly to process-local memory in single-instance / dev runtimes.
 */
export async function checkDistributedRateLimit(params: {
  key: string
  max: number
  windowMs: number
}): Promise<{ allowed: true } | { allowed: false; response: NextResponse }> {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return { allowed: true }
  }

  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()

  if (redisUrl && redisToken) {
    try {
      const windowBucket = Math.floor(Date.now() / params.windowMs)
      const redisKey = `rl:${params.key}:${windowBucket}`
      const ttlSeconds = Math.max(1, Math.ceil(params.windowMs / 1000))

      const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['EXPIRE', redisKey, ttlSeconds, 'NX'],
          ['TTL', redisKey],
        ]),
      })

      if (res.ok) {
        const json = (await res.json()) as Array<{ result?: number }>
        const count = Number(json?.[0]?.result ?? 0)
        const ttl = Number(json?.[2]?.result ?? ttlSeconds)
        if (count > params.max) {
          return {
            allowed: false,
            response: buildRateLimitExceededResponse(ttl > 0 ? ttl : ttlSeconds),
          }
        }
        return { allowed: true }
      }
    } catch {
      // Fall back to in-memory limiter if Upstash is unreachable
    }
  }

  return checkRateLimit(params)
}

export function maskPhone(mobile?: string | null): string {
  const clean = String(mobile || '').replace(/\D/g, '')
  if (clean.length < 4) return '****'
  return `******${clean.slice(-4)}`
}

export function maskEmail(email?: string | null): string {
  const val = String(email || '')
  const atIdx = val.indexOf('@')
  if (atIdx <= 1) return '***'
  return `${val[0]}***${val.slice(atIdx)}`
}

export function sanitizeUserProfile<T extends Record<string, any>>(profile: T): Omit<T, 'passwordHash'> {
  if (!profile || typeof profile !== 'object') return profile
  const { passwordHash: _redacted, ...safe } = profile
  return safe
}
