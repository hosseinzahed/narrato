import type { Db } from '../database'
import { post, type Post, type PostStatus } from '@shared/domain/draft'

interface PostRow {
  id: string
  article_id: string
  folder: string
  template: string
  status: string
  model: string | null
  created_at: string
  updated_at: string
  published_url: string | null
}

/**
 * Indexes post metadata. The editable draft itself lives on disk (draft.json);
 * SQLite stores only what we query/filter on. The service layer hydrates the
 * draft from the folder and passes it in for the API response.
 */
export class PostRepo {
  constructor(private readonly db: Db) {}

  private mapRow(row: PostRow, draft: Post['draft']): Post {
    return post.parse({
      id: row.id,
      articleId: row.article_id,
      folder: row.folder,
      template: row.template,
      status: row.status as PostStatus,
      model: row.model,
      draft,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      publishedUrl: row.published_url
    })
  }

  row(id: string): PostRow | null {
    return (this.db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as PostRow | undefined) ?? null
  }

  allRows(): PostRow[] {
    return this.db.prepare('SELECT * FROM posts ORDER BY updated_at DESC').all() as PostRow[]
  }

  hydrate(row: PostRow, draft: Post['draft']): Post {
    return this.mapRow(row, draft)
  }

  insert(row: Omit<PostRow, never>): void {
    this.db
      .prepare(
        `INSERT INTO posts(id, article_id, folder, template, status, model, created_at, updated_at, published_url)
         VALUES(@id, @article_id, @folder, @template, @status, @model, @created_at, @updated_at, @published_url)`
      )
      .run(row)
  }

  touch(id: string, updatedAt: string): void {
    this.db.prepare('UPDATE posts SET updated_at = ? WHERE id = ?').run(updatedAt, id)
  }

  update(
    id: string,
    fields: {
      template?: string
      status?: PostStatus
      model?: string | null
      publishedUrl?: string | null
      updatedAt: string
    }
  ): void {
    const sets: string[] = ['updated_at = @updatedAt']
    const params: Record<string, unknown> = { id, updatedAt: fields.updatedAt }
    if (fields.template !== undefined) {
      sets.push('template = @template')
      params.template = fields.template
    }
    if (fields.status !== undefined) {
      sets.push('status = @status')
      params.status = fields.status
    }
    if (fields.model !== undefined) {
      sets.push('model = @model')
      params.model = fields.model
    }
    if (fields.publishedUrl !== undefined) {
      sets.push('published_url = @publishedUrl')
      params.publishedUrl = fields.publishedUrl
    }
    this.db.prepare(`UPDATE posts SET ${sets.join(', ')} WHERE id = @id`).run(params)
  }

  remove(id: string): void {
    this.db.prepare('DELETE FROM posts WHERE id = ?').run(id)
  }

  count(): number {
    const { c } = this.db.prepare('SELECT COUNT(*) AS c FROM posts').get() as { c: number }
    return c
  }
}
