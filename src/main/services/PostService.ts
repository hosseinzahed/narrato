import { AppError } from '@shared/errors'
import type { HandoffPayload } from '@shared/api'
import { post as postSchema, type Post, type PostStatus } from '@shared/domain/draft'
import type { PostRepo } from '../db/repos/postRepo'
import type { ArticleRepo } from '../db/repos/articleRepo'
import type { SettingsService } from './SettingsService'
import type { ArtifactService } from './ArtifactService'
import { composeCaption, composeTranscript } from './captionComposer'
import { createLogger } from '../util/logger'

const log = createLogger('posts')

/** Opens LinkedIn's composer for the manual document-post upload. */
export const LINKEDIN_COMPOSE_URL = 'https://www.linkedin.com/feed/?shareActive=true'

/**
 * Owns post lifecycle and hydration. Post metadata is indexed in SQLite while
 * the editable draft lives in the post folder; this service joins the two.
 */
export class PostService {
  constructor(
    private readonly repo: PostRepo,
    private readonly articles: ArticleRepo,
    private readonly artifacts: ArtifactService,
    private readonly settings: SettingsService
  ) {}

  count(): number {
    return this.repo.count()
  }

  list(): Post[] {
    const rows = this.repo.allRows()
    const posts: Post[] = []
    for (const row of rows) {
      try {
        const draft = this.artifacts.readDraft(row.folder)
        posts.push(this.repo.hydrate(row, draft))
      } catch (error) {
        log.warn(`skipping post ${row.id}: unreadable draft`, error)
      }
    }
    return posts
  }

  get(id: string): Post {
    const row = this.repo.row(id)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    const draft = this.artifacts.readDraft(row.folder)
    return this.repo.hydrate(row, draft)
  }

  remove(id: string): void {
    const row = this.repo.row(id)
    if (!row) return
    this.artifacts.remove(row.folder)
    this.repo.remove(id)
  }

  setStatus(id: string, status: PostStatus): Post {
    const row = this.repo.row(id)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    this.repo.update(id, { status, updatedAt: new Date().toISOString() })
    return this.get(id)
  }

  setPublishedUrl(id: string, url: string | null): Post {
    const row = this.repo.row(id)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    if (url !== null && !/^https:\/\/(www\.)?linkedin\.com\//i.test(url)) {
      throw new AppError('VALIDATION', 'Published URL must be a LinkedIn URL')
    }
    this.repo.update(id, {
      publishedUrl: url,
      status: url ? 'published' : row.status as PostStatus,
      updatedAt: new Date().toISOString()
    })
    return this.get(id)
  }

  /** Persist edited draft + regenerate caption/transcript; retain a revision. */
  save(next: Post): Post {
    const row = this.repo.row(next.id)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    const draft = postSchema.parse(next).draft
    const article = this.articles.get(next.articleId)
    const linkInPost = this.settings.get().styleProfile.linkPlacement === 'in_post'
    const caption = composeCaption(draft, article?.url ?? '', linkInPost)

    this.artifacts.writeDraft(row.folder, draft)
    this.artifacts.writeCaptionAndTranscript(row.folder, caption, composeTranscript(draft, caption))
    this.repo.update(next.id, {
      template: next.template,
      status: next.status,
      updatedAt: new Date().toISOString()
    })
    return this.get(next.id)
  }

  prepareHandoff(id: string): HandoffPayload {
    const row = this.repo.row(id)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    if (!this.artifacts.hasPdf(row.folder)) {
      throw new AppError('EXPORT', 'Export the PDF before preparing the LinkedIn handoff')
    }
    const draft = this.artifacts.readDraft(row.folder)
    const article = this.articles.get(row.article_id)
    const linkInPost = this.settings.get().styleProfile.linkPlacement === 'in_post'
    const caption = composeCaption(draft, article?.url ?? '', linkInPost)
    return {
      caption,
      pdfPath: this.artifacts.pdfPath(row.folder),
      postFolder: this.artifacts.path(row.folder),
      linkedInUrl: LINKEDIN_COMPOSE_URL
    }
  }
}
