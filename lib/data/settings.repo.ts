import { getAdminDb } from '../firebase/admin'
import { firestoreMeter } from '../firebase/meter'
import {
  DEFAULT_HOME_STATS,
  DEFAULT_SETTINGS,
  type BusinessSettings,
  type HomeStatMetric,
} from '../config/site-settings'

export { DEFAULT_HOME_STATS, DEFAULT_SETTINGS, type BusinessSettings, type HomeStatMetric }

export class SettingsRepository {
  private static collectionName = 'settings'
  private static docId = 'business'

  static async getSettings(): Promise<BusinessSettings> {
    firestoreMeter.recordRead(this.collectionName, this.docId)
    const db = getAdminDb()
    try {
      const snap = await db.collection(this.collectionName).doc(this.docId).get()
      if (!snap.exists) {
        return { ...DEFAULT_SETTINGS }
      }
      const raw = (snap.data() || {}) as Partial<BusinessSettings>
      return {
        ...DEFAULT_SETTINGS,
        ...raw,
        homeStats:
          Array.isArray(raw.homeStats) && raw.homeStats.length > 0
            ? raw.homeStats
            : DEFAULT_HOME_STATS,
        cancellationPolicy: {
          ...DEFAULT_SETTINGS.cancellationPolicy,
          ...(raw.cancellationPolicy || {}),
        },
      }
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  static async updateSettings(settings: Partial<BusinessSettings>): Promise<BusinessSettings> {
    firestoreMeter.recordWrite(this.collectionName, this.docId)
    const db = getAdminDb()
    const current = await this.getSettings().catch(() => ({ ...DEFAULT_SETTINGS }))
    const now = new Date().toISOString()
    const merged: BusinessSettings = {
      ...DEFAULT_SETTINGS,
      ...current,
      ...settings,
      homeStats:
        Array.isArray(settings.homeStats) && settings.homeStats.length > 0
          ? settings.homeStats
          : Array.isArray(current.homeStats) && current.homeStats.length > 0
          ? current.homeStats
          : DEFAULT_HOME_STATS,
      cancellationPolicy: {
        ...DEFAULT_SETTINGS.cancellationPolicy,
        ...(current.cancellationPolicy || {}),
        ...(settings.cancellationPolicy || {}),
      },
      updatedAt: now,
    }
    await db.collection(this.collectionName).doc(this.docId).set(merged, { merge: true })
    return merged
  }
}
