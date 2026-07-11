import { describe, it, expect } from 'vitest'
import { parseModelJson } from '@main/services/generation/parseModelJson'

describe('parseModelJson', () => {
  it('parses plain JSON', () => {
    expect(parseModelJson('{"a":1}')).toEqual({ a: 1 })
  })

  it('strips ```json fences', () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 })
  })

  it('strips bare ``` fences', () => {
    expect(parseModelJson('```\n{"a":1}\n```')).toEqual({ a: 1 })
  })

  it('extracts a JSON object embedded in prose', () => {
    expect(parseModelJson('Sure! Here it is: {"a":1,"b":"}"} — done')).toEqual({ a: 1, b: '}' })
  })

  it('throws when no JSON object is present', () => {
    expect(() => parseModelJson('no json here')).toThrow()
  })
})
