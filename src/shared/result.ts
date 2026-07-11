import type { SerializedError } from './errors'

/**
 * Discriminated result envelope used for every IPC response. The renderer
 * never receives a thrown error across the bridge; it always receives a
 * {@link Result} it can narrow on `ok`.
 */
export type Result<T> = { ok: true; value: T } | { ok: false; error: SerializedError }

export function ok<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function err(error: SerializedError): Result<never> {
  return { ok: false, error }
}

/** Unwrap a result in the renderer, throwing a plain Error on failure. */
export function unwrap<T>(result: Result<T>): T {
  if (result.ok) return result.value
  const error = new Error(result.error.message) as Error & { code: string }
  error.code = result.error.code
  throw error
}
