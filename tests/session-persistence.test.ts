import { afterEach, describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import {
  createLocalSessionToken,
  verifyLocalSessionToken,
  SESSION_TTL_SECONDS,
  getSessionEpoch,
} from '@/lib/auth/password'
import { GET as sessionGET, POST as sessionPOST } from '@/app/api/auth/session/route'
import { proxy } from '@/proxy'

describe('Persistent Customer Session & Major-Refresh Re-Authentication', () => {
  const origEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...origEnv }
  })

  it('mints 30-day epoch-scoped session tokens and keeps users authenticated across revisits', () => {
    const token = createLocalSessionToken('usr_persist_1', {
      email: 'rider@udaytravel.in',
      mobile: '9822012345',
    })
    const claims = verifyLocalSessionToken(token)
    expect(claims).not.toBeNull()
    expect(claims?.uid).toBe('usr_persist_1')
    expect(claims?.sv).toBe(getSessionEpoch())
    expect((claims!.exp - claims!.iat)).toBe(SESSION_TTL_SECONDS)
    expect(SESSION_TTL_SECONDS).toBe(30 * 24 * 3600)

    // Protected route passes straight through proxy with valid 30d cookie
    const req = new NextRequest('https://uday-travels.vercel.app/bookings', {
      headers: { cookie: `uday_session=${token}` },
    })
    const res = proxy(req)
    expect(res.status).toBe(200)
  })

  it('invalidates sessions and enforces re-login in proxy when major refresh bumps SESSION_EPOCH', () => {
    process.env.SESSION_EPOCH = 'v2'
    const oldToken = createLocalSessionToken('usr_old_epoch', { mobile: '9822012345' })
    expect(verifyLocalSessionToken(oldToken)).not.toBeNull()

    // Major server refreshment: bump SESSION_EPOCH -> old token is rejected
    process.env.SESSION_EPOCH = 'v3'
    expect(verifyLocalSessionToken(oldToken)).toBeNull()

    const req = new NextRequest('https://uday-travels.vercel.app/passengers?tripId=AHM_PUN_0630', {
      headers: { cookie: `uday_session=${oldToken}` },
    })
    const res = proxy(req)
    expect(res.status).toBe(307)
    const location = res.headers.get('location') || ''
    expect(location).toContain('/login')
    expect(location).toContain('reauth=1')
    // Stale cookie cleared cleanly
    expect(res.headers.get('set-cookie')).toContain('uday_session=;')
  })

  it('requires sign-in when browser cookies/storage are cleared on protected routes', () => {
    const req = new NextRequest('https://uday-travels.vercel.app/wallet')
    const res = proxy(req)
    expect(res.status).toBe(307)
    const location = res.headers.get('location') || ''
    expect(location).toContain('/login')
    expect(location).not.toContain('reauth=1')
  })

  it('GET /api/auth/session verifies active sessions and signals forceReauth on epoch mismatch', async () => {
    process.env.SESSION_EPOCH = 'v2'
    const validToken = createLocalSessionToken('usr_api_sess', { mobile: '9822055555' })

    // 1. Valid cookie + matching epoch stays authenticated
    const okRes = await sessionGET(
      new Request('http://localhost/api/auth/session?epoch=v2', {
        headers: { cookie: `uday_session=${validToken}` },
      })
    )
    expect(okRes.status).toBe(200)
    const okJson = await okRes.json()
    expect(okJson.authenticated).toBe(true)
    expect(okJson.forceReauth).toBe(false)
    expect(okJson.uid).toBe('usr_api_sess')

    // 2. Major refresh bumped epoch to v3 while client still holds v2 -> forceReauth: true
    process.env.SESSION_EPOCH = 'v3'
    const reauthRes = await sessionGET(
      new Request('http://localhost/api/auth/session?epoch=v2', {
        headers: { cookie: `uday_session=${validToken}` },
      })
    )
    expect(reauthRes.status).toBe(200)
    const reauthJson = await reauthRes.json()
    expect(reauthJson.authenticated).toBe(false)
    expect(reauthJson.forceReauth).toBe(true)
    expect(reauthJson.epoch).toBe('v3')

    // 3. POST /api/auth/session rejects sync if client carries stale epoch
    const postStaleRes = await sessionPOST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${createLocalSessionToken('usr_x')}`,
        },
        body: JSON.stringify({ epoch: 'v2' }),
      })
    )
    expect(postStaleRes.status).toBe(401)
    const postJson = await postStaleRes.json()
    expect(postJson.forceReauth).toBe(true)
  })
})
