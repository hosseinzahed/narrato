import Parser from 'rss-parser'
import { JSDOM } from 'jsdom'
import { AppError } from '@shared/errors'
import type { FeedRepo } from '../db/repos/feedRepo'
import type { ArticleRepo } from '../db/repos/articleRepo'
import {
  type AddFeedInput,
  type DiscoveredFeed,
  type Feed,
  type OpmlImportEntry,
  type UpdateFeedInput
} from '@shared/domain/feed'
import { fetchText } from '../net/safeFetch'
import { newId } from '../util/ids'
import { normalizeUrl } from '../util/url'
import { appEvents } from '../events'
import { createLogger } from '../util/logger'

const log = createLogger('feeds')

interface ParsedFeed {
  title: string
  siteUrl: string | null
  items: ParsedItem[]
}

interface ParsedItem {
  title: string
  link: string
  guid: string | null
  author: string | null
  isoDate: string | null
  summary: string | null
}

export class FeedService {
  private readonly parser = new Parser({ timeout: 15_000 })

  constructor(
    private readonly feeds: FeedRepo,
    private readonly articles: ArticleRepo
  ) {}

  list(): Feed[] {
    return this.feeds.list()
  }

  async add(input: AddFeedInput): Promise<Feed> {
    const feedUrl = normalizeUrl(input.feedUrl)
    if (this.feeds.findByUrl(feedUrl)) {
      throw new AppError('CONFLICT', 'That feed is already added')
    }
    const parsed = await this.fetchAndParse(feedUrl)
    const sourceName = input.sourceName?.trim() || parsed.title || hostOf(feedUrl)
    const feed = this.feeds.insert({
      id: newId(),
      title: parsed.title || sourceName,
      feedUrl,
      siteUrl: parsed.siteUrl,
      sourceName,
      enabled: true,
      faviconUrl: parsed.siteUrl ? faviconFor(parsed.siteUrl) : null,
      addedAt: new Date().toISOString(),
      tags: input.tags ?? []
    })
    this.ingest(feed, parsed)
    this.feeds.updateHealth(feed.id, 'ok', null, new Date().toISOString())
    appEvents.emit('feedsChanged', undefined)
    return this.feeds.get(feed.id) ?? feed
  }

  update(input: UpdateFeedInput): Feed {
    const fields: { sourceName?: string; enabled?: boolean; tags?: string[] } = {}
    if (input.sourceName !== undefined) fields.sourceName = input.sourceName
    if (input.enabled !== undefined) fields.enabled = input.enabled
    if (input.tags !== undefined) fields.tags = input.tags
    const updated = this.feeds.updateMeta(input.id, fields)
    if (!updated) throw new AppError('NOT_FOUND', 'Feed not found')
    appEvents.emit('feedsChanged', undefined)
    return updated
  }

  remove(id: string): void {
    this.feeds.remove(id)
    appEvents.emit('feedsChanged', undefined)
  }

  async refresh(id: string): Promise<Feed> {
    const feed = this.feeds.get(id)
    if (!feed) throw new AppError('NOT_FOUND', 'Feed not found')
    try {
      const parsed = await this.fetchAndParse(feed.feedUrl)
      const added = this.ingest(feed, parsed)
      this.feeds.updateHealth(id, 'ok', null, new Date().toISOString())
      log.info(`refreshed ${feed.sourceName}: ${added} new article(s)`)
    } catch (error) {
      const appError = AppError.from(error, 'FEED_PARSE')
      this.feeds.updateHealth(id, 'error', appError.message, new Date().toISOString())
    }
    return this.feeds.get(id)!
  }

  async refreshAll(): Promise<Feed[]> {
    const enabled = this.feeds.list().filter((f) => f.enabled)
    for (const feed of enabled) {
      await this.refresh(feed.id)
    }
    appEvents.emit('feedsChanged', undefined)
    return this.feeds.list()
  }

  /** Discover feed URLs advertised by a website's HTML. */
  async discover(siteUrl: string): Promise<DiscoveredFeed[]> {
    const page = await fetchText(siteUrl, { accept: 'text/html' })
    const dom = new JSDOM(page.body, { url: page.url })
    const links = Array.from(
      dom.window.document.querySelectorAll(
        'link[rel="alternate"][type="application/rss+xml"], link[rel="alternate"][type="application/atom+xml"]'
      )
    )
    const seen = new Set<string>()
    const results: DiscoveredFeed[] = []
    for (const link of links) {
      const href = link.getAttribute('href')
      if (!href) continue
      let abs: string
      try {
        abs = normalizeUrl(new URL(href, page.url).href)
      } catch {
        continue
      }
      if (seen.has(abs)) continue
      seen.add(abs)
      results.push({
        feedUrl: abs,
        title: link.getAttribute('title'),
        siteUrl: page.url
      })
    }
    if (results.length === 0) {
      throw new AppError('FEED_DISCOVERY', 'No RSS or Atom feeds were found on that page')
    }
    return results
  }

  async importOpmlPreview(xml: string): Promise<OpmlImportEntry[]> {
    const entries = parseOpml(xml)
    if (entries.length === 0) throw new AppError('OPML_PARSE', 'No feeds found in the OPML file')
    return entries.map((e) => ({
      feedUrl: e.feedUrl,
      title: e.title,
      siteUrl: e.siteUrl,
      alreadyExists: this.feeds.findByUrl(e.feedUrl) !== null
    }))
  }

  async importOpmlApply(feedUrls: string[]): Promise<Feed[]> {
    for (const url of feedUrls) {
      try {
        await this.add({ feedUrl: url })
      } catch (error) {
        log.warn(`OPML import skipped ${url}: ${String(error)}`)
      }
    }
    return this.feeds.list()
  }

  exportOpml(): string {
    const feeds = this.feeds.list()
    const outlines = feeds
      .map(
        (f) =>
          `    <outline type="rss" text="${escapeXml(f.sourceName)}" title="${escapeXml(
            f.title
          )}" xmlUrl="${escapeXml(f.feedUrl)}"${f.siteUrl ? ` htmlUrl="${escapeXml(f.siteUrl)}"` : ''} />`
      )
      .join('\n')
    return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>Narrato feeds</title>
  </head>
  <body>
${outlines}
  </body>
</opml>
`
  }

  private async fetchAndParse(feedUrl: string): Promise<ParsedFeed> {
    const fetched = await fetchText(feedUrl, {
      accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml'
    })
    let parsed: Awaited<ReturnType<Parser['parseString']>>
    try {
      parsed = await this.parser.parseString(fetched.body)
    } catch (error) {
      throw new AppError('FEED_PARSE', `Could not parse feed: ${String(error)}`)
    }
    return {
      title: (parsed.title ?? '').trim(),
      siteUrl: parsed.link ? safeNormalize(parsed.link) : null,
      items: (parsed.items ?? []).flatMap((item) => {
        const link = item.link?.trim()
        if (!link) return []
        return [
          {
            title: (item.title ?? 'Untitled').trim(),
            link,
            guid: item.guid ?? null,
            author: item.creator ?? item.author ?? null,
            isoDate: item.isoDate ?? null,
            summary: (item.contentSnippet ?? item.summary ?? null)?.slice(0, 1900) ?? null
          }
        ]
      })
    }
  }

  /** Insert new feed items as articles; dedup on canonical URL. Returns count. */
  private ingest(feed: Feed, parsed: ParsedFeed): number {
    let added = 0
    for (const item of parsed.items) {
      const canonicalUrl = safeNormalize(item.link)
      if (!canonicalUrl) continue
      if (this.articles.findByCanonical(canonicalUrl)) continue
      this.articles.upsert({
        id: newId(),
        feedId: feed.id,
        sourceName: feed.sourceName,
        title: item.title,
        url: item.link,
        canonicalUrl,
        author: item.author,
        publishedAt: item.isoDate,
        retrievedAt: new Date().toISOString(),
        excerpt: item.summary,
        guid: item.guid,
        contentHash: null,
        extraction: 'none',
        extractionWarnings: [],
        state: 'new'
      })
      added++
    }
    return added
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function faviconFor(siteUrl: string): string | null {
  try {
    const u = new URL(siteUrl)
    return `${u.origin}/favicon.ico`
  } catch {
    return null
  }
}

function safeNormalize(url: string): string | null {
  try {
    return normalizeUrl(url)
  } catch {
    return null
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

interface OpmlEntry {
  feedUrl: string
  title: string | null
  siteUrl: string | null
}

function parseOpml(xml: string): OpmlEntry[] {
  const dom = new JSDOM(xml, { contentType: 'text/xml' })
  const outlines = Array.from(dom.window.document.querySelectorAll('outline[xmlUrl], outline[xmlurl]'))
  const results: OpmlEntry[] = []
  const seen = new Set<string>()
  for (const outline of outlines) {
    const xmlUrl = outline.getAttribute('xmlUrl') ?? outline.getAttribute('xmlurl')
    if (!xmlUrl) continue
    const normalized = safeNormalize(xmlUrl)
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    const htmlUrl = outline.getAttribute('htmlUrl') ?? outline.getAttribute('htmlurl')
    results.push({
      feedUrl: normalized,
      title: outline.getAttribute('title') ?? outline.getAttribute('text'),
      siteUrl: htmlUrl ? safeNormalize(htmlUrl) : null
    })
  }
  return results
}
