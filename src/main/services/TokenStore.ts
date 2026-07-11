import { safeStorage } from 'electron'
import { readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from '../util/paths'
import { createLogger } from '../util/logger'

const log = createLogger('token')

/**
 * Persists the GitHub token obtained via the device-flow sign-in. The value is
 * encrypted at rest with Electron `safeStorage` (OS keychain / DPAPI) and never
 * written in plaintext. Narrato only holds a token when the user explicitly
 * signs in through the device flow; `gh` CLI / Copilot CLI auth is left to those
 * tools and observed separately.
 */
export class TokenStore {
  private cached: string | null | undefined

  private file(): string {
    return join(paths.userData(), 'auth', 'github.token.enc')
  }

  /** Returns the stored token, or null when none is persisted / decryptable. */
  get(): string | null {
    if (this.cached !== undefined) return this.cached
    const file = this.file()
    if (!existsSync(file)) {
      this.cached = null
      return null
    }
    try {
      if (!safeStorage.isEncryptionAvailable()) {
        log.warn('safeStorage encryption unavailable; ignoring stored token')
        this.cached = null
        return null
      }
      const buf = readFileSync(file)
      const token = safeStorage.decryptString(buf).trim()
      this.cached = token.length > 0 ? token : null
    } catch (error) {
      log.warn('failed to read stored token', error)
      this.cached = null
    }
    return this.cached
  }

  /** Encrypts and persists a token, or clears it when passed null. */
  set(token: string | null): void {
    const file = this.file()
    if (!token) {
      this.clear()
      return
    }
    if (!safeStorage.isEncryptionAvailable()) {
      // Keep it only in memory for this session rather than writing plaintext.
      log.warn('safeStorage unavailable; keeping token in memory only')
      this.cached = token
      return
    }
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, safeStorage.encryptString(token), { mode: 0o600 })
    this.cached = token
  }

  clear(): void {
    const file = this.file()
    try {
      if (existsSync(file)) rmSync(file)
    } catch (error) {
      log.warn('failed to remove stored token', error)
    }
    this.cached = null
  }
}
