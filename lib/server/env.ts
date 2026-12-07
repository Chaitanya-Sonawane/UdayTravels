import { AppError, ErrorCodes } from '@/lib/errors/app-error'

const PLACEHOLDER_SECRETS = new Set([
  'uday_admin_secret_2026',
  'uday_qr_secret_2026',
  'uday-travels-dev-session-signing-key-2026',
  'uday_dev_hold_secret_2026',
  'dummy_webhook_secret_for_tests',
  'N160Ry7FB4ByB1k0kvp4trEE',
  'changeme',
  'secret',
  'test-secret',
])

const warnedKeys = new Set<string>()

export function isVitestRuntime(): boolean {
  return process.env.VITEST === 'true' || process.env.NODE_ENV === 'test'
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' && !isVitestRuntime()
}

/**
 * Resolves a cryptographic signing secret from the first populated environment variable.
 * Fails closed in production if missing completely; warns once if configured with a known sample value.
 */
export function resolveServerSecret(params: {
  envVars: string[]
  devFallback: string
  purpose: string
}): string {
  for (const key of params.envVars) {
    const raw = process.env[key]?.trim()
    if (raw) {
      if (isProductionRuntime() && PLACEHOLDER_SECRETS.has(raw) && !warnedKeys.has(key)) {
        warnedKeys.add(key)
        console.warn(
          `[SECURITY_ADVISORY] ${key} (${params.purpose}) is using a sample value in production. Rotate it in Vercel Environment Variables.`
        )
      }
      return raw
    }
  }

  if (isProductionRuntime()) {
    throw new AppError(
      ErrorCodes.INTERNAL_ERROR,
      `Missing required production secret (${params.envVars.join(' or ')}) for ${params.purpose}.`
    )
  }

  return params.devFallback
}
