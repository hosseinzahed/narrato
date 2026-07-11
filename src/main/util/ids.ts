import { randomUUID, createHash } from 'node:crypto'

export function newId(): string {
  return randomUUID()
}

/** URL-safe, lowercase, hyphenated slug bounded to a sensible length. */
export function slugify(input: string, max = 60): string {
  const base = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
  return base.length > 0 ? base : 'post'
}

export function sha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex')
}
