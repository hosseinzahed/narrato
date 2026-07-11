import { describe, it, expect } from 'vitest'
import { slugify } from '@main/util/ids'

describe('slugify', () => {
  it('lowercases and hyphenates', () => {
    expect(slugify('Hello, World!')).toBe('hello-world')
  })

  it('strips diacritics', () => {
    expect(slugify('Crème brûlée')).toBe('creme-brulee')
  })

  it('trims leading/trailing separators and bounds length', () => {
    expect(slugify('  --Edge--  ')).toBe('edge')
    expect(slugify('a'.repeat(100)).length).toBeLessThanOrEqual(60)
  })

  it('falls back to "post" for empty results', () => {
    expect(slugify('!!!')).toBe('post')
  })
})
