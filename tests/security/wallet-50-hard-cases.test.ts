import { afterEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createHmac } from 'node:crypto'
import {
  computeBookingTotal,
  MAX_PAISE_LIMIT,
  paiseToRupeesDisplay,
  rupeesToPaise,
  splitPayment,
  validatePaise,
} from '@/lib/money'
import { WalletsRepository } from '@/lib/data/wallets.repo'
import { getAdminDb } from '@/lib/firebase/admin'
import { AppError, ErrorCodes } from '@/lib/errors/app-error'
import { createLocalSessionToken } from '@/lib/auth/password'
import { signHoldToken, verifyHoldToken } from '@/lib/domain/seats/hold'
import { verifyPaymentSignature, verifyWebhookSignature } from '@/lib/payments/signature'
import { OrdersRepository } from '@/lib/data/orders.repo'
import { SeatsRepository } from '@/lib/data/seats.repo'
import { confirmBooking } from '@/lib/payments/confirm'
import { GET as walletGET } from '@/app/api/wallet/route'
import { POST as releaseHoldPOST } from '@/app/api/wallet/release-hold/route'
import { POST as createOrderPOST } from '@/app/api/payments/create-order/route'
import { POST as verifyPaymentPOST } from '@/app/api/payments/verify/route'

describe('50 Hardest Security Test Cases — Wallet & Payment Gateway', () => {
  const origEnv = { ...process.env }

  afterEach(() => {
    process.env = { ...origEnv }
    vi.restoreAllMocks()
  })

  // =========================================================================
  // CATEGORY 1: Strict Integer Paise & Money Tampering Prevention (Cases 1–10)
  // =========================================================================
  describe('Category 1: Money Arithmetic & Boundary Tampering (1–10)', () => {
    it('01. rejects negative paise values', () => {
      expect(() => validatePaise(-1)).toThrow(AppError)
      expect(() => validatePaise(-50000)).toThrow(AppError)
    })

    it('02. rejects fractional/floating-point paise amounts', () => {
      expect(() => validatePaise(199.99)).toThrow(AppError)
      expect(() => validatePaise(0.01)).toThrow(AppError)
      expect(() => validatePaise(1e-7)).toThrow(AppError)
    })

    it('03. rejects NaN, Infinity, and -Infinity', () => {
      expect(() => validatePaise(Number.NaN)).toThrow(AppError)
      expect(() => validatePaise(Number.POSITIVE_INFINITY)).toThrow(AppError)
      expect(() => validatePaise(Number.NEGATIVE_INFINITY)).toThrow(AppError)
    })

    it('04. rejects integer overflow and values above MAX_PAISE_LIMIT', () => {
      expect(() => validatePaise(Number.MAX_SAFE_INTEGER + 1)).toThrow(AppError)
      expect(() => validatePaise(MAX_PAISE_LIMIT + 1)).toThrow(AppError)
    })

    it('05. rejects type-juggling payloads (strings, objects, null, undefined, arrays)', () => {
      expect(() => validatePaise('20000')).toThrow(AppError)
      expect(() => validatePaise({ valueOf: () => 20000 })).toThrow(AppError)
      expect(() => validatePaise(null)).toThrow(AppError)
      expect(() => validatePaise(undefined)).toThrow(AppError)
      expect(() => validatePaise([20000])).toThrow(AppError)
    })

    it('06. rejects invalid rupee conversions and handles decimal precision without float drift', () => {
      expect(rupeesToPaise(19.99)).toBe(1999)
      expect(() => rupeesToPaise(-0.01)).toThrow(AppError)
      expect(() => rupeesToPaise(Number.NaN)).toThrow(AppError)
      expect(() => rupeesToPaise(10_000_001)).toThrow(AppError)
    })

    it('07. rejects invalid or overflow seat counts in computeBookingTotal', () => {
      expect(() => computeBookingTotal(20000, 0)).toThrow(AppError)
      expect(() => computeBookingTotal(20000, -3)).toThrow(AppError)
      expect(() => computeBookingTotal(20000, 2.5)).toThrow(AppError)
      expect(() => computeBookingTotal(20000, 100_000)).toThrow(AppError)
    })

    it('08. rejects negative inputs in splitPayment', () => {
      expect(() => splitPayment(-20000, 5000)).toThrow(AppError)
      expect(() => splitPayment(20000, -5000)).toThrow(AppError)
    })

    it('09. enforces strict zero-loss/zero-gain money conservation on splitPayment', () => {
      const s1 = splitPayment(60000, 19999)
      expect(s1.walletDebitPaise).toBe(19999)
      expect(s1.razorpayPaise).toBe(40001)
      expect(s1.walletDebitPaise + s1.razorpayPaise).toBe(60000)
    })

    it('10. refuses corrupted negative or float amounts in paiseToRupeesDisplay', () => {
      expect(() => paiseToRupeesDisplay(-100)).toThrow(AppError)
      expect(() => paiseToRupeesDisplay(100.5)).toThrow(AppError)
    })
  })

  // =========================================================================
  // CATEGORY 2: Wallet ACID Isolation, Path Traversal & Overdraft Traps (11–22)
  // =========================================================================
  describe('Category 2: Wallet ACID & Overdraft Defense (11–22)', () => {
    it('11. rejects empty or whitespace-only wallet UIDs', async () => {
      await expect(WalletsRepository.getWallet('')).rejects.toThrow(AppError)
      await expect(WalletsRepository.getWallet('   ')).rejects.toThrow(AppError)
    })

    it('12. blocks Firestore path-traversal characters in wallet UIDs', async () => {
      await expect(WalletsRepository.getWallet('../admin')).rejects.toThrow(AppError)
      await expect(WalletsRepository.getWallet('users/victim/secret')).rejects.toThrow(AppError)
    })

    it('13. rejects negative credit amount intended to invert balance or siphon funds', async () => {
      const db = getAdminDb()
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_13')
          WalletsRepository.creditInTx(t, 'w_hard_13', -50000, 'ADMIN_CREDIT', 'ref13', 'attack', doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('14. rejects zero-paise credit attempts (ledger spam protection)', async () => {
      const db = getAdminDb()
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_14')
          WalletsRepository.creditInTx(t, 'w_hard_14', 0, 'ADMIN_CREDIT', 'ref14', 'zero', doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('15. rejects credit pushing total wallet balance above MAX_PAISE_LIMIT', async () => {
      const db = getAdminDb()
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_15')
        WalletsRepository.creditInTx(t, 'w_hard_15', MAX_PAISE_LIMIT, 'ADMIN_CREDIT', 'cap15', 'max', doc)
      })
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_15')
          WalletsRepository.creditInTx(t, 'w_hard_15', 100, 'ADMIN_CREDIT', 'over15', 'overflow', doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('16. rejects zero or negative temporary wallet holds', async () => {
      const db = getAdminDb()
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_16')
          WalletsRepository.placeHoldInTx(t, 'w_hard_16', 'grp_16', 0, Date.now() + 60_000, doc)
        })
      ).rejects.toThrow(AppError)
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_16')
          WalletsRepository.placeHoldInTx(t, 'w_hard_16', 'grp_16', -500, Date.now() + 60_000, doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('17. rejects wallet hold with past or immediate expiration timestamp', async () => {
      const db = getAdminDb()
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_17')
        WalletsRepository.creditInTx(t, 'w_hard_17', 20000, 'ADMIN_CREDIT', 'seed17', 'seed', doc)
      })
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_17')
          WalletsRepository.placeHoldInTx(t, 'w_hard_17', 'grp_17', 10000, Date.now() - 1000, doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('18. rejects hold exceeding actual wallet balance', async () => {
      const db = getAdminDb()
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_18')
        WalletsRepository.creditInTx(t, 'w_hard_18', 15000, 'ADMIN_CREDIT', 'seed18', 'seed', doc)
      })
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, 'w_hard_18')
          WalletsRepository.placeHoldInTx(t, 'w_hard_18', 'grp_18', 20000, Date.now() + 60_000, doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('19. blocks concurrent double-spend across two tabs: Tab 2 cannot erase Tab 1 active hold', async () => {
      const db = getAdminDb()
      const uid = 'w_hard_19'
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.creditInTx(t, uid, 20000, 'ADMIN_CREDIT', 'seed19', 'seed', doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.placeHoldInTx(t, uid, 'grp_tab1', 20000, Date.now() + 120_000, doc)
      })
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, uid)
          WalletsRepository.placeHoldInTx(t, uid, 'grp_tab2', 20000, Date.now() + 120_000, doc)
        })
      ).rejects.toThrow(AppError)

      const wallet = await WalletsRepository.getWallet(uid)
      expect(wallet.activeHolds['grp_tab1']?.amountPaise).toBe(20000)
      expect(wallet.activeHolds['grp_tab2']).toBeUndefined()
      expect(wallet.availablePaise).toBe(0)
    })

    it('20. lazily purges expired holds so abandoned holds do not permanently freeze balance', async () => {
      const db = getAdminDb()
      const uid = 'w_hard_20'
      await db.collection('wallets').doc(uid).set({
        uid,
        balancePaise: 30000,
        activeHolds: {
          grp_expired: { grp: 'grp_expired', amountPaise: 30000, expiresAt: Date.now() - 5000 },
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      const wallet = await WalletsRepository.getWallet(uid)
      expect(wallet.availablePaise).toBe(30000)
      expect(wallet.activeHolds).toEqual({})
    })

    it('21. blocks finalizeDebitInTx if requested debit exceeds active hold cap on that grp', async () => {
      const db = getAdminDb()
      const uid = 'w_hard_21'
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.creditInTx(t, uid, 50000, 'ADMIN_CREDIT', 'seed21', 'seed', doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.placeHoldInTx(t, uid, 'grp_21', 10000, Date.now() + 120_000, doc)
      })
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, uid)
          WalletsRepository.finalizeDebitInTx(t, uid, 'grp_21', 25000, 'UT-21', doc)
        })
      ).rejects.toThrow(AppError)
    })

    it('22. rejects direct debitInTx against funds reserved by another active hold', async () => {
      const db = getAdminDb()
      const uid = 'w_hard_22'
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.creditInTx(t, uid, 25000, 'ADMIN_CREDIT', 'seed22', 'seed', doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.placeHoldInTx(t, uid, 'grp_22', 20000, Date.now() + 120_000, doc)
      })
      await expect(
        db.runTransaction(async (t) => {
          const doc = await WalletsRepository.getWalletDocInTx(t, uid)
          WalletsRepository.debitInTx(t, uid, 10000, 'ADMIN_DEBIT', 'ref22', 'steal held', doc)
        })
      ).rejects.toThrow(AppError)
    })
  })

  // =========================================================================
  // CATEGORY 3: Corrupted State, Ledger Integrity & API Scope Traps (23–30)
  // =========================================================================
  describe('Category 3: Corrupted State & API Scope Defense (23–30)', () => {
    it('23. halts getWalletDocInTx if stored wallet balance is negative or corrupted', async () => {
      const db = getAdminDb()
      await db.collection('wallets').doc('w_corrupt_23').set({
        uid: 'w_corrupt_23',
        balancePaise: -9999,
        activeHolds: {},
      })
      await expect(
        db.runTransaction(async (t) => {
          await WalletsRepository.getWalletDocInTx(t, 'w_corrupt_23')
        })
      ).rejects.toThrow(AppError)
    })

    it('24. deterministic ledger entry ID spend_<grp> records exact debit audit trail', async () => {
      const db = getAdminDb()
      const uid = 'w_hard_24'
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.creditInTx(t, uid, 40000, 'REFUND', 'UT24', 'Refund', doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.placeHoldInTx(t, uid, 'grp_24', 20000, Date.now() + 60_000, doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.finalizeDebitInTx(t, uid, 'grp_24', 20000, 'UT24-NEW', doc)
      })
      const ledgerSnap = await db.collection('wallets').doc(uid).collection('ledger').doc('spend_grp_24').get()
      expect(ledgerSnap.exists).toBe(true)
      expect(ledgerSnap.data()?.amountPaise).toBe(-20000)
      expect(ledgerSnap.data()?.balanceAfterPaise).toBe(20000)
    })

    it('25. blocks cross-user hold release via /api/wallet/release-hold', async () => {
      const db = getAdminDb()
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, 'w_victim_25')
        WalletsRepository.creditInTx(t, 'w_victim_25', 20000, 'ADMIN_CREDIT', 's25', 'seed', doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, 'w_victim_25')
        WalletsRepository.placeHoldInTx(t, 'w_victim_25', 'grp_victim_25', 20000, Date.now() + 60_000, doc)
      })

      const attackerTok = createLocalSessionToken('w_attacker_25')
      const res = await releaseHoldPOST(
        new Request('http://localhost/api/wallet/release-hold', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attackerTok}` },
          body: JSON.stringify({ grp: 'grp_victim_25' }),
        })
      )
      expect(res.status).toBe(200)
      const victimWallet = await WalletsRepository.getWallet('w_victim_25')
      expect(victimWallet.activeHolds['grp_victim_25']?.amountPaise).toBe(20000)
    })

    it('26. rejects /api/wallet/release-hold with injected balancePaise/uid fields (strict schema)', async () => {
      const tok = createLocalSessionToken('w_hard_26')
      const res = await releaseHoldPOST(
        new Request('http://localhost/api/wallet/release-hold', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ grp: 'grp_26', balancePaise: 999999, uid: 'victim' }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('27. rejects path-traversal grp value on /api/wallet/release-hold', async () => {
      const tok = createLocalSessionToken('w_hard_27')
      const res = await releaseHoldPOST(
        new Request('http://localhost/api/wallet/release-hold', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ grp: '../wallets/victim' }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('28. enforces 401 on unauthenticated GET /api/wallet and attaches Cache-Control: no-store', async () => {
      const unauth = await walletGET(new Request('http://localhost/api/wallet'))
      expect(unauth.status).toBe(401)
      expect(unauth.headers.get('Cache-Control')).toContain('no-store')
    })

    it('29. rejects tampered or forged Bearer tokens on GET /api/wallet', async () => {
      const res = await walletGET(
        new Request('http://localhost/api/wallet', {
          headers: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJ1aWQiOiJhZG1pbiJ9.' },
        })
      )
      expect(res.status).toBe(401)
    })

    it('30. ignores ?uid=victim query parameter spoofing on GET /api/wallet', async () => {
      const db = getAdminDb()
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, 'w_victim_30')
        WalletsRepository.creditInTx(t, 'w_victim_30', 80000, 'ADMIN_CREDIT', 's30', 'seed', doc)
      })
      const callerTok = createLocalSessionToken('w_caller_30')
      const res = await walletGET(
        new Request('http://localhost/api/wallet?uid=w_victim_30', {
          headers: { Authorization: `Bearer ${callerTok}` },
        })
      )
      expect(res.status).toBe(200)
      const json = await res.json()
      expect(json.uid).toBe('w_caller_30')
      expect(json.balancePaise).toBe(0)
    })
  })

  // =========================================================================
  // CATEGORY 4: Inspect / DevTools Client Payload Tampering (31–40)
  // =========================================================================
  describe('Category 4: Inspect & Payload Tampering Defense (31–40)', () => {
    const basePayload = {
      grp: 'hold_1796000000000_tamper',
      holdToken: 'dev_tok',
      useWallet: false,
      passengers: [{ seat: 'A1', name: 'Test User', age: 25, gender: 'male' }],
      contactMobile: '9890066580',
    }

    it('31. rejects create-order injecting manipulated amount: 100 via inspect/fetch', async () => {
      const tok = createLocalSessionToken('u_tamper_31')
      const res = await createOrderPOST(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ ...basePayload, amount: 100 }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('32. rejects create-order injecting walletDebitPaise, razorpayPaise, or totalPaise', async () => {
      const tok = createLocalSessionToken('u_tamper_32')
      const res = await createOrderPOST(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ ...basePayload, walletDebitPaise: 20000, razorpayPaise: 0, totalPaise: 1 }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('33. rejects create-order injecting status: CONFIRMED or uid override', async () => {
      const tok = createLocalSessionToken('u_tamper_33')
      const res = await createOrderPOST(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({ ...basePayload, status: 'CONFIRMED', uid: 'victim_uid' }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('34. rejects duplicate seat IDs in create-order passengers array', async () => {
      const tok = createLocalSessionToken('u_tamper_34')
      const res = await createOrderPOST(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({
            ...basePayload,
            passengers: [
              { seat: 'A1', name: 'One', age: 25, gender: 'male' },
              { seat: 'a1', name: 'Two', age: 26, gender: 'male' },
            ],
          }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('35. rejects taking over an existing order belonging to another user without valid holdToken', async () => {
      const now = Date.now()
      const grp = `hold_${now}_35`
      await OrdersRepository.createOrder({
        grp,
        uid: 'owner_35',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['B1'],
        passengers: [{ seat: 'B1', name: 'Owner', age: 30, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        holdExpiresAt: now + 300_000,
        holdExtended: true,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        schemaVersion: 1,
      })

      const thiefTok = createLocalSessionToken('thief_35')
      const res = await createOrderPOST(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${thiefTok}` },
          body: JSON.stringify({
            grp,
            holdToken: signHoldToken(grp, 'thief_35', ['B1'], now + 300_000),
            useWallet: false,
            passengers: [{ seat: 'B1', name: 'Thief', age: 30, gender: 'male' }],
            contactMobile: '9890066580',
          }),
        })
      )
      expect(res.status).toBe(403)
    })

    it('36. rejects dev_ and mock_ hold tokens in live production runtime', () => {
      ;(process.env as any).NODE_ENV = 'production'
      delete process.env.VITEST
      process.env.HOLD_SIGNING_SECRET = 'prod_signing_secret_minimum_32_chars'

      expect(verifyHoldToken('dev_bypass_token', 'grp_36', 'u_36', ['A1'], Date.now() + 60_000)).toBe(false)
      expect(verifyHoldToken('mock_bypass_token', 'grp_36', 'u_36', ['A1'], Date.now() + 60_000)).toBe(false)
    })

    it('37. rejects /api/payments/verify when injecting financial override fields (strict schema)', async () => {
      const tok = createLocalSessionToken('u_tamper_37')
      const res = await verifyPaymentPOST(
        new Request('http://localhost/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({
            grp: 'grp_37',
            razorpay_payment_id: 'pay_1',
            razorpay_order_id: 'ord_1',
            razorpay_signature: 'sig_1',
            amount: 100,
            status: 'CONFIRMED',
          }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('38. blocks /api/payments/verify on an order owned by another user', async () => {
      const now = Date.now()
      const grp = `grp_verify_38_${now}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'owner_38',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['C1'],
        passengers: [{ seat: 'C1', name: 'Owner', age: 30, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        razorpayOrderId: 'order_38',
        holdExpiresAt: now + 300_000,
        holdExtended: true,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        schemaVersion: 1,
      })

      const attackerTok = createLocalSessionToken('attacker_38')
      const res = await verifyPaymentPOST(
        new Request('http://localhost/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attackerTok}` },
          body: JSON.stringify({
            grp,
            razorpay_payment_id: 'pay_test_38',
            razorpay_order_id: 'order_38',
            razorpay_signature: 'mock_signature',
          }),
        })
      )
      expect(res.status).toBe(403)
    })

    it('39. rejects /api/payments/verify on Razorpay order_id mismatch', async () => {
      const now = Date.now()
      const grp = `grp_verify_39_${now}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'owner_39',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['C2'],
        passengers: [{ seat: 'C2', name: 'Owner', age: 30, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        razorpayOrderId: 'order_real_39',
        holdExpiresAt: now + 300_000,
        holdExtended: true,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        schemaVersion: 1,
      })

      const tok = createLocalSessionToken('owner_39')
      const res = await verifyPaymentPOST(
        new Request('http://localhost/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({
            grp,
            razorpay_payment_id: 'pay_test_39',
            razorpay_order_id: 'order_swapped_fake_39',
            razorpay_signature: 'mock_signature',
          }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('40. blocks cross-origin CSRF and oversized payloads on payment gateway endpoints', async () => {
      const tok = createLocalSessionToken('u_csrf_40')
      const csrfRes = await createOrderPOST(
        new Request('https://udaytravels.com/api/payments/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'https://evil-attacker.example.com',
            Authorization: `Bearer ${tok}`,
          },
          body: JSON.stringify(basePayload),
        })
      )
      expect(csrfRes.status).toBe(403)

      const oversizedBody = JSON.stringify({ ...basePayload, contactMobile: '9'.repeat(100_000) })
      const sizeRes = await createOrderPOST(
        new Request('http://localhost/api/payments/create-order', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': String(Buffer.byteLength(oversizedBody)),
            Authorization: `Bearer ${tok}`,
          },
          body: oversizedBody,
        })
      )
      expect(sizeRes.status).toBe(413)
    })
  })

  // =========================================================================
  // CATEGORY 5: Razorpay Replay, Order Swap & Fail-Closed Production Rules (41–50)
  // =========================================================================
  describe('Category 5: Gateway Signature Replay, Swap & Fail-Closed Invariants (41–50)', () => {
    it('41. rejects mock_signature in production /api/payments/verify when user is authenticated', async () => {
      ;(process.env as any).NODE_ENV = 'production'
      delete process.env.VITEST
      process.env.SESSION_SECRET = 'prod_session_secret_value_32chars'
      process.env.RAZORPAY_KEY_SECRET = 'prod_razorpay_secret_value_32chars'

      const now = Date.now()
      const grp = `grp_prod_41_${now}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'u_prod_41',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['D2'],
        passengers: [{ seat: 'D2', name: 'Prod', age: 25, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        razorpayOrderId: 'order_prod_41',
        holdExpiresAt: now + 300_000,
        holdExtended: true,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
        schemaVersion: 1,
      })

      const tok = createLocalSessionToken('u_prod_41')
      const res = await verifyPaymentPOST(
        new Request('https://udaytravels.com/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
          body: JSON.stringify({
            grp,
            razorpay_payment_id: 'pay_mock_41',
            razorpay_order_id: 'order_prod_41',
            razorpay_signature: 'mock_signature',
          }),
        })
      )
      expect(res.status).toBe(400)
    })

    it('42. rejects wrong-length, non-hex, and mismatched Razorpay signatures safely', () => {
      expect(
        verifyPaymentSignature({
          orderId: 'ord_42',
          paymentId: 'pay_42',
          signature: 'short_invalid',
          secret: 'sec_42',
        })
      ).toBe(false)
      expect(
        verifyPaymentSignature({
          orderId: 'ord_42',
          paymentId: 'pay_42',
          signature: 'zzzz'.repeat(16),
          secret: 'sec_42',
        })
      ).toBe(false)
    })

    it('43. rejects Razorpay webhook when raw body amount was tampered after signing', () => {
      const secret = 'whsec_43_test'
      const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { amount: 60000 } } } })
      const sig = createHmac('sha256', secret).update(body).digest('hex')
      expect(
        verifyWebhookSignature({
          rawBody: body.replace('60000', '100'),
          signature: sig,
          secret,
        })
      ).toBe(false)
    })

    it('44. disables pay_test_ and pay_U fallback captures strictly when NODE_ENV is production', async () => {
      ;(process.env as any).NODE_ENV = 'production'
      delete process.env.VITEST
      process.env.RAZORPAY_KEY_ID = 'rzp_live_FakeLiveIdForFailTest'
      process.env.RAZORPAY_KEY_SECRET = 'prod_rzp_live_secret_32_chars_min'

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { description: 'Not found' } }), { status: 404 })
      )

      const grp = `grp_prod_44_${Date.now()}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'u_prod_44',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['D3'],
        passengers: [{ seat: 'D3', name: 'Prod', age: 25, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        razorpayOrderId: 'order_prod_44',
        holdExpiresAt: Date.now() + 300_000,
        holdExtended: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      await expect(
        confirmBooking({ grp, paymentId: 'pay_Uforged44', source: 'VERIFY_API' })
      ).rejects.toThrow(AppError)
    })

    it('45. blocks cross-order payment replay where fetched payment.order_id mismatches stored razorpayOrderId', async () => {
      ;(process.env as any).NODE_ENV = 'production'
      delete process.env.VITEST
      process.env.RAZORPAY_KEY_ID = 'rzp_live_FakeLiveIdForSwapTest'
      process.env.RAZORPAY_KEY_SECRET = 'prod_rzp_live_secret_32_chars_min'

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'pay_other_order_45',
            order_id: 'order_CHEAP_ORDER_A',
            amount: 20000,
            currency: 'INR',
            status: 'captured',
          }),
          { status: 200 }
        )
      )

      const grp = `grp_swap_45_${Date.now()}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'u_swap_45',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['D4'],
        passengers: [{ seat: 'D4', name: 'Swap', age: 25, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        razorpayOrderId: 'order_EXPENSIVE_ORDER_B',
        holdExpiresAt: Date.now() + 300_000,
        holdExtended: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      await expect(
        confirmBooking({ grp, paymentId: 'pay_other_order_45', source: 'VERIFY_API' })
      ).rejects.toMatchObject({ code: ErrorCodes.AMOUNT_MISMATCH })
    })

    it('46. blocks non-INR captured payment currency in confirmBooking', async () => {
      ;(process.env as any).NODE_ENV = 'production'
      delete process.env.VITEST
      process.env.RAZORPAY_KEY_ID = 'rzp_live_FakeLiveIdForCurrTest'
      process.env.RAZORPAY_KEY_SECRET = 'prod_rzp_live_secret_32_chars_min'

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'pay_usd_46',
            order_id: 'order_usd_46',
            amount: 20000,
            currency: 'USD',
            status: 'captured',
          }),
          { status: 200 }
        )
      )

      const grp = `grp_curr_46_${Date.now()}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'u_curr_46',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['D5'],
        passengers: [{ seat: 'D5', name: 'Curr', age: 25, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 20000,
        status: 'CREATED',
        razorpayOrderId: 'order_usd_46',
        holdExpiresAt: Date.now() + 300_000,
        holdExtended: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      await expect(
        confirmBooking({ grp, paymentId: 'pay_usd_46', source: 'VERIFY_API' })
      ).rejects.toMatchObject({ code: ErrorCodes.AMOUNT_MISMATCH })
    })

    it('47. rejects corrupted order split invariant (walletDebit + razorpay !== totalPaise)', async () => {
      const grp = `grp_split_47_${Date.now()}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'u_split_47',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['E1'],
        passengers: [{ seat: 'E1', name: 'Split', age: 25, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 5000,
        razorpayPaise: 5000, // 5000 + 5000 !== 20000
        status: 'CREATED',
        holdExpiresAt: Date.now() + 300_000,
        holdExtended: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      await expect(confirmBooking({ grp, source: 'VERIFY_API' })).rejects.toMatchObject({
        code: ErrorCodes.AMOUNT_MISMATCH,
      })
    })

    it('48. blocks WALLET_ONLY free-ticket attempt when razorpayPaise is 0 without full wallet debit', async () => {
      const grp = `grp_free_48_${Date.now()}`
      await OrdersRepository.createOrder({
        grp,
        uid: 'u_free_48',
        routeId: 'AHM_PUN',
        tripId: 'AHM_PUN_0600',
        travelDate: '2026-12-20',
        busName: 'Uday Bus',
        seatIds: ['E2'],
        passengers: [{ seat: 'E2', name: 'Free', age: 25, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 0,
        razorpayPaise: 0,
        status: 'CREATED',
        holdExpiresAt: Date.now() + 300_000,
        holdExtended: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      await expect(confirmBooking({ grp, source: 'WALLET_ONLY' })).rejects.toMatchObject({
        code: ErrorCodes.AMOUNT_MISMATCH,
      })
    })

    it('49. confirms idempotently on duplicate confirmBooking without double-debiting wallet', async () => {
      const uid = `u_idem_49_${Date.now()}`
      const grp = `grp_idem_49_${Date.now()}`
      const date = '2026-12-22'
      const tripId = 'AHM_PUN_0600'
      const db = getAdminDb()

      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.creditInTx(t, uid, 50000, 'ADMIN_CREDIT', 'seed49', 'Seed', doc)
      })
      await db.runTransaction(async (t) => {
        const doc = await WalletsRepository.getWalletDocInTx(t, uid)
        WalletsRepository.placeHoldInTx(t, uid, grp, 20000, Date.now() + 300_000, doc)
      })
      await SeatsRepository.placeHold(tripId, date, ['E3'], uid, grp, Date.now() + 300_000)
      await db.collection('availability').doc(`AHM_PUN_${date}`).set({
        route: 'AHM_PUN',
        date,
        trips: { [tripId]: { booked: 1, totalSeats: 50 } },
      })
      await OrdersRepository.createOrder({
        grp,
        uid,
        routeId: 'AHM_PUN',
        tripId,
        travelDate: date,
        busName: 'Uday Bus',
        seatIds: ['E3'],
        passengers: [{ seat: 'E3', name: 'Idem', age: 29, gender: 'male' }],
        pickup: { name: 'Office', pickupTime: '06:00' },
        drop: { name: 'Wakadewadi' },
        perSeatPaise: 20000,
        totalPaise: 20000,
        walletDebitPaise: 20000,
        razorpayPaise: 0,
        status: 'CREATED',
        holdExpiresAt: Date.now() + 300_000,
        holdExtended: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        schemaVersion: 1,
      })

      const first = await confirmBooking({ grp, paymentId: 'INTERNAL_WALLET_ONLY', source: 'WALLET_ONLY' })
      const second = await confirmBooking({ grp, paymentId: 'INTERNAL_WALLET_ONLY', source: 'WALLET_ONLY' })
      expect(first.isNewConfirmation).toBe(true)
      expect(second.isNewConfirmation).toBe(false)
      expect(second.ticketNo).toBe(first.ticketNo)
      expect((await WalletsRepository.getWallet(uid)).balancePaise).toBe(30000)
    })

    it('50. locks down Firestore Security Rules against all client writes to wallets, ledger, orders, payments, bus_seats, and audit_logs', () => {
      const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8')
      expect(rules).toContain('match /wallets/{userId}')
      expect(rules).toContain('match /ledger/{entryId}')
      expect(rules).toContain('match /bus_seats/{docId}')
      expect(rules).toContain('match /audit_logs/{logId}')
      expect(rules).toContain('match /webhook_events/{eventId}')
      expect(rules).toContain('match /orders/{orderId}')
      expect(rules).toContain('match /payments/{paymentId}')
      const writeFalseCount = (rules.match(/allow write: if false;/g) || []).length
      expect(writeFalseCount).toBeGreaterThanOrEqual(7)
    })
  })
})
