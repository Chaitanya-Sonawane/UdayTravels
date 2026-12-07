export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import { paiseToRupeesDisplay } from '@/lib/money'
import { AppError } from '@/lib/errors/app-error'

export const GET = withApiGateway(
  {
    name: 'wallet.get',
    auth: 'USER',
    rateLimit: { bucket: 'wallet_get', max: 60, windowMs: 5 * 60_000, keyBy: 'ip+actor' },
  },
  async ({ ctx }) => {
    try {
      const uid = ctx.uid!
      const wallet = await WalletsRepository.getWallet(uid)
      const transactions = await WalletsRepository.getLedger(uid)
      return NextResponse.json({
        uid,
        balancePaise: wallet.balancePaise,
        availablePaise: wallet.availablePaise,
        balanceDisplay: paiseToRupeesDisplay(wallet.balancePaise),
        availableDisplay: paiseToRupeesDisplay(wallet.availablePaise),
        activeHolds: wallet.activeHolds,
        transactions,
      })
    } catch (err: unknown) {
      return AppError.fromUnknown(err).toResponse()
    }
  }
)
