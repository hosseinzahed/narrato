import type { SettingsRepo } from '../db/repos/settingsRepo'
import {
  parseSettings,
  settings as settingsSchema,
  updateSettingsInput,
  type Settings,
  type UpdateSettingsInput
} from '@shared/domain/settings'

/** Reads and merges application settings. Validation is centralized in Zod. */
export class SettingsService {
  constructor(private readonly repo: SettingsRepo) {}

  get(): Settings {
    return this.repo.get()
  }

  update(input: UpdateSettingsInput): Settings {
    const patch = updateSettingsInput.parse(input)
    const current = this.repo.get()
    // Deep-merge nested objects so a partial update never wipes sibling fields.
    const merged = settingsSchema.parse({
      ...current,
      ...patch,
      branding: { ...current.branding, ...(patch.branding ?? {}) },
      styleProfile: { ...current.styleProfile, ...(patch.styleProfile ?? {}) },
      modelSelection: { ...current.modelSelection, ...(patch.modelSelection ?? {}) }
    })
    return this.repo.save(parseSettings(merged))
  }
}
