import type { AuthStatus, ModelList } from '@shared/domain/auth'

export interface CompletionRequest {
  system: string
  prompt: string
  /** Model id to use, or null to defer to the SDK default. */
  model: string | null
  /** Abort signal for cancellation. */
  signal?: AbortSignal
}

/**
 * Narrow seam around the Copilot SDK so generation logic stays testable and the
 * SDK can evolve without leaking into domain/UI code. The MVP has exactly one
 * implementation (Copilot); no other providers are introduced.
 */
export interface GenerationGateway {
  getAuthStatus(): Promise<AuthStatus>
  listModels(refresh?: boolean): Promise<ModelList>
  /** Run a single-turn text completion and return the raw assistant text. */
  complete(request: CompletionRequest): Promise<string>
  /** Rebuild the underlying client, e.g. after the auth token changes. */
  reset(): Promise<void>
  dispose(): Promise<void>
}
