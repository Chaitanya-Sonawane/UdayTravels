export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { DEFAULT_SETTINGS, SettingsRepository } from '@/lib/data/settings.repo'

const HomeStatSchema = z.object({
  id: z.string().trim().min(1).max(40),
  endValue: z.coerce.number().min(0).max(10_000_000),
  decimals: z.coerce.number().int().min(0).max(2).optional(),
  prefix: z.string().max(10).optional(),
  suffix: z.string().max(15).default(''),
  label: z.string().trim().min(1).max(80),
  sublabel: z.string().trim().max(160).default(''),
})

const UpdateSettingsSchema = z.object({
  companyName: z.string().trim().min(2).max(80).optional(),
  contactPhone: z.string().trim().min(6).max(25).optional(),
  secondaryPhone: z.string().trim().max(25).optional(),
  whatsappNumber: z.string().trim().min(10).max(20).optional(),
  supportEmail: z.string().trim().email().max(120).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  workingHours: z.string().trim().min(2).max(100).optional(),
  farePerSeat: z.coerce.number().int().min(50).max(5000).optional(),
  upiId: z.string().trim().max(100).optional(),
  emergencyHelpline: z.string().trim().max(40).optional(),
  heroTagline: z.string().trim().max(80).optional(),
  heroHeadline: z.string().trim().max(100).optional(),
  heroSubtitle: z.string().trim().max(240).optional(),
  footerTagline: z.string().trim().max(300).optional(),
  announcementBanner: z.string().trim().max(240).optional(),
  statsEyebrow: z.string().trim().min(2).max(100).optional(),
  homeStats: z.array(HomeStatSchema).min(1).max(8).optional(),
  resetToDefaults: z.boolean().optional(),
})

export const GET = withApiGateway(
  {
    name: 'admin.settings.get',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_settings_get', max: 60, windowMs: 60_000, keyBy: 'ip+actor' },
    cacheControl: 'no-store',
  },
  async () => {
    const settings = await SettingsRepository.getSettings()
    return NextResponse.json({ success: true, settings })
  }
)

export const PUT = withApiGateway(
  {
    name: 'admin.settings.update',
    auth: 'ADMIN',
    rateLimit: { bucket: 'admin_settings_put', max: 30, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    bodySchema: UpdateSettingsSchema,
    auditAction: 'ADMIN_SITE_SETTINGS_UPDATED',
  },
  async ({ ctx }) => {
    if (ctx.body.resetToDefaults) {
      const updated = await SettingsRepository.updateSettings(DEFAULT_SETTINGS)
      return NextResponse.json({
        success: true,
        message: 'Restored default UI and contact settings.',
        settings: updated,
      })
    }

    const { resetToDefaults: _ignored, ...patch } = ctx.body
    const updated = await SettingsRepository.updateSettings(patch)
    return NextResponse.json({
      success: true,
      message: 'Updated UI and contact settings across the app.',
      settings: updated,
    })
  }
)
