export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withApiGateway } from '@/lib/server/gateway'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import { AppError } from '@/lib/errors/app-error'

const ReleaseWalletHoldSchema = z
  .object({
    grp: z.string().trim().min(1).max(128).optional(),
  })
  .strict()

export const POST = withApiGateway(
  {
    name: 'wallet.releaseHold',
    auth: 'USER',
    rateLimit: { bucket: 'wallet_release_hold', max: 20, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
    maxBodyBytes: 16 * 1024,
    bodySchema: ReleaseWalletHoldSchema,
    auditAction: 'WALLET_HOLD_RELEASED',
  },
  async ({ ctx }) => {
    try {
      if (ctx.body.grp) {
        await WalletsRepository.releaseHold(ctx.uid!, ctx.body.grp)
      }
      return NextResponse.json({ success: true, message: 'Hold released' }, { status: 200 })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
