import { z } from 'zod'
import { httpUrl } from './common'

/** Application colour theme. `system` follows the OS setting. */
export const themeMode = z.enum(['system', 'light', 'dark'])
export type ThemeMode = z.infer<typeof themeMode>

/** Emoji density in generated captions/slides. */
export const emojiLevel = z.enum(['none', 'subtle', 'expressive'])
export type EmojiLevel = z.infer<typeof emojiLevel>

/** Where the caption tells readers to find the source link. */
export const linkPlacement = z.enum(['in_post', 'first_comment'])
export type LinkPlacement = z.infer<typeof linkPlacement>

/** Built-in slide templates (constrained, on-brand, not a freeform editor). */
export const templateId = z.enum(['clean', 'bold', 'editorial'])
export type TemplateId = z.infer<typeof templateId>

/**
 * Author/brand identity stamped onto exported slides. Kept separate from the
 * app theme; slide rendering never reads app-theme tokens.
 */
export const branding = z.object({
  authorName: z.string().trim().max(120).default(''),
  authorHandle: z.string().trim().max(120).default(''),
  accentColor: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Must be a hex colour')
    .default('#2563eb'),
  /** Relative path (within userData) to an imported logo, if any. */
  logoPath: z.string().nullable().default(null)
})
export type Branding = z.infer<typeof branding>

/** Writing/style profile that shapes generation. */
export const styleProfile = z.object({
  audience: z.string().trim().max(200).default('Software professionals on LinkedIn'),
  voice: z.string().trim().max(200).default('Clear, credible, and concise'),
  emojiLevel: emojiLevel.default('subtle'),
  spellingLocale: z.enum(['en-US', 'en-GB']).default('en-US'),
  ctaStyle: z.string().trim().max(200).default('Invite a thoughtful comment'),
  hashtagCount: z.number().int().min(0).max(10).default(3),
  linkPlacement: linkPlacement.default('first_comment')
})
export type StyleProfile = z.infer<typeof styleProfile>

/**
 * Per-task model overrides. Each is a model id from the subscription's
 * `listModels()`, or `null` to defer to {@link Settings.defaultModel}.
 */
export const modelSelection = z.object({
  outline: z.string().nullable().default(null),
  caption: z.string().nullable().default(null),
  slides: z.string().nullable().default(null)
})
export type ModelSelection = z.infer<typeof modelSelection>

export const settings = z.object({
  schemaVersion: z.literal(1).default(1),
  theme: themeMode.default('system'),
  branding: branding.default({}),
  styleProfile: styleProfile.default({}),
  defaultTemplate: templateId.default('clean'),
  /** Default text-generation model id (null = SDK recommended default). */
  defaultModel: z.string().nullable().default(null),
  modelSelection: modelSelection.default({}),
  /** Feed refresh interval in minutes while the app is open (0 = manual only). */
  refreshIntervalMinutes: z.number().int().min(0).max(1440).default(60),
  refreshOnStartup: z.boolean().default(true)
})
export type Settings = z.infer<typeof settings>

/** Parse partial persisted settings, filling defaults for any missing field. */
export function parseSettings(input: unknown): Settings {
  return settings.parse(input ?? {})
}

export const updateSettingsInput = settings.partial().omit({ schemaVersion: true })
export type UpdateSettingsInput = z.infer<typeof updateSettingsInput>

/** Non-persisted view of resolved storage locations for the Settings screen. */
export const storageInfo = z.object({
  userDataPath: z.string(),
  postsPath: z.string(),
  databasePath: z.string(),
  postCount: z.number().int().nonnegative(),
  bytesUsed: z.number().nonnegative()
})
export type StorageInfo = z.infer<typeof storageInfo>

export { httpUrl }
