export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { SettingsRepository } from '@/lib/data/settings.repo'

export const GET = withApiGateway(
  {
    name: 'public.settings.get',
    auth: 'PUBLIC_READ',
    rateLimit: { bucket: 'public_settings', max: 120, windowMs: 60_000, keyBy: 'ip' },
    cacheControl: 'no-store',
  },
  async () => {
    const settings = await SettingsRepository.getSettings()
    return NextResponse.json({
      success: true,
      settings,
    })
  }
)
