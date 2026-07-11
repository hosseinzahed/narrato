import { JSDOM } from 'jsdom'
import { Readability } from '@mozilla/readability'
import { AppError } from '@shared/errors'
import { fetchText } from '../net/safeFetch'
import { sha256 } from '../util/ids'
import { htmlToMarkdown } from './htmlToMarkdown'

export interface ExtractedArticle {
  title: string
  byline: string | null
  markdown: string
  wordCount: number
  contentHash: string
  warnings: string[]
  canonicalUrl: string | null
}

/**
 * Fetches an article and extracts readable content with Readability, then
 * converts it to normalized Markdown used for grounding. Raw HTML is never
 * persisted as the durable artifact (smaller, safer, and the real LLM input).
 */
export class ContentService {
  async extract(url: string): Promise<ExtractedArticle> {
    const fetched = await fetchText(url, {
      accept: 'text/html,application/xhtml+xml;q=0.9'
    })
    if (!/text\/html|application\/xhtml/i.test(fetched.contentType)) {
      throw new AppError('CONTENT_TYPE', 'The URL did not return an HTML document')
    }
    return this.extractFromHtml(fetched.body, fetched.url)
  }

  extractFromHtml(html: string, baseUrl: string): ExtractedArticle {
    const warnings: string[] = []
    let dom: JSDOM
    try {
      dom = new JSDOM(html, { url: baseUrl })
    } catch (error) {
      throw new AppError('EXTRACTION', `Could not parse HTML: ${String(error)}`)
    }

    const doc = dom.window.document
    const canonicalUrl =
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ??
      doc.querySelector('meta[property="og:url"]')?.getAttribute('content') ??
      null

    let parsed: ReturnType<Readability['parse']>
    try {
      parsed = new Readability(doc).parse()
    } catch (error) {
      throw new AppError('EXTRACTION', `Readability failed: ${String(error)}`)
    }

    if (!parsed || !parsed.content) {
      throw new AppError('EXTRACTION', 'Could not extract readable content from this page')
    }

    const markdown = htmlToMarkdown(parsed.content, baseUrl).trim()
    const wordCount = markdown.split(/\s+/).filter(Boolean).length
    if (wordCount < 80) {
      warnings.push('Extracted content is very short; the source may be truncated or paywalled.')
    }

    const title = (parsed.title ?? doc.title ?? '').trim()
    if (!title) warnings.push('No article title was detected.')

    return {
      title: title || 'Untitled',
      byline: parsed.byline?.trim() || null,
      markdown,
      wordCount,
      contentHash: sha256(markdown),
      warnings,
      canonicalUrl
    }
  }
}
