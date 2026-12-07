import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { AppError } from '@/lib/errors/app-error'

export function handleHireApiError(err: unknown, context: string): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message } },
      { status: err.statusCode }
    )
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: err.issues.map((i) => i.message).join(', '),
        },
      },
      { status: 400 }
    )
  }
  const msg = err instanceof Error ? err.message : 'Unexpected server error'
  console.error(`[${context}] Error:`, err)
  return NextResponse.json(
    { error: { code: 'INTERNAL_ERROR', message: msg } },
    { status: 500 }
  )
}
