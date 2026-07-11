import type { Db } from '../database'
import { parseSettings, settings, type Settings } from '@shared/domain/settings'

const KEY = 'app'

/** Persists the whole {@link Settings} object as JSON under a single key. */
export class SettingsRepo {
  constructor(private readonly db: Db) {}

  get(): Settings {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(KEY) as
      | { value: string }
      | undefined
    if (!row) return parseSettings(undefined)
    try {
      return parseSettings(JSON.parse(row.value))
    } catch {
      return parseSettings(undefined)
    }
  }

  save(next: Settings): Settings {
    const value = JSON.stringify(settings.parse(next))
    this.db
      .prepare(
        `INSERT INTO settings(key, value) VALUES(?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(KEY, value)
    return next
  }
}
