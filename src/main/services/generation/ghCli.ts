import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { delimiter, join, sep } from 'node:path'

const execFileAsync = promisify(execFile)
const require = createRequire(import.meta.url)

/**
 * Detects the GitHub CLI without invoking a shell. Scans PATH for a `gh`
 * executable so we can surface an accurate "GitHub CLI installed" diagnostic.
 */
export function detectGhCli(): boolean {
  return Boolean(findOnPath('gh'))
}

/**
 * Resolves an executable on PATH, returning its absolute path or null. Used to
 * locate the `gh` and `copilot` CLIs without invoking a shell.
 */
export function findOnPath(name: string): string | null {
  const pathValue = process.env.PATH ?? ''
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : ['']
  for (const dir of pathValue.split(delimiter)) {
    if (!dir) continue
    for (const ext of exts) {
      const candidate = join(dir, `${name}${ext}`)
      if (existsSync(candidate)) return candidate
    }
  }
  return null
}

/**
 * Locates the GitHub Copilot CLI runtime to hand to the SDK. Prefers the real
 * native binary bundled in the platform package (`@github/copilot-<os>-<arch>`,
 * whose "." export is `copilot.exe`) so the SDK spawns an executable directly
 * rather than running its bundled `.js` server through Electron. Falls back to a
 * `copilot` launcher on PATH. Returns null when none is found.
 */
export function findCopilotCli(): string | null {
  const pkg = `@github/copilot-${process.platform}-${process.arch}`
  try {
    let exe = require.resolve(pkg)
    // In a packaged app the resolved path points inside `app.asar`, but the
    // binary is unpacked (see asarUnpack) and must be spawned from the
    // `app.asar.unpacked` mirror — Node's spawn cannot execute from an archive.
    if (exe.includes(`app.asar${sep}`) && !exe.includes('app.asar.unpacked')) {
      const unpacked = exe.replace(`app.asar${sep}`, `app.asar.unpacked${sep}`)
      if (existsSync(unpacked)) exe = unpacked
    }
    if (existsSync(exe)) return exe
  } catch {
    // Platform package not installed; fall through to PATH lookup.
  }
  return findOnPath('copilot')
}

export interface GhAuthResult {
  authenticated: boolean
  login: string | null
  message: string | null
}

/**
 * Runs `gh auth status` with an argument array (never a shell string) to read
 * authentication state. Narrato never requests or stores the token itself.
 */
export async function ghAuthStatus(): Promise<GhAuthResult> {
  try {
    const { stdout, stderr } = await execFileAsync(
      'gh',
      ['auth', 'status', '--hostname', 'github.com'],
      { timeout: 8000, windowsHide: true }
    )
    const text = `${stdout}\n${stderr}`
    const login = /account (\S+)/i.exec(text)?.[1] ?? /Logged in to \S+ as (\S+)/i.exec(text)?.[1] ?? null
    return { authenticated: true, login, message: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { authenticated: false, login: null, message }
  }
}

/**
 * Reads an existing token from the GitHub CLI (`gh auth token`) without a shell.
 * Lets Narrato reuse a login the user already established via `gh auth login`
 * instead of forcing a fresh device flow. Returns null when unavailable.
 */
export async function ghAuthToken(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('gh', ['auth', 'token', '--hostname', 'github.com'], {
      timeout: 8000,
      windowsHide: true
    })
    const token = stdout.trim()
    return token.length > 0 ? token : null
  } catch {
    return null
  }
}
