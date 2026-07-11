import type { Db } from '../database'
import { feed, type Feed, type FeedHealth } from '@shared/domain/feed'

interface FeedRow {
  id: string
  title: string
  feed_url: string
  site_url: string | null
  source_name: string
  enabled: number
  favicon_url: string | null
  added_at: string
  last_fetched_at: string | null
  health: string
  last_error: string | null
}

export interface FeedInsert {
  id: string
  title: string
  feedUrl: string
  siteUrl: string | null
  sourceName: string
  enabled: boolean
  faviconUrl: string | null
  addedAt: string
  tags: string[]
}

export class FeedRepo {
  constructor(private readonly db: Db) {}

  private mapRow(row: FeedRow, tags: string[]): Feed {
    return feed.parse({
      id: row.id,
      title: row.title,
      feedUrl: row.feed_url,
      siteUrl: row.site_url,
      sourceName: row.source_name,
      enabled: row.enabled === 1,
      tags,
      faviconUrl: row.favicon_url,
      addedAt: row.added_at,
      lastFetchedAt: row.last_fetched_at,
      health: row.health as FeedHealth,
      lastError: row.last_error
    })
  }

  private tagsFor(feedId: string): string[] {
    const rows = this.db
      .prepare(
        `SELECT t.name FROM feed_tags t
         JOIN feed_tag_links l ON l.tag_id = t.id
         WHERE l.feed_id = ? ORDER BY t.name`
      )
      .all(feedId) as { name: string }[]
    return rows.map((r) => r.name)
  }

  private setTags(feedId: string, tags: string[]): void {
    const del = this.db.prepare('DELETE FROM feed_tag_links WHERE feed_id = ?')
    const insertTag = this.db.prepare(
      'INSERT INTO feed_tags(name) VALUES(?) ON CONFLICT(name) DO NOTHING'
    )
    const findTag = this.db.prepare('SELECT id FROM feed_tags WHERE name = ?')
    const link = this.db.prepare(
      'INSERT INTO feed_tag_links(feed_id, tag_id) VALUES(?, ?) ON CONFLICT DO NOTHING'
    )
    del.run(feedId)
    for (const name of tags) {
      insertTag.run(name)
      const { id } = findTag.get(name) as { id: number }
      link.run(feedId, id)
    }
  }

  list(): Feed[] {
    const rows = this.db
      .prepare('SELECT * FROM feeds ORDER BY source_name COLLATE NOCASE')
      .all() as FeedRow[]
    return rows.map((row) => this.mapRow(row, this.tagsFor(row.id)))
  }

  get(id: string): Feed | null {
    const row = this.db.prepare('SELECT * FROM feeds WHERE id = ?').get(id) as FeedRow | undefined
    return row ? this.mapRow(row, this.tagsFor(id)) : null
  }

  findByUrl(feedUrl: string): Feed | null {
    const row = this.db.prepare('SELECT * FROM feeds WHERE feed_url = ?').get(feedUrl) as
      | FeedRow
      | undefined
    return row ? this.mapRow(row, this.tagsFor(row.id)) : null
  }

  insert(input: FeedInsert): Feed {
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO feeds(id, title, feed_url, site_url, source_name, enabled, favicon_url, added_at, health)
           VALUES(@id, @title, @feedUrl, @siteUrl, @sourceName, @enabled, @faviconUrl, @addedAt, 'unknown')`
        )
        .run({
          id: input.id,
          title: input.title,
          feedUrl: input.feedUrl,
          siteUrl: input.siteUrl,
          sourceName: input.sourceName,
          enabled: input.enabled ? 1 : 0,
          faviconUrl: input.faviconUrl,
          addedAt: input.addedAt
        })
      this.setTags(input.id, input.tags)
    })
    tx()
    return this.get(input.id)!
  }

  updateMeta(
    id: string,
    fields: { sourceName?: string; enabled?: boolean; tags?: string[] }
  ): Feed | null {
    const tx = this.db.transaction(() => {
      if (fields.sourceName !== undefined) {
        this.db.prepare('UPDATE feeds SET source_name = ? WHERE id = ?').run(fields.sourceName, id)
      }
      if (fields.enabled !== undefined) {
        this.db.prepare('UPDATE feeds SET enabled = ? WHERE id = ?').run(fields.enabled ? 1 : 0, id)
      }
      if (fields.tags !== undefined) {
        this.setTags(id, fields.tags)
      }
    })
    tx()
    return this.get(id)
  }

  updateHealth(
    id: string,
    health: FeedHealth,
    lastError: string | null,
    lastFetchedAt: string | null
  ): void {
    this.db
      .prepare(
        'UPDATE feeds SET health = ?, last_error = ?, last_fetched_at = COALESCE(?, last_fetched_at) WHERE id = ?'
      )
      .run(health, lastError, lastFetchedAt, id)
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM feeds WHERE id = ?').run(id)
  }
}
