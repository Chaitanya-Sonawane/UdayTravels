export type SecurityThreatSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'

export type SecurityThreatCategory =
  | 'HEADER_SPOOFING'
  | 'SCANNER_PROBE'
  | 'INJECTION_ATTEMPT'
  | 'BARRIER_QUARANTINED'
  | 'ADMIN_UNAUTHORIZED'
  | 'ADMIN_BRUTE_FORCE'
  | 'WEBHOOK_FORGERY'
  | 'CSRF_VIOLATION'
  | 'DRIVER_PROBE'
  | 'RATE_LIMIT_FLOOD'
  | 'AUTH_BRUTE_FORCE'
  | 'DEV_ROUTE_PROBE'

export interface ThreatDetectionResult {
  category: SecurityThreatCategory
  severity: SecurityThreatSeverity
  title: string
  reason: string
  path: string
  method: string
  ip: string
  userAgent: string
  quarantineImmediately?: boolean
}

export interface QuarantinedIpEntry {
  ip: string
  reason: string
  category: SecurityThreatCategory
  blockedAt: number
  expiresAt: number
  strikeCount: number
  manual?: boolean
}

const SPOOFABLE_INTERNAL_HEADERS = [
  'x-uid',
  'x-admin-id',
  'x-user-role',
  'x-actor-id',
  'x-gateway-verified',
  'x-middleware-subrequest',
] as const

const SCANNER_EXACT_OR_PREFIX_PATHS = [
  '/.env',
  '/.git',
  '/.svn',
  '/.hg',
  '/.aws',
  '/.ssh',
  '/.htaccess',
  '/.htpasswd',
  '/.ds_store',
  '/wp-admin',
  '/wp-login',
  '/wp-content',
  '/wp-includes',
  '/xmlrpc.php',
  '/phpmyadmin',
  '/pma',
  '/adminer',
  '/cgi-bin',
  '/actuator',
  '/server-status',
  '/server-info',
  '/etc/passwd',
  '/config.php',
  '/shell.php',
  '/cmd.php',
]

const PATH_TRAVERSAL_REGEX = /(\.\.[/\\]|%2e%2e%2f|%2e%2e%5c|\x00|%00)/i
const XSS_REGEX = /(<script[\s>]|%3cscript|javascript:|onerror\s*=|onload\s*=)/i
const SQL_NOSQL_INJECTION_REGEX =
  /(\bunion\s+(all\s+)?select\b|\binformation_schema\b|\bsleep\s*\(|\bbenchmark\s*\(|;\s*drop\s+table\b|\{\s*["']?\$(ne|gt|gte|lt|lte|where|regex)["']?\s*:)/i

const QUARANTINE_STORE_KEY = '__uday_barrier_quarantined_ips__'
const STRIKE_STORE_KEY = '__uday_barrier_strikes__'
const QUARANTINE_DURATION_MS = 30 * 60_000
const STRIKE_WINDOW_MS = 15 * 60_000
const STRIKE_THRESHOLD = 5

const globalBarrier = globalThis as unknown as {
  [QUARANTINE_STORE_KEY]?: Map<string, QuarantinedIpEntry>
  [STRIKE_STORE_KEY]?: Map<string, { count: number; resetAt: number }>
}

function getQuarantineMap(): Map<string, QuarantinedIpEntry> {
  if (!globalBarrier[QUARANTINE_STORE_KEY]) {
    globalBarrier[QUARANTINE_STORE_KEY] = new Map()
  }
  return globalBarrier[QUARANTINE_STORE_KEY]!
}

function getStrikeMap(): Map<string, { count: number; resetAt: number }> {
  if (!globalBarrier[STRIKE_STORE_KEY]) {
    globalBarrier[STRIKE_STORE_KEY] = new Map()
  }
  return globalBarrier[STRIKE_STORE_KEY]!
}

export function extractBarrierClientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first
  }
  return req.headers.get('x-real-ip')?.trim() || '127.0.0.1'
}

export function inspectRequestForThreat(
  req: Request,
  rawBody?: string
): ThreatDetectionResult | null {
  const ip = extractBarrierClientIp(req)
  const method = req.method.toUpperCase()
  const userAgent = (req.headers.get('user-agent') || '').slice(0, 200)

  let pathname = '/'
  let search = ''
  try {
    const parsed = new URL(req.url, 'https://udaytravels.local')
    pathname = parsed.pathname || '/'
    search = parsed.search || ''
  } catch {
    pathname = '/'
  }

  // 1. Detect internal header spoofing attempts from external clients
  for (const h of SPOOFABLE_INTERNAL_HEADERS) {
    if (req.headers.get(h) !== null) {
      return {
        category: 'HEADER_SPOOFING',
        severity: 'CRITICAL',
        title: 'Internal Identity Header Spoofing Blocked',
        reason: `External request attempted to spoof reserved header "${h}"`,
        path: pathname,
        method,
        ip,
        userAgent,
        quarantineImmediately: true,
      }
    }
  }

  // 2. Detect automated scanner / sensitive file probes (except /.well-known/ allowed routes)
  const lowerPath = pathname.toLowerCase()
  if (!lowerPath.startsWith('/.well-known/')) {
    const matchedProbe = SCANNER_EXACT_OR_PREFIX_PATHS.find(
      (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`) || lowerPath.startsWith(`${prefix}.`)
    )
    if (matchedProbe) {
      return {
        category: 'SCANNER_PROBE',
        severity: 'HIGH',
        title: 'Sensitive Path / Vulnerability Scanner Blocked',
        reason: `Automated probe targeting restricted path "${pathname}"`,
        path: pathname,
        method,
        ip,
        userAgent,
      }
    }
  }

  // 3. Inspect URL path & query string for traversal, XSS, or injection signatures
  let decodedTarget = `${pathname}${search}`
  try {
    decodedTarget = decodeURIComponent(decodedTarget)
  } catch {
    // Use raw string if malformed percent-encoding (itself suspicious if combined below)
  }
  const urlInspectSurface = `${pathname}${search}\n${decodedTarget}`

  if (
    PATH_TRAVERSAL_REGEX.test(urlInspectSurface) ||
    XSS_REGEX.test(urlInspectSurface) ||
    SQL_NOSQL_INJECTION_REGEX.test(urlInspectSurface)
  ) {
    return {
      category: 'INJECTION_ATTEMPT',
      severity: 'CRITICAL',
      title: 'Injection / Path Traversal Payload Blocked',
      reason: `Malicious payload detected in request URL "${pathname}"`,
      path: pathname,
      method,
      ip,
      userAgent,
      quarantineImmediately: true,
    }
  }

  // 4. Inspect API request body for script/SQL/NoSQL injection operators
  if (rawBody && rawBody.length > 0 && rawBody.length <= 512 * 1024) {
    if (XSS_REGEX.test(rawBody) || SQL_NOSQL_INJECTION_REGEX.test(rawBody)) {
      return {
        category: 'INJECTION_ATTEMPT',
        severity: 'CRITICAL',
        title: 'Malicious Payload Blocked in Request Body',
        reason: `Injection or script payload detected in ${method} body for "${pathname}"`,
        path: pathname,
        method,
        ip,
        userAgent,
      }
    }
  }

  return null
}

export function isIpQuarantined(ip: string): QuarantinedIpEntry | null {
  if (!ip) return null
  const map = getQuarantineMap()
  const entry = map.get(ip)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    map.delete(ip)
    return null
  }
  return entry
}

export function quarantineIp(
  ip: string,
  params: {
    reason: string
    category: SecurityThreatCategory
    durationMs?: number
    strikeCount?: number
    manual?: boolean
  }
): QuarantinedIpEntry {
  const now = Date.now()
  const map = getQuarantineMap()
  const existing = map.get(ip)
  const entry: QuarantinedIpEntry = {
    ip,
    reason: params.reason,
    category: params.category,
    blockedAt: existing?.blockedAt || now,
    expiresAt: now + (params.durationMs ?? QUARANTINE_DURATION_MS),
    strikeCount: params.strikeCount ?? (existing ? existing.strikeCount + 1 : 1),
    manual: params.manual ?? existing?.manual,
  }
  map.set(ip, entry)
  return entry
}

export function unblockIp(ip: string): void {
  getQuarantineMap().delete(ip)
  getStrikeMap().delete(ip)
}

export function listEdgeQuarantinedIps(): QuarantinedIpEntry[] {
  const now = Date.now()
  const map = getQuarantineMap()
  const active: QuarantinedIpEntry[] = []
  for (const [ip, entry] of map.entries()) {
    if (entry.expiresAt <= now) {
      map.delete(ip)
    } else {
      active.push(entry)
    }
  }
  return active.sort((a, b) => b.blockedAt - a.blockedAt)
}

export function recordBarrierStrike(
  ip: string,
  params: {
    category: SecurityThreatCategory
    reason: string
    weight?: number
    quarantineImmediately?: boolean
  }
): { strikes: number; quarantinedNow: boolean; entry?: QuarantinedIpEntry } {
  if (!ip) return { strikes: 0, quarantinedNow: false }

  const now = Date.now()
  const strikesMap = getStrikeMap()
  if (strikesMap.size > 5000) {
    for (const [k, v] of strikesMap.entries()) {
      if (v.resetAt <= now) strikesMap.delete(k)
    }
  }

  const prev = strikesMap.get(ip)
  const weight = params.weight ?? 1
  const nextCount = !prev || prev.resetAt <= now ? weight : prev.count + weight
  strikesMap.set(ip, { count: nextCount, resetAt: now + STRIKE_WINDOW_MS })

  if (params.quarantineImmediately || nextCount >= STRIKE_THRESHOLD) {
    const entry = quarantineIp(ip, {
      reason: params.reason,
      category: params.category,
      strikeCount: nextCount,
    })
    return { strikes: nextCount, quarantinedNow: true, entry }
  }

  return { strikes: nextCount, quarantinedNow: false }
}

export function clearBarrierStoresForTest(): void {
  getQuarantineMap().clear()
  getStrikeMap().clear()
}
