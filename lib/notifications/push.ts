import { createHash } from 'node:crypto'
import { getMessaging } from 'firebase-admin/messaging'
import { getAdminApp, getAdminDb } from '@/lib/firebase/admin'
import { firestoreMeter } from '@/lib/firebase/meter'
import { isVitestRuntime } from '@/lib/server/env'

export type PushActorRole = 'customer' | 'driver'

export interface DeviceTokenRecord {
  id: string
  actorKey: string
  role: PushActorRole
  fcmToken: string
  platform: 'android' | 'ios' | 'web'
  appId: string
  tripId?: string
  updatedAt: string
}

const COL_DEVICE_TOKENS = 'device_tokens'

function tokenDocId(role: PushActorRole, actorKey: string, fcmToken: string): string {
  const hash = createHash('sha256').update(fcmToken).digest('hex').slice(0, 12)
  const cleanActor = actorKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)
  return `${role}_${cleanActor}_${hash}`
}

/**
 * Registers or refreshes an Android/FCM device push token under Firestore `device_tokens`.
 */
export async function registerDevicePushToken(params: {
  actorKey: string
  role: PushActorRole
  fcmToken: string
  appId: string
  platform?: 'android' | 'ios' | 'web'
  tripId?: string
}): Promise<DeviceTokenRecord> {
  const fcmToken = params.fcmToken.trim()
  const docId = tokenDocId(params.role, params.actorKey, fcmToken)
  const record: DeviceTokenRecord = {
    id: docId,
    actorKey: params.actorKey,
    role: params.role,
    fcmToken,
    platform: params.platform || 'android',
    appId: params.appId,
    ...(params.tripId ? { tripId: params.tripId } : {}),
    updatedAt: new Date().toISOString(),
  }

  const db = getAdminDb()
  firestoreMeter.recordWrite(COL_DEVICE_TOKENS, docId)
  await db.collection(COL_DEVICE_TOKENS).doc(docId).set(record, { merge: true })
  return record
}

/**
 * Dispatches an FCM notification to all registered devices for the given actor (`uid` or driver `phone`).
 * Safe non-blocking helper: swallows network/offline errors so booking & boarding flows never fail.
 */
export async function sendPushToActor(params: {
  actorKey: string
  role: PushActorRole
  title: string
  body: string
  data?: Record<string, string>
}): Promise<{ sentCount: number }> {
  if (!params.actorKey) return { sentCount: 0 }

  try {
    const db = getAdminDb()
    firestoreMeter.recordRead(COL_DEVICE_TOKENS, `${params.role}_${params.actorKey}`)
    const snap = await db
      .collection(COL_DEVICE_TOKENS)
      .where('actorKey', '==', params.actorKey)
      .get()

    const tokens: string[] = []
    snap.forEach((doc) => {
      const d = doc.data() as Partial<DeviceTokenRecord>
      if (d.role === params.role && typeof d.fcmToken === 'string' && d.fcmToken.trim()) {
        tokens.push(d.fcmToken.trim())
      }
    })

    if (tokens.length === 0) return { sentCount: 0 }
    if (isVitestRuntime() || process.env.FIREBASE_OFFLINE === 'true' || process.env.USE_DEV_DB === 'true') {
      return { sentCount: tokens.length }
    }

    const messaging = getMessaging(getAdminApp())
    const response = await messaging.sendEachForMulticast({
      tokens,
      notification: {
        title: params.title,
        body: params.body,
      },
      data: params.data || {},
      android: {
        priority: 'high',
        notification: {
          channelId: params.role === 'driver' ? 'uday_driver_alerts' : 'uday_booking_updates',
          color: '#F8B018',
        },
      },
    })

    return { sentCount: response.successCount }
  } catch {
    return { sentCount: 0 }
  }
}

export async function sendBookingConfirmedPush(params: {
  uid: string
  ticketNo: string
  routeLabel: string
  travelDate: string
  seats: string[]
}): Promise<void> {
  await sendPushToActor({
    actorKey: params.uid,
    role: 'customer',
    title: `Ticket Confirmed: ${params.ticketNo}`,
    body: `${params.routeLabel} (${params.travelDate}) · Seats: ${params.seats.join(', ')}`,
    data: {
      type: 'TICKET_CONFIRMED',
      ticketNo: params.ticketNo,
      deepLink: `/ticket/${encodeURIComponent(params.ticketNo)}`,
    },
  })
}

export async function sendCancellationPush(params: {
  uid: string
  ticketNo: string
  refundRupees: number
  isPartial: boolean
}): Promise<void> {
  await sendPushToActor({
    actorKey: params.uid,
    role: 'customer',
    title: params.isPartial ? `Partial Cancellation: ${params.ticketNo}` : `Ticket Cancelled: ${params.ticketNo}`,
    body:
      params.refundRupees > 0
        ? `₹${params.refundRupees} credited to your Uday Travels Wallet.`
        : `Your cancellation for ${params.ticketNo} has been processed.`,
    data: {
      type: 'TICKET_CANCELLED',
      ticketNo: params.ticketNo,
      deepLink: `/ticket/${encodeURIComponent(params.ticketNo)}`,
    },
  })
}
