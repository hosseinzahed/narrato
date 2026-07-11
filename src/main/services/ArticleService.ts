import { join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { AppError } from '@shared/errors'
import type { ArticleRepo } from '../db/repos/articleRepo'
import type { ContentService, ExtractedArticle } from './ContentService'
import {
  type Article,
  type ArticleContent,
  type ArticleFilter,
  type ArticleState
} from '@shared/domain/article'
import { paths } from '../util/paths'
import { ensureDir, writeJsonAtomic } from '../util/fs'
import { newId } from '../util/ids'
import { normalizeUrl } from '../util/url'

const MANUAL_SOURCE = 'Manual imports'

interface CachedContent {
  title: string
  byline: string | null
  markdown: string
  wordCount: number
  warnings: string[]
}

/**
 * Library-facing article operations: listing/filtering, manual URL import, and
 * on-demand content extraction with a per-article cache under userData.
 */
export class ArticleService {
  constructor(
    private readonly repo: ArticleRepo,
    private readonly content: ContentService
  ) {}

  list(filter: ArticleFilter): Article[] {
    return this.repo.list(filter)
  }

  sources(): string[] {
    return this.repo.sources()
  }

  setState(id: string, state: ArticleState): Article {
    const updated = this.repo.setState(id, state)
    if (!updated) throw new AppError('NOT_FOUND', 'Article not found')
    return updated
  }

  get(id: string): Article {
    const article = this.repo.get(id)
    if (!article) throw new AppError('NOT_FOUND', 'Article not found')
    return article
  }

  async importUrl(rawUrl: string): Promise<Article> {
    const canonicalUrl = normalizeUrl(rawUrl)
    const existing = this.repo.findByCanonical(canonicalUrl)
    if (existing) {
      // Refresh extraction cache but return the existing library item.
      await this.ensureContent(existing)
      return existing
    }

    const extracted = await this.content.extract(rawUrl)
    const article = this.repo.upsert({
      id: newId(),
      feedId: null,
      sourceName: MANUAL_SOURCE,
      title: extracted.title,
      url: rawUrl,
      canonicalUrl: extracted.canonicalUrl ? normalizeUrl(extracted.canonicalUrl) : canonicalUrl,
      author: extracted.byline,
      publishedAt: null,
      retrievedAt: new Date().toISOString(),
      excerpt: extracted.markdown.slice(0, 500),
      guid: null,
      contentHash: extracted.contentHash,
      extraction: 'extracted',
      extractionWarnings: extracted.warnings,
      state: 'saved'
    })
    this.writeCache(article.id, extracted)
    this.repo.setExtraction(article.id, 'extracted', extracted.warnings, extracted.contentHash)
    return article
  }

  /** Public content accessor for previews. */
  async getContent(id: string): Promise<ArticleContent> {
    const article = this.get(id)
    const cached = await this.ensureContent(article)
    return {
      articleId: id,
      title: cached.title,
      byline: cached.byline,
      markdown: cached.markdown,
      wordCount: cached.wordCount,
      warnings: cached.warnings
    }
  }

  /** Ensure extracted content exists (extract + cache if missing). */
  async ensureContent(article: Article): Promise<CachedContent> {
    const cached = this.readCache(article.id)
    if (cached) return cached
    let extracted: ExtractedArticle
    try {
      extracted = await this.content.extract(article.url)
    } catch (error) {
      this.repo.setExtraction(article.id, 'failed', [String(error)], null)
      throw error
    }
    this.writeCache(article.id, extracted)
    this.repo.setExtraction(article.id, 'extracted', extracted.warnings, extracted.contentHash)
    return {
      title: extracted.title,
      byline: extracted.byline,
      markdown: extracted.markdown,
      wordCount: extracted.wordCount,
      warnings: extracted.warnings
    }
  }

  private cachePath(id: string): string {
    return join(paths.contentCache(), `${id}.json`)
  }

  private readCache(id: string): CachedContent | null {
    const file = this.cachePath(id)
    if (!existsSync(file)) return null
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as CachedContent
    } catch {
      return null
    }
  }

  private writeCache(id: string, extracted: ExtractedArticle): void {
    ensureDir(paths.contentCache())
    const payload: CachedContent = {
      title: extracted.title,
      byline: extracted.byline,
      markdown: extracted.markdown,
      wordCount: extracted.wordCount,
      warnings: extracted.warnings
    }
    writeJsonAtomic(this.cachePath(id), payload)
  }
}
