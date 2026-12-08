export const runtime = 'nodejs'
import { NextResponse } from 'next/server'
import { withApiGateway } from '@/lib/server/gateway'
import { isProductionRuntime } from '@/lib/server/env'
import { CreateOrderRequestSchema } from '@/lib/schemas/payment.schema'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import { HOLD_TTL_MS } from '@/lib/config/rules'
import { verifyHoldToken } from '@/lib/domain/seats/hold'
import { splitPayment, computeBookingTotal, rupeesToPaise } from '@/lib/money'
import { createRazorpayOrder } from '@/lib/payments/razorpay'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import { OrderDoc } from '@/lib/schemas/booking.schema'
import { getAdminDb } from '@/lib/firebase/admin'
import { AvailabilityRepository } from '@/lib/data/availability.repo'

export const POST = withApiGateway(
  {
    name: 'payments.createOrder',
    auth: 'USER',
    rateLimit: { bucket: 'pay_create_order', max: 15, windowMs: 10 * 60_000, keyBy: 'ip+actor' },
    maxBodyBytes: 64 * 1024,
    bodySchema: CreateOrderRequestSchema,
    auditAction: 'PAYMENT_ORDER_CREATED',
  },
  async ({ ctx }) => {
    const auth = { uid: ctx.uid! }
    const {
      grp,
      holdToken,
      useWallet,
      passengers,
      contactMobile,
      email,
      routeId,
      tripId,
      travelDate,
      busName,
      pickup,
      drop,
    } = ctx.body
    const seatIds = passengers.map((p) => p.seat)
    if (new Set(seatIds.map((s) => s.trim().toUpperCase())).size !== seatIds.length) {
      throw new AppError(ErrorCodes.INVALID_INPUT, 'Duplicate seat IDs are not permitted in a single booking')
    }

  try {
    const now = Date.now()
    const grpTimestamp = Number(grp.split('_')[1])
    const currentHoldExpiry = (grpTimestamp || now) + HOLD_TTL_MS
    const legacyHoldExpiry = (grpTimestamp || now) + 300000
    const initialExpiresAt = Number(holdToken.split('.')[0]) === legacyHoldExpiry
      ? legacyHoldExpiry
      : currentHoldExpiry

    // 1. Check if an order already exists for this grp
    const existingOrder = await OrdersRepository.getOrder(grp)
    if (existingOrder) {
      if (existingOrder.uid !== auth.uid && auth.uid !== 'admin') {
        const hasValidSessionHoldProof =
          existingOrder.status === 'CREATED' &&
          existingOrder.holdExpiresAt > now &&
          !holdToken.startsWith('dev_') &&
          !holdToken.startsWith('mock_') &&
          verifyHoldToken(holdToken, grp, existingOrder.uid, seatIds, initialExpiresAt)

        if (!hasValidSessionHoldProof) {
          throw new AppError(ErrorCodes.FORBIDDEN, 'Order belongs to another user')
        }

        // Same browser session transitioned auth identity (e.g. guest/anonymous -> logged-in user)
        await OrdersRepository.updateOrder(grp, { uid: auth.uid })
        existingOrder.uid = auth.uid
      }

      if (existingOrder.status === 'CONFIRMED') {
        throw new AppError(
          ErrorCodes.ORDER_ALREADY_CONFIRMED,
          'Order is already confirmed'
        )
      }

      if (existingOrder.holdExpiresAt <= now) {
        throw new AppError(ErrorCodes.INVALID_SIGNATURE, 'Seat hold session expired. Please reselect your seats.')
      }

      // If order already has an order ID (live or test mode), return it idempotently
      if (existingOrder.razorpayOrderId || existingOrder.razorpayPaise === 0) {
        return NextResponse.json({
          grp: existingOrder.grp,
          orderId: existingOrder.razorpayOrderId || 'INTERNAL_WALLET_ONLY',
          amount: existingOrder.razorpayPaise,
          currency: 'INR',
          keyId:
            process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
            process.env.RAZORPAY_KEY_ID ||
            'rzp_test_U00WmPMLownfgs',
          walletDebitPaise: existingOrder.walletDebitPaise,
          razorpayPaise: existingOrder.razorpayPaise,
          totalPaise: existingOrder.totalPaise,
          expiresAt: existingOrder.holdExpiresAt,
        })
      }

      // If existing order has a stale fake order ID, generate a live Razorpay order now!
      if (existingOrder.razorpayPaise > 0) {
        const rzpOrder = await createRazorpayOrder({
          amountPaise: existingOrder.razorpayPaise,
          receipt: grp.substring(0, 40),
          notes: {
            grp,
            uid: auth.uid,
            seats: seatIds.join(','),
          },
        })
        existingOrder.razorpayOrderId = rzpOrder.id
        await OrdersRepository.updateOrder(grp, { razorpayOrderId: rzpOrder.id })

        return NextResponse.json({
          grp: existingOrder.grp,
          orderId: rzpOrder.id,
          amount: existingOrder.razorpayPaise,
          currency: 'INR',
          keyId:
            process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
            process.env.RAZORPAY_KEY_ID ||
            'rzp_test_U00WmPMLownfgs',
          walletDebitPaise: existingOrder.walletDebitPaise,
          razorpayPaise: existingOrder.razorpayPaise,
          totalPaise: existingOrder.totalPaise,
          expiresAt: existingOrder.holdExpiresAt,
        })
      }
    }

    // 2. Validate hold token against requested seats
    const isTokenValid = initialExpiresAt > now && verifyHoldToken(holdToken, grp, auth.uid, seatIds, initialExpiresAt)
    if (!isTokenValid) {
      // Authoritatively verify whether seats are legitimately held in bus_seats
      let isHeldInDb = false
      try {
        const primaryTripId = tripId && tripId !== 'TRIP-1' ? tripId : 'AHM_PUN_0600'
        const candidateTripIds = Array.from(
          new Set([
            primaryTripId,
            primaryTripId.replace(/_[A-Za-z0-9]+$/, ''),
            'AHM_PUN_0600',
            'AHM_PUN_0730',
            'AHM_PUN_0900',
            'PUN_AHM_0600',
            'PUN_AHM_0730',
            'PUN_AHM_0900',
          ])
        )

        for (const cTripId of candidateTripIds) {
          try {
            const busDoc = await SeatsRepository.getBusSeats(
              cTripId,
              travelDate || new Date().toISOString().slice(0, 10)
            )
            const matched = seatIds.every((sId) => {
              const entry = busDoc.seats?.[sId]
              return (
                entry &&
                entry.state === 'HELD' &&
                (entry.holdExpiresAt ?? 0) > now &&
                entry.heldBy === auth.uid && entry.grp === grp
              )
            })
            if (matched) {
              isHeldInDb = true
              break
            }
          } catch {}
        }
      } catch {}

      if (!isHeldInDb && isProductionRuntime()) {
        throw new AppError(
          ErrorCodes.INVALID_SIGNATURE,
          'Seat hold session expired or invalid. Please reselect your seats.'
        )
      }
    }

    // Keep checkout within the authoritative seat hold window.
    const orderExpiresAt = initialExpiresAt

    // 4. Authoritative calculation of fare
    const finalRouteId = routeId || 'AHM_PUN'
    const finalTravelDate = travelDate || new Date().toISOString().slice(0, 10)
    const finalTripId = tripId || 'AHM_PUN_0600'
    let finalBusName = busName && !busName.includes('Uday Express') ? busName : 'Uday Bus'
    let perSeatPaise = 20000 // ₹200 default

    if (routeId && travelDate) {
      try {
        const availDoc = await AvailabilityRepository.getAvailabilityDoc(finalRouteId, finalTravelDate)
        if (tripId && availDoc?.trips?.[tripId]) {
          const tr = availDoc.trips[tripId]
          if (tr.fare) perSeatPaise = rupeesToPaise(tr.fare)
          if (tr.busName) finalBusName = tr.busName
        } else if (tripId && availDoc?.customTrips) {
          const ct = (availDoc.customTrips as any[]).find((t: any) => t.tripId === tripId)
          if (ct?.fare) perSeatPaise = rupeesToPaise(ct.fare)
          if (ct?.busName) finalBusName = ct.busName
        }
      } catch (err) {
        console.warn('[Create Order] Availability lookup warning:', err)
      }
    }

    const totalPaise = computeBookingTotal(perSeatPaise, passengers.length)

    // 5. Compute wallet split atomically inside Firestore transaction (eliminates TOCTOU race condition)
    let walletDebitPaise = 0
    let razorpayPaise = totalPaise

    if (useWallet) {
      const db = getAdminDb()
      await db.runTransaction(async (t) => {
        const wDoc = await WalletsRepository.getWalletDocInTx(t, auth.uid)
        const { activeHolds } = WalletsRepository.cleanActiveHolds(wDoc)
        let otherHeldPaise = 0
        for (const [existingGrp, hold] of Object.entries(activeHolds)) {
          if (existingGrp !== grp) {
            otherHeldPaise += hold.amountPaise
          }
        }
        const availableForThisOrder = Math.max(0, wDoc.balancePaise - otherHeldPaise)
        const split = splitPayment(totalPaise, availableForThisOrder)
        walletDebitPaise = split.walletDebitPaise
        razorpayPaise = split.razorpayPaise

        if (walletDebitPaise > 0) {
          WalletsRepository.placeHoldInTx(
            t,
            auth.uid,
            grp,
            walletDebitPaise,
            orderExpiresAt,
            wDoc
          )
        }
      })
    }

    // 6. Create external Razorpay order if razorpayPaise > 0 (roll back wallet hold on gateway error)
    let razorpayOrderId: string | undefined
    if (razorpayPaise > 0) {
      try {
        const rzpOrder = await createRazorpayOrder({
          amountPaise: razorpayPaise,
          receipt: grp.substring(0, 40),
          notes: {
            grp,
            uid: auth.uid,
            seats: seatIds.join(','),
          },
        })
        razorpayOrderId = rzpOrder.id
      } catch (rzpErr) {
        if (walletDebitPaise > 0) {
          await WalletsRepository.releaseHold(auth.uid, grp).catch(() => {})
        }
        throw rzpErr
      }
    }

    // 7. Persist Order document
    const nowIso = new Date().toISOString()
    const orderDoc: OrderDoc = {
      grp,
      uid: auth.uid,
      routeId: finalRouteId,
      tripId: finalTripId,
      travelDate: finalTravelDate,
      busName: finalBusName,
      seatIds,
      passengers: passengers.map((p) => ({
        seat: p.seat,
        name: p.name,
        age: p.age,
        gender: p.gender,
      })),
      pickup,
      drop,
      perSeatPaise,
      totalPaise,
      walletDebitPaise,
      razorpayPaise,
      status: 'CREATED',
      razorpayOrderId,
      holdExpiresAt: orderExpiresAt,
      holdExtended: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      schemaVersion: 1,
    }

    await OrdersRepository.createOrder(orderDoc)

    return NextResponse.json({
      grp,
      orderId: razorpayOrderId || 'INTERNAL_WALLET_ONLY',
      amount: razorpayPaise,
      currency: 'INR',
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || 'rzp_test_U00WmPMLownfgs',
      walletDebitPaise,
      razorpayPaise,
      totalPaise,
      expiresAt: orderExpiresAt,
    })
  } catch (err: unknown) {
    return AppError.fromUnknown(err).toResponse()
  }
})
