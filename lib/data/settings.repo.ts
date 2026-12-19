import { getAdminDb } from '../firebase/admin'
import { firestoreMeter } from '../firebase/meter'
import {
  DEFAULT_HOME_STATS,
  DEFAULT_SETTINGS,
  type BusinessSettings,
  type HomeStatMetric,
} from '../config/site-settings'

export { DEFAULT_HOME_STATS, DEFAULT_SETTINGS, type BusinessSettings, type HomeStatMetric }

let cachedSettings: BusinessSettings | null = null
let cachedSettingsAt = 0
let inFlightSettingsPromise: Promise<BusinessSettings> | null = null
const SETTINGS_CACHE_TTL_MS = 15_000

export class SettingsRepository {
  private static collectionName = 'settings'
  private static docId = 'business'

  static async getSettings(): Promise<BusinessSettings> {
    const isTest = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test')
    const now = Date.now()
    if (!isTest && cachedSettings && now - cachedSettingsAt < SETTINGS_CACHE_TTL_MS) {
      return cachedSettings
    }
    if (!isTest && inFlightSettingsPromise) {
      return inFlightSettingsPromise
    }

    const load = (async (): Promise<BusinessSettings> => {
      firestoreMeter.recordRead(this.collectionName, this.docId)
      const db = getAdminDb()
      try {
        const snap = await db.collection(this.collectionName).doc(this.docId).get()
        if (!snap.exists) {
          const fallback = { ...DEFAULT_SETTINGS }
          cachedSettings = fallback
          cachedSettingsAt = Date.now()
          return fallback
        }
        const raw = (snap.data() || {}) as Partial<BusinessSettings>
        const legacyPhones = new Set(['+91 98900 66580', '9890066580', '+919890066580', '+91 98765 43210', '1800-209-8329'])
        const resolved: BusinessSettings = {
          ...DEFAULT_SETTINGS,
          ...raw,
          contactPhone:
            !raw.contactPhone || legacyPhones.has(raw.contactPhone.trim())
              ? DEFAULT_SETTINGS.contactPhone
              : raw.contactPhone,
          secondaryPhone:
            !raw.secondaryPhone || legacyPhones.has(raw.secondaryPhone.trim())
              ? ''
              : raw.secondaryPhone,
          whatsappNumber:
            !raw.whatsappNumber || legacyPhones.has(raw.whatsappNumber.trim())
              ? DEFAULT_SETTINGS.whatsappNumber
              : raw.whatsappNumber,
          emergencyHelpline:
            !raw.emergencyHelpline || legacyPhones.has(raw.emergencyHelpline.trim())
              ? DEFAULT_SETTINGS.emergencyHelpline
              : raw.emergencyHelpline,
          homeStats:
            Array.isArray(raw.homeStats) && raw.homeStats.length > 0
              ? raw.homeStats
              : DEFAULT_HOME_STATS,
          cancellationPolicy: {
            ...DEFAULT_SETTINGS.cancellationPolicy,
            ...(raw.cancellationPolicy || {}),
          },
        }
        cachedSettings = resolved
        cachedSettingsAt = Date.now()
        return resolved
      } catch {
        return cachedSettings || { ...DEFAULT_SETTINGS }
      } finally {
        inFlightSettingsPromise = null
      }
    })()

    if (!isTest) {
      inFlightSettingsPromise = load
    }
    return load
  }

  static async updateSettings(settings: Partial<BusinessSettings>): Promise<BusinessSettings> {
    firestoreMeter.recordWrite(this.collectionName, this.docId)
    const db = getAdminDb()
    cachedSettings = null
    cachedSettingsAt = 0
    inFlightSettingsPromise = null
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
    cachedSettings = merged
    cachedSettingsAt = Date.now()
    return merged
  }
}
