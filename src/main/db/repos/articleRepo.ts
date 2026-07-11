import type { Db } from '../database'
import {
  article,
  type Article,
  type ArticleFilter,
  type ArticleState,
  type ExtractionState
} from '@shared/domain/article'

interface ArticleRow {
  id: string
  feed_id: string | null
  source_name: string
  title: string
  url: string
  canonical_url: string
  author: string | null
  published_at: string | null
  retrieved_at: string
  excerpt: string | null
  guid: string | null
  content_hash: string | null
  extraction: string
  extraction_warnings: string
  state: string
}

export interface ArticleInsert {
  id: string
  feedId: string | null
  sourceName: string
  title: string
  url: string
  canonicalUrl: string
  author: string | null
  publishedAt: string | null
  retrievedAt: string
  excerpt: string | null
  guid: string | null
  contentHash: string | null
  extraction: ExtractionState
  extractionWarnings: string[]
  state: ArticleState
}

export class ArticleRepo {
  constructor(private readonly db: Db) {}

  private mapRow(row: ArticleRow): Article {
    return article.parse({
      id: row.id,
      feedId: row.feed_id,
      sourceName: row.source_name,
      title: row.title,
      url: row.url,
      canonicalUrl: row.canonical_url,
      author: row.author,
      publishedAt: row.published_at,
      retrievedAt: row.retrieved_at,
      excerpt: row.excerpt,
      guid: row.guid,
      contentHash: row.content_hash,
      extraction: row.extraction as ExtractionState,
      extractionWarnings: JSON.parse(row.extraction_warnings) as string[],
      state: row.state as ArticleState
    })
  }

  get(id: string): Article | null {
    const row = this.db.prepare('SELECT * FROM articles WHERE id = ?').get(id) as
      | ArticleRow
      | undefined
    return row ? this.mapRow(row) : null
  }

  findByCanonical(canonicalUrl: string): Article | null {
    const row = this.db.prepare('SELECT * FROM articles WHERE canonical_url = ?').get(canonicalUrl) as
      | ArticleRow
      | undefined
    return row ? this.mapRow(row) : null
  }

  /** Insert, ignoring duplicates by canonical URL. Returns the row either way. */
  upsert(input: ArticleInsert): Article {
    const existing = this.findByCanonical(input.canonicalUrl)
    if (existing) return existing
    this.db
      .prepare(
        `INSERT INTO articles(
           id, feed_id, source_name, title, url, canonical_url, author, published_at,
           retrieved_at, excerpt, guid, content_hash, extraction, extraction_warnings, state
         ) VALUES(
           @id, @feedId, @sourceName, @title, @url, @canonicalUrl, @author, @publishedAt,
           @retrievedAt, @excerpt, @guid, @contentHash, @extraction, @extractionWarnings, @state
         )`
      )
      .run({
        ...input,
        extractionWarnings: JSON.stringify(input.extractionWarnings)
      })
    return this.get(input.id)!
  }

  list(filter: ArticleFilter): Article[] {
    const clauses: string[] = []
    const params: Record<string, unknown> = {}

    if (filter.sources && filter.sources.length > 0) {
      clauses.push(
        `source_name IN (${filter.sources.map((_, i) => `@source${i}`).join(', ')})`
      )
      filter.sources.forEach((s, i) => (params[`source${i}`] = s))
    }
    if (filter.states && filter.states.length > 0) {
      clauses.push(`state IN (${filter.states.map((_, i) => `@state${i}`).join(', ')})`)
      filter.states.forEach((s, i) => (params[`state${i}`] = s))
    }
    if (filter.search) {
      clauses.push('(title LIKE @search OR excerpt LIKE @search)')
      params.search = `%${filter.search}%`
    }
    if (filter.since) {
      clauses.push('COALESCE(published_at, retrieved_at) >= @since')
      params.since = filter.since
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
    params.limit = filter.limit
    params.offset = filter.offset

    const rows = this.db
      .prepare(
        `SELECT * FROM articles ${where}
         ORDER BY COALESCE(published_at, retrieved_at) DESC
         LIMIT @limit OFFSET @offset`
      )
      .all(params) as ArticleRow[]
    return rows.map((r) => this.mapRow(r))
  }

  sources(): string[] {
    const rows = this.db
      .prepare('SELECT DISTINCT source_name FROM articles ORDER BY source_name COLLATE NOCASE')
      .all() as { source_name: string }[]
    return rows.map((r) => r.source_name)
  }

  setState(id: string, state: ArticleState): Article | null {
    this.db.prepare('UPDATE articles SET state = ? WHERE id = ?').run(state, id)
    return this.get(id)
  }

  setExtraction(
    id: string,
    extraction: ExtractionState,
    warnings: string[],
    contentHash: string | null
  ): void {
    this.db
      .prepare(
        'UPDATE articles SET extraction = ?, extraction_warnings = ?, content_hash = COALESCE(?, content_hash) WHERE id = ?'
      )
      .run(extraction, JSON.stringify(warnings), contentHash, id)
  }
}
