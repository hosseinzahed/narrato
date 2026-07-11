import { z } from 'zod'

/** High-level authentication status surfaced to the onboarding UI. */
export const authState = z.enum([
  'checking',
  'ready', // SDK usable with at least one model
  'gh_cli_missing',
  'gh_not_authenticated',
  'signin_required', // Copilot device-flow sign-in needed
  'entitlement_missing',
  'org_policy_denied',
  'no_model',
  'error'
])
export type AuthState = z.infer<typeof authState>

export const authStatus = z.object({
  state: authState,
  /** Signed-in GitHub login, when known. */
  login: z.string().nullable(),
  /** Whether the `gh` CLI binary was detected. */
  ghCliDetected: z.boolean(),
  message: z.string().nullable()
})
export type AuthStatus = z.infer<typeof authStatus>

/** In-progress device-flow prompt for the sign-in UI. */
export const deviceCodePrompt = z.object({
  verificationUri: z.string().url(),
  userCode: z.string(),
  expiresInSeconds: z.number().int().positive()
})
export type DeviceCodePrompt = z.infer<typeof deviceCodePrompt>

export const modelInfo = z.object({
  id: z.string(),
  name: z.string(),
  /** Whether the model advertises capabilities relevant to text generation. */
  supportsText: z.boolean().default(true)
})
export type ModelInfo = z.infer<typeof modelInfo>

export const modelList = z.object({
  models: z.array(modelInfo),
  /** Resolved default model id (SDK recommended), if any. */
  defaultModelId: z.string().nullable()
})
export type ModelList = z.infer<typeof modelList>
