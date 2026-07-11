/**
 * Typed application error codes shared across process boundaries.
 *
 * Every failure that crosses IPC is mapped to one of these codes so the
 * renderer can react deterministically instead of parsing error strings.
 */
export const ERROR_CODES = [
  // Generic / infrastructure
  'UNKNOWN',
  'VALIDATION',
  'NOT_FOUND',
  'CONFLICT',
  'CANCELLED',
  'DISK',
  'DATABASE',
  'MIGRATION',
  // Network / fetching
  'NETWORK',
  'TIMEOUT',
  'BLOCKED_URL',
  'CONTENT_TYPE',
  'TOO_LARGE',
  // Feed / extraction
  'FEED_PARSE',
  'FEED_DISCOVERY',
  'EXTRACTION',
  'OPML_PARSE',
  // Authentication / Copilot
  'GH_CLI_MISSING',
  'GH_NOT_AUTHENTICATED',
  'COPILOT_SIGNIN_REQUIRED',
  'COPILOT_ENTITLEMENT',
  'ORG_POLICY',
  'NO_MODEL_AVAILABLE',
  // Generation / export
  'GENERATION',
  'SCHEMA_INVALID',
  'RENDER',
  'EXPORT'
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

/** Serializable error shape carried inside {@link Result} envelopes. */
export interface SerializedError {
  readonly code: ErrorCode
  readonly message: string
  /** Optional machine-readable context (never secrets). */
  readonly details?: Record<string, unknown>
}

/**
 * Application error with a stable {@link ErrorCode}. Use in the main process;
 * it serializes to {@link SerializedError} when crossing IPC.
 */
export class AppError extends Error {
  readonly code: ErrorCode
  readonly details: Record<string, unknown> | undefined

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.details = details
  }

  toSerialized(): SerializedError {
    return this.details !== undefined
      ? { code: this.code, message: this.message, details: this.details }
      : { code: this.code, message: this.message }
  }

  static from(error: unknown, fallback: ErrorCode = 'UNKNOWN'): AppError {
    if (error instanceof AppError) return error
    if (error instanceof Error) return new AppError(fallback, error.message)
    return new AppError(fallback, String(error))
  }
}
