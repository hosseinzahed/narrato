import { describe, it, expect } from 'vitest'
import { generatedDraft, draft } from '@shared/domain/draft'

const valid = {
  summary: 'A concise one-sentence summary of the article.',
  archetype: 'problem_solution',
  hookVariants: ['Hook one', 'Hook two', 'Hook three'],
  caption: 'This is the caption body that fits within the limit.',
  hashtags: ['#ai', 'devtools'],
  cta: 'What would you add?',
  emoji: '🚀',
  slides: [
    { id: 's1', type: 'cover', title: 'Cover', body: 'Intro', accent: null, evidenceRefs: [] },
    { id: 's2', type: 'context', title: 'Context', body: 'Why', accent: null, evidenceRefs: ['e1'] },
    { id: 's3', type: 'takeaway', title: 'Takeaway', body: 'Do this', accent: null, evidenceRefs: [] }
  ],
  evidence: [{ id: 'e1', quote: 'A supporting quote from the source.' }]
}

describe('generatedDraft schema', () => {
  it('accepts a well-formed generation', () => {
    expect(generatedDraft.safeParse(valid).success).toBe(true)
  })

  it('rejects fewer than 3 slides', () => {
    const bad = { ...valid, slides: valid.slides.slice(0, 2) }
    expect(generatedDraft.safeParse(bad).success).toBe(false)
  })

  it('rejects more than 3 hook variants', () => {
    const bad = { ...valid, hookVariants: ['a', 'b', 'c', 'd'] }
    expect(generatedDraft.safeParse(bad).success).toBe(false)
  })

  it('rejects an over-long caption', () => {
    const bad = { ...valid, caption: 'x'.repeat(3001) }
    expect(generatedDraft.safeParse(bad).success).toBe(false)
  })

  it('draft requires schemaVersion and selectedHookIndex', () => {
    const full = { ...valid, schemaVersion: 1, selectedHookIndex: 0 }
    expect(draft.safeParse(full).success).toBe(true)
  })
})
