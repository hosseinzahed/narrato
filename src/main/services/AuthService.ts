import type { AuthStatus, ModelList } from '@shared/domain/auth'
import { AppError } from '@shared/errors'
import type { GenerationGateway } from './generation/GenerationGateway'
import type { TokenStore } from './TokenStore'
import { runDeviceFlow } from './generation/deviceFlow'
import { ghAuthToken } from './generation/ghCli'
import { appEvents } from '../events'
import { createLogger } from '../util/logger'

const log = createLogger('auth')

/**
 * Owns the sign-in experience for GitHub Copilot. The Copilot SDK exposes no
 * interactive login, so this service establishes a token out-of-band — reusing
 * an existing `gh` CLI login when present, otherwise running the GitHub OAuth
 * device flow — persists it encrypted via {@link TokenStore}, and rebuilds the
 * gateway so the runtime authenticates with it. It also observes status.
 */
export class AuthService {
  private cached: AuthStatus | null = null
  private inFlight: AbortController | null = null

  constructor(
    private readonly gateway: GenerationGateway,
    private readonly tokens: TokenStore
  ) {}

  async status(force = false): Promise<AuthStatus> {
    if (this.cached && !force) return this.cached
    const status = await this.gateway.getAuthStatus()
    const changed = !this.cached || !sameStatus(this.cached, status)
    this.cached = status
    // Only announce/log a genuine transition. `status()` is a read that many
    // renderer observers call on mount and on every `authStatusChanged` event;
    // emitting unconditionally would make those observers re-read and re-emit in
    // a tight loop (and spam the log). Emitting on change breaks that cycle.
    if (changed) {
      log.info(`auth status: ${status.state}${status.login ? ` (${status.login})` : ''}${status.message ? ` — ${status.message}` : ''}`)
      appEvents.emit('authStatusChanged', status)
    }
    return status
  }

  /**
   * Interactive sign-in. Reuses a `gh` CLI token if available; otherwise runs
   * the device flow, emitting a `deviceCodePrompt` for the UI. Persists the
   * resulting token, rebuilds the gateway, and returns the fresh status.
   */
  async signIn(): Promise<AuthStatus> {
    if (this.inFlight) {
      // A sign-in is already running; just report current state.
      return this.status()
    }
    const controller = new AbortController()
    this.inFlight = controller
    try {
      let token = await ghAuthToken()
      if (token) {
        log.info('reusing existing gh CLI token for sign-in')
      } else {
        log.info('starting GitHub device flow')
        token = await runDeviceFlow(
          { onPrompt: (prompt) => appEvents.emit('deviceCodePrompt', prompt) },
          controller.signal
        )
      }

      this.tokens.set(token)
      await this.gateway.reset()
      return this.status(true)
    } catch (error) {
      if (error instanceof AppError && error.code === 'CANCELLED') {
        log.info('sign-in cancelled by user')
        return this.status(true)
      }
      throw AppError.from(error, 'COPILOT_SIGNIN_REQUIRED')
    } finally {
      this.inFlight = null
    }
  }

  async cancelSignIn(): Promise<void> {
    this.inFlight?.abort()
  }

  /** Clears the stored token and rebuilds the gateway as signed-out. */
  async signOut(): Promise<AuthStatus> {
    this.inFlight?.abort()
    this.tokens.clear()
    await this.gateway.reset()
    return this.status(true)
  }

  async listModels(refresh = false): Promise<ModelList> {
    return this.gateway.listModels(refresh)
  }
}

/** Structural equality for an auth status, used to detect real transitions. */
function sameStatus(a: AuthStatus, b: AuthStatus): boolean {
  return (
    a.state === b.state &&
    a.login === b.login &&
    a.ghCliDetected === b.ghCliDetected &&
    a.message === b.message
  )
}
