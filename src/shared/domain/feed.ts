import { z } from 'zod'
import { httpUrl, isoTimestamp, nonEmpty } from './common'

export const feedHealth = z.enum(['unknown', 'ok', 'degraded', 'error'])
export type FeedHealth = z.infer<typeof feedHealth>

export const feed = z.object({
  id: z.string().uuid(),
  title: nonEmpty.max(300),
  feedUrl: httpUrl,
  siteUrl: httpUrl.nullable(),
  /** Human-facing source name shown as a filter chip. */
  sourceName: nonEmpty.max(120),
  enabled: z.boolean(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  faviconUrl: httpUrl.nullable(),
  addedAt: isoTimestamp,
  lastFetchedAt: isoTimestamp.nullable(),
  health: feedHealth,
  lastError: z.string().nullable()
})
export type Feed = z.infer<typeof feed>

export const addFeedInput = z.object({
  feedUrl: httpUrl,
  sourceName: z.string().trim().max(120).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional()
})
export type AddFeedInput = z.infer<typeof addFeedInput>

export const updateFeedInput = z.object({
  id: z.string().uuid(),
  sourceName: nonEmpty.max(120).optional(),
  enabled: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional()
})
export type UpdateFeedInput = z.infer<typeof updateFeedInput>

/** A feed candidate discovered from a website URL. */
export const discoveredFeed = z.object({
  feedUrl: httpUrl,
  title: z.string().nullable(),
  siteUrl: httpUrl.nullable()
})
export type DiscoveredFeed = z.infer<typeof discoveredFeed>

export const opmlImportEntry = z.object({
  feedUrl: httpUrl,
  title: z.string().nullable(),
  siteUrl: httpUrl.nullable(),
  alreadyExists: z.boolean()
})
export type OpmlImportEntry = z.infer<typeof opmlImportEntry>
