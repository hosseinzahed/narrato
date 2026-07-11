import {
  mkdirSync,
  writeFileSync,
  renameSync,
  rmSync,
  statSync,
  readdirSync,
  existsSync
} from 'node:fs'
import { join, dirname } from 'node:path'
import { AppError } from '@shared/errors'

/** Ensure a directory exists (recursive). */
export function ensureDir(dir: string): void {
  mkdirSync(dir, { recursive: true })
}

/**
 * Atomically write a file: write to a temporary sibling then rename over the
 * target. Rename is atomic on the same filesystem, so readers never observe a
 * partially written file.
 */
export function writeFileAtomic(target: string, data: string | Buffer): void {
  ensureDir(dirname(target))
  const tmp = `${target}.tmp-${process.pid}-${Date.now()}`
  try {
    writeFileSync(tmp, data)
    renameSync(tmp, target)
  } catch (error) {
    try {
      rmSync(tmp, { force: true })
    } catch {
      /* ignore cleanup failure */
    }
    throw new AppError('DISK', `Failed to write ${target}: ${String(error)}`)
  }
}

export function writeJsonAtomic(target: string, value: unknown): void {
  writeFileAtomic(target, JSON.stringify(value, null, 2))
}

/** Recursively sum file sizes under a directory. Missing dir => 0. */
export function dirSize(dir: string): number {
  if (!existsSync(dir)) return 0
  let total = 0
  const stack: string[] = [dir]
  while (stack.length > 0) {
    const current = stack.pop()!
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else if (entry.isFile()) {
        try {
          total += statSync(full).size
        } catch {
          /* ignore */
        }
      }
    }
  }
  return total
}
