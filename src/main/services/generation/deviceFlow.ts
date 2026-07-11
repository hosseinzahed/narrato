import type { DeviceCodePrompt } from '@shared/domain/auth'
import { AppError } from '@shared/errors'
import { createLogger } from '../../util/logger'

const log = createLogger('device-flow')

const DEVICE_CODE_URL = 'https://github.com/login/device/code'
const ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token'

/**
 * Public OAuth client id used for the device flow. Defaults to the GitHub CLI's
 * published client id (device-flow enabled and Copilot-entitled). Overridable so
 * a dedicated Narrato OAuth app can be dropped in without code changes.
 */
const CLIENT_ID = process.env['NARRATO_GITHUB_CLIENT_ID'] ?? '178c6fc778ccc68e1d6a'
const SCOPE = process.env['NARRATO_GITHUB_SCOPE'] ?? 'read:user'

interface DeviceCodeResponse {
  device_code: string
  user_code: string
  verification_uri: string
  expires_in: number
  interval: number
}

interface AccessTokenResponse {
  access_token?: string
  error?: string
  error_description?: string
  interval?: number
}

async function postJson<T>(url: string, body: Record<string, string>, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal
  })
  if (!res.ok) {
    throw new AppError('NETWORK', `GitHub responded ${res.status} for ${url}`)
  }
  return (await res.json()) as T
}

const sleep = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(new AppError('CANCELLED', 'Sign-in cancelled'))
      },
      { once: true }
    )
  })

export interface DeviceFlowHandlers {
  /** Invoked once the user code + verification URL are known. */
  onPrompt: (prompt: DeviceCodePrompt) => void
}

/**
 * Runs the GitHub OAuth device flow end to end and resolves with an access
 * token. Emits the user code / verification URL via `onPrompt`, then polls for
 * completion, honouring `slow_down` and cancellation.
 */
export async function runDeviceFlow(
  handlers: DeviceFlowHandlers,
  signal: AbortSignal
): Promise<string> {
  if (signal.aborted) throw new AppError('CANCELLED', 'Sign-in cancelled')

  const start = await postJson<DeviceCodeResponse>(
    DEVICE_CODE_URL,
    { client_id: CLIENT_ID, scope: SCOPE },
    signal
  )
  if (!start.device_code || !start.user_code) {
    throw new AppError('COPILOT_SIGNIN_REQUIRED', 'GitHub did not return a device code.')
  }

  handlers.onPrompt({
    verificationUri: start.verification_uri,
    userCode: start.user_code,
    expiresInSeconds: start.expires_in
  })

  let intervalMs = Math.max(start.interval ?? 5, 1) * 1000
  const deadline = Date.now() + start.expires_in * 1000

  while (Date.now() < deadline) {
    await sleep(intervalMs, signal)
    const result = await postJson<AccessTokenResponse>(
      ACCESS_TOKEN_URL,
      {
        client_id: CLIENT_ID,
        device_code: start.device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code'
      },
      signal
    )

    if (result.access_token) {
      log.info('device flow completed successfully')
      return result.access_token
    }

    switch (result.error) {
      case 'authorization_pending':
        break
      case 'slow_down':
        intervalMs += (result.interval ? result.interval * 1000 : 5000)
        break
      case 'expired_token':
        throw new AppError('COPILOT_SIGNIN_REQUIRED', 'The sign-in code expired. Please try again.')
      case 'access_denied':
        throw new AppError('COPILOT_SIGNIN_REQUIRED', 'Sign-in was denied.')
      default:
        if (result.error) {
          throw new AppError(
            'COPILOT_SIGNIN_REQUIRED',
            result.error_description ?? `Sign-in failed: ${result.error}`
          )
        }
    }
  }

  throw new AppError('COPILOT_SIGNIN_REQUIRED', 'The sign-in code expired. Please try again.')
}
