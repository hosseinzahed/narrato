import { describe, it, expect } from 'vitest'
import { htmlToMarkdown } from '@main/services/htmlToMarkdown'

const base = 'https://example.com/post'

describe('htmlToMarkdown', () => {
  it('converts headings and paragraphs', () => {
    const md = htmlToMarkdown('<h1>Title</h1><p>Hello world</p>', base)
    expect(md).toContain('# Title')
    expect(md).toContain('Hello world')
  })

  it('converts links and emphasis', () => {
    const md = htmlToMarkdown('<p>See <a href="/x">this <em>great</em></a> post</p>', base)
    expect(md).toContain('[this *great*](https://example.com/x)')
  })

  it('converts unordered lists', () => {
    const md = htmlToMarkdown('<ul><li>one</li><li>two</li></ul>', base)
    expect(md).toContain('- one')
    expect(md).toContain('- two')
  })

  it('collapses excessive blank lines', () => {
    const md = htmlToMarkdown('<p>a</p><p></p><p></p><p>b</p>', base)
    expect(md).not.toMatch(/\n{3,}/)
  })
})
