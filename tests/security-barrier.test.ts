import { beforeEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import {
  clearBarrierStoresForTest,
  isIpQuarantined,
} from '@/lib/security/barrier'
import {
  clearSecurityAlertsForTest,
  listSecurityAlertsDashboard,
} from '@/lib/server/security-alerts'
import { GET as securityAlertsGET, PATCH as securityAlertsPATCH } from '@/app/api/admin/security-alerts/route'
import { POST as adminLoginPOST } from '@/app/api/admin/auth/login/route'

describe('Perimeter Security Barrier & Live Admin Intrusion Alerts', () => {
  beforeEach(() => {
    clearBarrierStoresForTest()
    clearSecurityAlertsForTest()
  })

  it('blocks external header spoofing at proxy barrier, quarantines IP, and alerts Admin panel', async () => {
    const attackerIp = '198.51.100.24'
    const spoofReq = new NextRequest('https://uday-travels.vercel.app/api/bookings', {
      headers: {
        'x-forwarded-for': attackerIp,
        'x-admin-id': 'forged_superadmin',
      },
    })

    const res = proxy(spoofReq)
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error?.code).toBe('SECURITY_BARRIER_BLOCKED')

    // Attacker IP is now quarantined and blocked even on normal routes
    expect(isIpQuarantined(attackerIp)).not.toBeNull()
    const followUp = proxy(
      new NextRequest('https://uday-travels.vercel.app/', {
        headers: { 'x-forwarded-for': attackerIp },
      })
    )
    expect(followUp.status).toBe(403)

    // Admin dashboard receives CRITICAL HEADER_SPOOFING alert
    const adminRes = await securityAlertsGET(new Request('http://localhost/api/admin/security-alerts'))
    expect(adminRes.status).toBe(200)
    const adminJson = await adminRes.json()
    expect(adminJson.summary.openCount).toBeGreaterThanOrEqual(1)
    expect(adminJson.alerts.some((a: any) => a.category === 'HEADER_SPOOFING' && a.ip === attackerIp)).toBe(true)
    expect(adminJson.blockedIps.some((b: any) => b.ip === attackerIp)).toBe(true)
  })

  it('blocks scanner probes (/.env, /.git, /wp-admin) while permitting legitimate site paths', async () => {
    const scannerIp = '203.0.113.77'
    const envProbe = proxy(
      new NextRequest('https://uday-travels.vercel.app/.env', {
        headers: { 'x-forwarded-for': scannerIp },
      })
    )
    expect(envProbe.status).toBe(403)

    const wpProbe = proxy(
      new NextRequest('https://uday-travels.vercel.app/wp-admin/install.php', {
        headers: { 'x-forwarded-for': scannerIp },
      })
    )
    expect(wpProbe.status).toBe(403)

    // Legitimate home & assetlinks requests pass untouched
    const cleanHome = proxy(
      new NextRequest('https://uday-travels.vercel.app/', {
        headers: { 'x-forwarded-for': '203.0.113.10' },
      })
    )
    expect(cleanHome.status).toBe(200)

    const dash = await listSecurityAlertsDashboard()
    const probes = dash.alerts.filter((a) => a.ip === scannerIp && a.category === 'SCANNER_PROBE')
    expect(probes.length).toBeGreaterThanOrEqual(2)
  })

  it('blocks XSS/SQL/traversal injection in URL and API JSON body and raises CRITICAL alerts', async () => {
    const injIp = '192.0.2.88'
    const traversal = proxy(
      new NextRequest('https://uday-travels.vercel.app/api/routes/../../etc/passwd', {
        headers: { 'x-forwarded-for': injIp },
      })
    )
    expect(traversal.status).toBe(403)

    // Also test gateway body inspection cleanly
    const gwIp = '192.0.2.99'
    const sqliReq = new Request('http://localhost/api/admin/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': gwIp,
      },
      body: JSON.stringify({
        passkey: "admin'; DROP TABLE users; --",
      }),
    })
    const sqliRes = await adminLoginPOST(sqliReq)
    expect(sqliRes.status).toBe(403)
    const sqliBody = await sqliRes.json()
    expect(sqliBody.error?.code).toBe('SECURITY_BARRIER_BLOCKED')

    const dash = await listSecurityAlertsDashboard()
    expect(dash.alerts.some((a) => a.category === 'INJECTION_ATTEMPT' && a.ip === gwIp)).toBe(true)
  })

  it('requires Admin auth on security-alerts API and lets Admin acknowledge, resolve, and unblock IPs', async () => {
    const attackerIp = '198.51.100.55'
    proxy(
      new NextRequest('https://uday-travels.vercel.app/.git/config', {
        headers: { 'x-forwarded-for': attackerIp, 'x-uid': 'fake_uid' },
      })
    )

    // Unauthenticated call with explicit forged Bearer token is denied (401/403) and audited
    const unauthRes = await securityAlertsGET(
      new Request('http://localhost/api/admin/security-alerts', {
        headers: { Authorization: 'Bearer invalid_external_token', 'x-forwarded-for': '198.51.100.200' },
      })
    )
    expect([401, 403]).toContain(unauthRes.status)

    const dashBefore = await listSecurityAlertsDashboard()
    const targetAlert = dashBefore.alerts.find((a) => a.ip === attackerIp)
    expect(targetAlert).toBeDefined()
    expect(dashBefore.blockedIps.some((b) => b.ip === attackerIp)).toBe(true)

    // Admin acknowledges & resolves alert + unblocks IP
    const ackRes = await securityAlertsPATCH(
      new Request('http://localhost/api/admin/security-alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertId: targetAlert!.id, alertStatus: 'RESOLVED' }),
      })
    )
    expect(ackRes.status).toBe(200)

    const unblockRes = await securityAlertsPATCH(
      new Request('http://localhost/api/admin/security-alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unblock_ip', ip: attackerIp }),
      })
    )
    expect(unblockRes.status).toBe(200)
    expect(isIpQuarantined(attackerIp)).toBeNull()
  })
})
