import { join } from 'node:path'
import { existsSync, readFileSync, rmSync, readdirSync } from 'node:fs'
import { AppError } from '@shared/errors'
import { draft as draftSchema, type Draft } from '@shared/domain/draft'
import { paths } from '../util/paths'
import { ensureDir, writeFileAtomic, writeJsonAtomic } from '../util/fs'
import { slugify } from '../util/ids'

export const POST_FOLDER_SCHEMA_VERSION = 1

export interface SourceSnapshot {
  url: string
  canonicalUrl: string
  title: string
  author: string | null
  publishedAt: string | null
  retrievedAt: string
  contentHash: string
  extractionWarnings: string[]
}

export interface PostManifest {
  schemaVersion: number
  postId: string
  articleId: string
  template: string
  model: string | null
  currentRevision: number
  createdAt: string
  updatedAt: string
}

/**
 * Owns the on-disk post folder contract under <userData>/posts/<id>-<slug>/.
 * All writes are atomic; the durable structured draft is never destroyed by a
 * failed export.
 */
export class ArtifactService {
  folderName(postId: string, title: string): string {
    return `${postId}-${slugify(title)}`
  }

  path(folder: string, ...rest: string[]): string {
    return join(paths.postFolder(folder), ...rest)
  }

  init(folder: string): void {
    ensureDir(paths.postFolder(folder))
    ensureDir(this.path(folder, 'slides'))
    ensureDir(this.path(folder, 'assets'))
    ensureDir(this.path(folder, 'revisions'))
  }

  writeSource(folder: string, source: SourceSnapshot, markdown: string): void {
    writeJsonAtomic(this.path(folder, 'source.json'), source)
    writeFileAtomic(this.path(folder, 'source.md'), markdown)
  }

  readSourceMarkdown(folder: string): string | null {
    const file = this.path(folder, 'source.md')
    return existsSync(file) ? readFileSync(file, 'utf8') : null
  }

  writeManifest(folder: string, manifest: PostManifest): void {
    writeJsonAtomic(this.path(folder, 'manifest.json'), manifest)
  }

  writeDraft(folder: string, draft: Draft): void {
    writeJsonAtomic(this.path(folder, 'draft.json'), draft)
  }

  readDraft(folder: string): Draft {
    const file = this.path(folder, 'draft.json')
    if (!existsSync(file)) {
      throw new AppError('NOT_FOUND', 'Draft file is missing for this post')
    }
    try {
      return draftSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
    } catch (error) {
      throw new AppError('SCHEMA_INVALID', `Stored draft is invalid: ${String(error)}`)
    }
  }

  /** Write the paste-ready caption and a human-readable transcript. */
  writeCaptionAndTranscript(folder: string, caption: string, transcript: string): void {
    writeFileAtomic(this.path(folder, 'caption.txt'), caption)
    writeFileAtomic(this.path(folder, 'transcript.md'), transcript)
  }

  writeSlidePng(folder: string, index: number, type: string, data: Buffer): string {
    const name = `${String(index + 1).padStart(2, '0')}-${slugify(type, 20)}.png`
    const file = this.path(folder, 'slides', name)
    writeFileAtomic(file, data)
    return file
  }

  clearSlides(folder: string): void {
    const dir = this.path(folder, 'slides')
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir)) {
      if (entry.endsWith('.png')) rmSync(join(dir, entry), { force: true })
    }
  }

  writePdf(folder: string, data: Buffer): string {
    const file = this.path(folder, 'carousel.pdf')
    writeFileAtomic(file, data)
    return file
  }

  pdfPath(folder: string): string {
    return this.path(folder, 'carousel.pdf')
  }

  hasPdf(folder: string): boolean {
    return existsSync(this.pdfPath(folder))
  }

  writeRevision(folder: string, revisionNumber: number, draft: Draft): void {
    const name = `${String(revisionNumber).padStart(4, '0')}.json`
    writeJsonAtomic(this.path(folder, 'revisions', name), draft)
  }

  remove(folder: string): void {
    const dir = paths.postFolder(folder)
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
  }
}
