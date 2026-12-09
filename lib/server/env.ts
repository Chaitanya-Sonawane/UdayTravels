import { AppError, ErrorCodes } from '@/lib/errors/app-error'

export function isVitestRuntime(): boolean {
  return process.env.VITEST === 'true' || process.env.NODE_ENV === 'test'
}

export function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' && !isVitestRuntime()
}

/**
 * Resolves a cryptographic signing secret from the first populated environment variable.
 * Fails closed in production if missing completely.
 */
export function resolveServerSecret(params: {
  envVars: string[]
  devFallback: string
  purpose: string
}): string {
  for (const key of params.envVars) {
    const raw = process.env[key]?.trim()
    if (raw) {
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
