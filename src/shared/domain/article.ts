import { z } from 'zod'
import { httpUrl, isoTimestamp, nonEmpty } from './common'

/** Lifecycle of a source article in the library. */
export const articleState = z.enum(['new', 'saved', 'generated', 'dismissed'])
export type ArticleState = z.infer<typeof articleState>

/** How the full article body was obtained. */
export const extractionState = z.enum(['none', 'extracted', 'failed'])
export type ExtractionState = z.infer<typeof extractionState>

export const article = z.object({
  id: z.string().uuid(),
  /** Owning feed id, or null for a manual URL import. */
  feedId: z.string().uuid().nullable(),
  /** Synthetic source label; manual imports use "Manual imports". */
  sourceName: nonEmpty.max(120),
  title: nonEmpty.max(500),
  url: httpUrl,
  canonicalUrl: httpUrl,
  author: z.string().nullable(),
  publishedAt: isoTimestamp.nullable(),
  retrievedAt: isoTimestamp,
  excerpt: z.string().max(2000).nullable(),
  /** Feed-provided GUID used for dedup within a feed. */
  guid: z.string().nullable(),
  /** SHA-256 of the normalized content used for cross-source dedup. */
  contentHash: z.string().nullable(),
  extraction: extractionState,
  extractionWarnings: z.array(z.string()).default([]),
  state: articleState
})
export type Article = z.infer<typeof article>

export const importUrlInput = z.object({ url: httpUrl })
export type ImportUrlInput = z.infer<typeof importUrlInput>

export const articleFilter = z.object({
  sources: z.array(z.string()).optional(),
  states: z.array(articleState).optional(),
  search: z.string().trim().max(200).optional(),
  since: isoTimestamp.optional(),
  limit: z.number().int().min(1).max(500).default(100),
  offset: z.number().int().min(0).default(0)
})
export type ArticleFilter = z.infer<typeof articleFilter>

/** Normalized, extracted article content used to ground generation. */
export const articleContent = z.object({
  articleId: z.string().uuid(),
  title: nonEmpty,
  byline: z.string().nullable(),
  markdown: z.string(),
  wordCount: z.number().int().nonnegative(),
  warnings: z.array(z.string())
})
export type ArticleContent = z.infer<typeof articleContent>
