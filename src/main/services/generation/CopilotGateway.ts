import { CopilotClient, approveAll, type ModelInfo as SdkModelInfo } from '@github/copilot-sdk'
import { AppError } from '@shared/errors'
import type { AuthState, AuthStatus, ModelList } from '@shared/domain/auth'
import { createLogger } from '../../util/logger'
import { detectGhCli, findCopilotCli } from './ghCli'
import type { CompletionRequest, GenerationGateway } from './GenerationGateway'

const log = createLogger('copilot')
const COMPLETION_TIMEOUT_MS = 120_000

/**
 * Copilot SDK implementation of {@link GenerationGateway}. Owns the client
 * lifecycle and never touches credentials — the bundled Copilot CLI and the
 * GitHub CLI own keychain storage; we only observe status and request login.
 */
export class CopilotGateway implements GenerationGateway {
  private client: CopilotClient | null = null
  private starting: Promise<CopilotClient> | null = null

  /**
   * @param getToken Resolves the GitHub token to authenticate the runtime with:
   *   a device-flow token if the user signed in, otherwise the local `gh` CLI
   *   token. Returns null when neither is available (runtime stays signed-out).
   *   Read lazily so a fresh sign-in takes effect after `reset()`.
   */
  constructor(private readonly getToken: () => Promise<string | null> = async () => null) {}

  private async ensureClient(): Promise<CopilotClient> {
    if (this.client) return this.client
    if (this.starting) return this.starting
    this.starting = (async () => {
      const token = await this.getToken()
      const cliPath = findCopilotCli()
      const client = new CopilotClient({
        logLevel: 'error',
        // Point the SDK at the native Copilot binary so it spawns an executable
        // directly. ELECTRON_RUN_AS_NODE is a safety net for the rare fallback
        // where a `.js` runtime is launched via `process.execPath` (electron.exe).
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: '1',
          ...(cliPath ? { COPILOT_CLI_PATH: cliPath } : {})
        },
        // Authenticate strictly with the token we resolved (gh CLI / device
        // flow) rather than ambient environment variables.
        useLoggedInUser: false,
        ...(token ? { gitHubToken: token } : {})
      })
      await client.start()
      this.client = client
      this.starting = null
      return client
    })().catch((error) => {
      this.starting = null
      throw new AppError('COPILOT_SIGNIN_REQUIRED', `Could not start Copilot runtime: ${String(error)}`)
    })
    return this.starting
  }

  /** Tear down the client so the next call rebuilds it with a refreshed token. */
  async reset(): Promise<void> {
    await this.dispose()
  }

  async getAuthStatus(): Promise<AuthStatus> {
    const ghCliDetected = detectGhCli()
    let client: CopilotClient
    try {
      client = await this.ensureClient()
    } catch (error) {
      return {
        state: 'error',
        login: null,
        ghCliDetected,
        message: error instanceof Error ? error.message : String(error)
      }
    }

    try {
      const status = await client.getAuthStatus()
      if (!status.isAuthenticated) {
        // Device-flow sign-in is available regardless of the gh CLI, so the
        // actionable state is always "sign in" rather than a missing-CLI dead end.
        return {
          state: 'signin_required',
          login: status.login ?? null,
          ghCliDetected,
          message: status.statusMessage ?? 'Sign in to GitHub Copilot to enable generation.'
        }
      }
      // Authenticated — confirm at least one usable model exists.
      const models = await this.listModels()
      const state: AuthState = models.models.length > 0 ? 'ready' : 'no_model'
      return {
        state,
        login: status.login ?? null,
        ghCliDetected,
        message: state === 'no_model' ? 'No models are available for this account.' : null
      }
    } catch (error) {
      return {
        state: 'error',
        login: null,
        ghCliDetected,
        message: error instanceof Error ? error.message : String(error)
      }
    }
  }

  async listModels(): Promise<ModelList> {
    const client = await this.ensureClient()
    let models: SdkModelInfo[]
    try {
      models = await client.listModels()
    } catch (error) {
      throw new AppError('NO_MODEL_AVAILABLE', `Could not list models: ${String(error)}`)
    }
    const usable = models.filter((m) => m.policy?.state !== 'disabled')
    return {
      models: usable.map((m) => ({
        id: m.id,
        name: m.name,
        supportsText: true
      })),
      defaultModelId: null
    }
  }

  async complete(request: CompletionRequest): Promise<string> {
    const client = await this.ensureClient()
    const session = await client.createSession({
      clientName: 'narrato',
      ...(request.model ? { model: request.model } : {}),
      onPermissionRequest: approveAll
    })

    const onAbort = (): void => {
      void session.abort()
    }
    request.signal?.addEventListener('abort', onAbort, { once: true })

    try {
      const prompt = `${request.system}\n\n---\n\n${request.prompt}`
      const result = await session.sendAndWait(prompt, COMPLETION_TIMEOUT_MS)
      if (request.signal?.aborted) throw new AppError('CANCELLED', 'Generation cancelled')
      const content = extractContent(result?.data?.content)
      if (!content.trim()) throw new AppError('GENERATION', 'The model returned an empty response')
      return content
    } catch (error) {
      if (error instanceof AppError) throw error
      throw new AppError('GENERATION', `Generation failed: ${String(error)}`)
    } finally {
      request.signal?.removeEventListener('abort', onAbort)
      try {
        await session.disconnect()
      } catch (error) {
        log.warn('session disconnect failed', error)
      }
    }
  }

  async dispose(): Promise<void> {
    if (this.client) {
      try {
        await this.client.stop()
      } catch (error) {
        log.warn('client stop failed', error)
      }
      this.client = null
    }
  }
}

/** Assistant content may be a string or an array of content parts. */
function extractContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        typeof part === 'string'
          ? part
          : typeof (part as { text?: unknown }).text === 'string'
            ? (part as { text: string }).text
            : ''
      )
      .join('')
  }
  return ''
}
