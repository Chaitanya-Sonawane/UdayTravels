import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as login } from '../app/api/auth/login/route'
import { POST as register } from '../app/api/auth/register/route'
import { GET as wallet } from '../app/api/wallet/route'
import { signInUser, signUpUser } from '../lib/auth/client-auth'
import { getClientAuth, isClientOfflineMode } from '../lib/firebase/client'

vi.mock('../lib/firebase/client', () => ({
  getClientAuth: vi.fn(),
  isClientOfflineMode: vi.fn(),
  getClientDb: vi.fn(),
  getApiAuthHeaders: vi.fn(),
}))

describe('Account authentication fallback', () => {
  afterEach(() => {
    vi.resetAllMocks()
    vi.unstubAllGlobals()
  })

  it('registers and authenticates through the server when the preview lacks a Firebase web key', async () => {
    vi.mocked(isClientOfflineMode).mockReturnValue(true)
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      const request = new NextRequest(`http://localhost${url}`, init as ConstructorParameters<typeof NextRequest>[1])
      return url.endsWith('/register') ? register(request) : login(request)
    }))
    const password = 'Preview-test-only-2026!'
    const profile = {
      name: 'Preview Test Traveler', mobile: '9000000137',
      email: 'preview-test@example.com', age: 30, gender: 'Male' as const,
    }

    const account = await signUpUser(profile.email, password, profile)
    expect(account.profile.mobile).toBe(profile.mobile)
    expect(await account.user.getIdToken()).toBeTruthy()
    const user = await signInUser(profile.mobile, password)
    expect(user.uid).toBe(account.user.uid)
    const token = await user.getIdToken()
    const walletResponse = await wallet(new NextRequest('http://localhost/api/wallet', {
      headers: { Authorization: `Bearer ${token}` },
    }))
    expect(walletResponse.status).toBe(200)
    expect(await walletResponse.json()).toMatchObject({ uid: user.uid, balancePaise: 0 })
    await expect(signInUser(profile.mobile, 'wrong password')).rejects.toMatchObject({
      code: 'auth/wrong-password',
    })
    expect(getClientAuth).not.toHaveBeenCalled()
  })

  it('uses the server when Firebase rejects the preview domain during initialization', async () => {
    vi.mocked(getClientAuth).mockImplementation(() => {
      throw Object.assign(new Error('Requests from referer are blocked'), { code: 'auth/app-not-authorized' })
    })
    const fetch = vi.fn(async () => Response.json({
      success: true, token: 'test-server-session', user: { uid: 'test-domain-user' },
    }))
    vi.stubGlobal('fetch', fetch)

    const user = await signInUser('domain-test@example.com', 'test-password')
    expect(fetch).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({ method: 'POST' }))
    expect(await user.getIdToken()).toBe('test-server-session')
  })
})
