import { getAdminDb } from '../firebase/admin'
import { firestoreMeter } from '../firebase/meter'
import { AppError, ErrorCodes } from '../errors/app-error'
import {
  WalletDoc,
  WalletHoldItem,
  LedgerEntry,
  LedgerEntryType,
} from '../schemas/wallet.schema'
import { MAX_PAISE_LIMIT, validatePaise } from '../money'

function assertValidWalletUid(uid: string): string {
  if (typeof uid !== 'string') {
    throw new AppError(ErrorCodes.INVALID_INPUT, 'Wallet user UID must be a string')
  }
  const clean = uid.trim()
  if (!clean || clean.length > 128 || clean.includes('/') || clean.includes('..')) {
    throw new AppError(ErrorCodes.INVALID_INPUT, 'Invalid wallet user identifier')
  }
  return clean
}

function assertValidReference(val: string, label: string): string {
  if (typeof val !== 'string' || !val.trim() || val.trim().length > 128 || val.includes('/')) {
    throw new AppError(ErrorCodes.INVALID_INPUT, `Invalid ${label}`)
  }
  return val.trim()
}

export class WalletsRepository {
  /**
   * Lazily computes active hold sum and available balance.
   * Discards expired, corrupted, or negative holds safely.
   */
  static cleanActiveHolds(wallet: WalletDoc, now = Date.now()): {
    activeHolds: Record<string, WalletHoldItem>
    heldPaise: number
  } {
    const active: Record<string, WalletHoldItem> = {}
    let heldPaise = 0

    for (const [grp, hold] of Object.entries(wallet.activeHolds || {})) {
      if (
        hold &&
        typeof hold.amountPaise === 'number' &&
        Number.isSafeInteger(hold.amountPaise) &&
        hold.amountPaise > 0 &&
        typeof hold.expiresAt === 'number' &&
        hold.expiresAt > now
      ) {
        active[grp] = hold
        heldPaise += hold.amountPaise
      }
    }

    return { activeHolds: active, heldPaise }
  }

  static async getWallet(uid: string): Promise<{
    balancePaise: number
    availablePaise: number
    activeHolds: Record<string, WalletHoldItem>
  }> {
    const safeUid = assertValidWalletUid(uid)
    firestoreMeter.recordRead('wallets', safeUid)
    const db = getAdminDb()
    const snap = await db.collection('wallets').doc(safeUid).get()
    if (!snap.exists) {
      return {
        balancePaise: 0,
        availablePaise: 0,
        activeHolds: {},
      }
    }

    const doc = snap.data() as WalletDoc
    const safeBalance =
      typeof doc.balancePaise === 'number' &&
      Number.isSafeInteger(doc.balancePaise) &&
      doc.balancePaise >= 0
        ? doc.balancePaise
        : 0

    const { activeHolds, heldPaise } = this.cleanActiveHolds(doc)
    const availablePaise = Math.max(0, safeBalance - heldPaise)

    return {
      balancePaise: safeBalance,
      availablePaise,
      activeHolds,
    }
  }

  static async getLedger(uid: string, limitCount = 20): Promise<LedgerEntry[]> {
    const safeUid = assertValidWalletUid(uid)
    const safeLimit = Math.min(100, Math.max(1, Math.floor(Number(limitCount) || 20)))
    try {
      firestoreMeter.recordRead('wallets_ledger', safeUid)
      const db = getAdminDb()
      const snap = await db
        .collection('wallets')
        .doc(safeUid)
        .collection('ledger')
        .orderBy('createdAt', 'desc')
        .limit(safeLimit)
        .get()
      if (snap.empty) return []
      return snap.docs.map((doc) => doc.data() as LedgerEntry)
    } catch {
      return []
    }
  }

  static async getWalletDocInTx(
    t: FirebaseFirestore.Transaction,
    uid: string
  ): Promise<WalletDoc> {
    const safeUid = assertValidWalletUid(uid)
    firestoreMeter.recordRead('wallets', safeUid)
    const db = getAdminDb()
    const docRef = db.collection('wallets').doc(safeUid)
    const snap = await t.get(docRef)
    if (!snap.exists) {
      const now = new Date().toISOString()
      return {
        uid: safeUid,
        balancePaise: 0,
        activeHolds: {},
        createdAt: now,
        updatedAt: now,
        schemaVersion: 1,
      }
    }
    const raw = snap.data() as WalletDoc
    if (
      typeof raw.balancePaise !== 'number' ||
      !Number.isSafeInteger(raw.balancePaise) ||
      raw.balancePaise < 0
    ) {
      throw new AppError(
        ErrorCodes.INTERNAL_ERROR,
        'Corrupted wallet balance state detected; mutation halted for safety.'
      )
    }
    return raw
  }

  /**
   * Places a temporary hold on the user's wallet store credit balance.
   * Strictly enforces available balance = balancePaise - sum(other non-expired active holds)
   * so concurrent checkouts cannot double-spend the same balance.
   */
  static placeHoldInTx(
    t: FirebaseFirestore.Transaction,
    uid: string,
    grp: string,
    amountPaise: number,
    expiresAt: number,
    currentDoc: WalletDoc
  ): void {
    const safeUid = assertValidWalletUid(uid)
    const safeGrp = assertValidReference(grp, 'hold group ID')
    validatePaise(amountPaise, 'Hold amountPaise', { positive: true })

    if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      throw new AppError(ErrorCodes.HOLD_EXPIRED, 'Wallet hold expiry must be in the future')
    }

    const { activeHolds } = this.cleanActiveHolds(currentDoc)

    // Exclude only this grp's own previous hold if updating/extending
    let otherHeldPaise = 0
    for (const [existingGrp, hold] of Object.entries(activeHolds)) {
      if (existingGrp !== safeGrp) {
        otherHeldPaise += hold.amountPaise
      }
    }

    const available = currentDoc.balancePaise - otherHeldPaise
    if (available < amountPaise) {
      throw new AppError(
        ErrorCodes.INSUFFICIENT_WALLET,
        `Insufficient available wallet balance. Available: ${Math.max(0, available)} paise, requested: ${amountPaise} paise`
      )
    }

    activeHolds[safeGrp] = {
      grp: safeGrp,
      amountPaise,
      expiresAt,
    }

    const isoNow = new Date().toISOString()
    const db = getAdminDb()
    const docRef = db.collection('wallets').doc(safeUid)

    firestoreMeter.recordWrite('wallets', safeUid)
    t.set(
      docRef,
      {
        uid: safeUid,
        balancePaise: currentDoc.balancePaise,
        activeHolds,
        updatedAt: isoNow,
        createdAt: currentDoc.createdAt || isoNow,
        schemaVersion: 1,
      },
      { merge: true }
    )
  }

  /**
   * Releases a temporary hold without debiting balance.
   */
  static releaseHoldInTx(
    t: FirebaseFirestore.Transaction,
    uid: string,
    grp: string,
    currentDoc: WalletDoc
  ): void {
    const safeUid = assertValidWalletUid(uid)
    const safeGrp = assertValidReference(grp, 'hold group ID')
    const { activeHolds } = this.cleanActiveHolds(currentDoc)
    if (activeHolds[safeGrp]) {
      delete activeHolds[safeGrp]
      const isoNow = new Date().toISOString()
      const db = getAdminDb()
      const docRef = db.collection('wallets').doc(safeUid)
      firestoreMeter.recordWrite('wallets', safeUid)
      t.set(
        docRef,
        {
          activeHolds,
          updatedAt: isoNow,
        },
        { merge: true }
      )
    }
  }

  static async releaseHold(uid: string, grp: string): Promise<void> {
    const safeUid = assertValidWalletUid(uid)
    const safeGrp = assertValidReference(grp, 'hold group ID')
    const db = getAdminDb()
    await db.runTransaction(async (t) => {
      const wDoc = await this.getWalletDocInTx(t, safeUid)
      this.releaseHoldInTx(t, safeUid, safeGrp, wDoc)
    })
  }

  /**
   * Finalizes wallet debit on confirmed booking: enforces active hold cap when held,
   * decrements balance atomically without underflow, and writes an immutable spend_<grp> ledger entry.
   */
  static finalizeDebitInTx(
    t: FirebaseFirestore.Transaction,
    uid: string,
    grp: string,
    amountPaise: number,
    referenceId: string,
    currentDoc: WalletDoc
  ): void {
    const safeUid = assertValidWalletUid(uid)
    const safeGrp = assertValidReference(grp, 'hold group ID')
    const safeRef = assertValidReference(referenceId, 'referenceId')
    validatePaise(amountPaise, 'Debit amountPaise', { positive: true })

    if (currentDoc.balancePaise < amountPaise) {
      throw new AppError(
        ErrorCodes.INSUFFICIENT_WALLET,
        `Cannot debit wallet: balance ${currentDoc.balancePaise} < amount ${amountPaise}`
      )
    }

    const { activeHolds } = this.cleanActiveHolds(currentDoc)
    const grpHold = activeHolds[safeGrp]
    if (grpHold && grpHold.amountPaise < amountPaise) {
      throw new AppError(
        ErrorCodes.WALLET_HOLD_FAILED,
        `Wallet debit (${amountPaise}) exceeds held amount (${grpHold.amountPaise}) for ${safeGrp}`
      )
    }
    // Also ensure unheld portion used by other concurrent active holds cannot be spent here
    let otherHeldPaise = 0
    for (const [k, h] of Object.entries(activeHolds)) {
      if (k !== safeGrp) otherHeldPaise += h.amountPaise
    }
    if (currentDoc.balancePaise - otherHeldPaise < amountPaise) {
      throw new AppError(
        ErrorCodes.INSUFFICIENT_WALLET,
        'Insufficient unheld wallet balance for confirmation.'
      )
    }

    delete activeHolds[safeGrp]

    const balanceBeforePaise = currentDoc.balancePaise
    const balanceAfterPaise = balanceBeforePaise - amountPaise
    validatePaise(balanceAfterPaise, 'Updated balancePaise')

    const isoNow = new Date().toISOString()
    const db = getAdminDb()
    const walletRef = db.collection('wallets').doc(safeUid)

    firestoreMeter.recordWrite('wallets', safeUid)
    t.set(
      walletRef,
      {
        uid: safeUid,
        balancePaise: balanceAfterPaise,
        activeHolds,
        updatedAt: isoNow,
      },
      { merge: true }
    )

    // Write deterministic append-only ledger entry keyed by grp to prevent duplicate debits
    const entryId = `spend_${safeGrp}`
    const ledgerRef = walletRef.collection('ledger').doc(entryId)
    const ledgerEntry: LedgerEntry = {
      entryId,
      uid: safeUid,
      type: 'BOOKING_PAYMENT',
      amountPaise: -amountPaise,
      balanceBeforePaise,
      balanceAfterPaise,
      referenceId: safeRef,
      description: `Payment for booking ${safeRef}`,
      createdAt: isoNow,
      schemaVersion: 1,
    }

    firestoreMeter.recordWrite('wallets_ledger', `${safeUid}_${entryId}`)
    t.set(ledgerRef, ledgerEntry)
  }

  /**
   * Credits wallet with store credit (e.g. from cancellation or admin credit).
   * Enforces strictly positive integer paise and safe max balance cap.
   */
  static creditInTx(
    t: FirebaseFirestore.Transaction,
    uid: string,
    amountPaise: number,
    type: LedgerEntryType,
    referenceId: string,
    description: string,
    currentDoc: WalletDoc
  ): void {
    const safeUid = assertValidWalletUid(uid)
    const safeRef = assertValidReference(referenceId, 'credit referenceId')
    validatePaise(amountPaise, 'credit amountPaise', { positive: true })

    const balanceBeforePaise = currentDoc.balancePaise
    const balanceAfterPaise = balanceBeforePaise + amountPaise
    validatePaise(balanceAfterPaise, 'Wallet balance after credit', { maxPaise: MAX_PAISE_LIMIT })

    const { activeHolds } = this.cleanActiveHolds(currentDoc)

    const isoNow = new Date().toISOString()
    const db = getAdminDb()
    const walletRef = db.collection('wallets').doc(safeUid)

    firestoreMeter.recordWrite('wallets', safeUid)
    t.set(
      walletRef,
      {
        uid: safeUid,
        balancePaise: balanceAfterPaise,
        activeHolds,
        updatedAt: isoNow,
        createdAt: currentDoc.createdAt || isoNow,
        schemaVersion: 1,
      },
      { merge: true }
    )

    const entryId = `${type.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    const ledgerRef = walletRef.collection('ledger').doc(entryId)
    const ledgerEntry: LedgerEntry = {
      entryId,
      uid: safeUid,
      type,
      amountPaise,
      balanceBeforePaise,
      balanceAfterPaise,
      referenceId: safeRef,
      description: String(description || type).slice(0, 240),
      createdAt: isoNow,
      schemaVersion: 1,
    }

    firestoreMeter.recordWrite('wallets_ledger', `${safeUid}_${entryId}`)
    t.set(ledgerRef, ledgerEntry)
  }

  /**
   * Debits wallet directly (e.g. admin debit). Rejects overdrafts and non-positive amounts.
   */
  static debitInTx(
    t: FirebaseFirestore.Transaction,
    uid: string,
    amountPaise: number,
    type: LedgerEntryType,
    referenceId: string,
    description: string,
    currentDoc: WalletDoc
  ): void {
    const safeUid = assertValidWalletUid(uid)
    const safeRef = assertValidReference(referenceId, 'debit referenceId')
    validatePaise(amountPaise, 'debit amountPaise', { positive: true })

    const { activeHolds, heldPaise } = this.cleanActiveHolds(currentDoc)
    const availableBalance = currentDoc.balancePaise - heldPaise

    if (currentDoc.balancePaise < amountPaise || availableBalance < amountPaise) {
      throw new AppError(
        ErrorCodes.INSUFFICIENT_WALLET,
        `Cannot debit: available balance ${Math.max(0, availableBalance)} < amount ${amountPaise}`
      )
    }

    const balanceBeforePaise = currentDoc.balancePaise
    const balanceAfterPaise = balanceBeforePaise - amountPaise
    validatePaise(balanceAfterPaise, 'Wallet balance after debit')

    const isoNow = new Date().toISOString()
    const db = getAdminDb()
    const walletRef = db.collection('wallets').doc(safeUid)

    firestoreMeter.recordWrite('wallets', safeUid)
    t.set(
      walletRef,
      {
        uid: safeUid,
        balancePaise: balanceAfterPaise,
        activeHolds,
        updatedAt: isoNow,
      },
      { merge: true }
    )

    const entryId = `${type.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    const ledgerRef = walletRef.collection('ledger').doc(entryId)
    const ledgerEntry: LedgerEntry = {
      entryId,
      uid: safeUid,
      type,
      amountPaise: -amountPaise,
      balanceBeforePaise,
      balanceAfterPaise,
      referenceId: safeRef,
      description: String(description || type).slice(0, 240),
      createdAt: isoNow,
      schemaVersion: 1,
    }

    firestoreMeter.recordWrite('wallets_ledger', `${safeUid}_${entryId}`)
    t.set(ledgerRef, ledgerEntry)
  }
}
