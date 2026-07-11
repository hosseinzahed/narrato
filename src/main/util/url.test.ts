import { describe, it, expect } from 'vitest'
import { normalizeUrl } from '@main/util/url'

describe('normalizeUrl', () => {
  it('lowercases scheme and host and strips www', () => {
    expect(normalizeUrl('HTTPS://WWW.Example.com/Path')).toBe('https://example.com/Path')
  })

  it('removes tracking params and sorts the rest', () => {
    expect(normalizeUrl('https://ex.com/a?utm_source=x&b=2&a=1&fbclid=zz')).toBe(
      'https://ex.com/a?a=1&b=2'
    )
  })

  it('drops the fragment and default ports', () => {
    expect(normalizeUrl('https://ex.com:443/a#section')).toBe('https://ex.com/a')
    expect(normalizeUrl('http://ex.com:80/a')).toBe('http://ex.com/a')
  })

  it('strips a trailing slash on non-root paths but keeps root', () => {
    expect(normalizeUrl('https://ex.com/a/b/')).toBe('https://ex.com/a/b')
    expect(normalizeUrl('https://ex.com/')).toBe('https://ex.com/')
  })

  it('returns trimmed input for non-URLs', () => {
    expect(normalizeUrl('  not a url  ')).toBe('not a url')
  })
})
