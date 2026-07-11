import { BrowserWindow } from 'electron'
import { AppError } from '@shared/errors'
import type { Post } from '@shared/domain/draft'
import type { TemplateId } from '@shared/domain/settings'
import type { PostRepo } from '../db/repos/postRepo'
import type { PostService } from './PostService'
import type { ArtifactService } from './ArtifactService'
import type { SettingsService } from './SettingsService'
import {
  SLIDE_HEIGHT,
  SLIDE_WIDTH,
  renderDeckHtml,
  renderSlideHtml
} from '../slides/renderSlides'
import { createLogger } from '../util/logger'

const log = createLogger('export')

/**
 * Deterministically renders slides to PNG and the carousel to PDF using a
 * hidden Chromium window — the same engine that powers the in-app preview, so
 * exports never depend on the OS or app theme.
 */
export class ExportService {
  constructor(
    private readonly postRepo: PostRepo,
    private readonly posts: PostService,
    private readonly artifacts: ArtifactService,
    private readonly settings: SettingsService
  ) {}

  async export(postId: string): Promise<Post> {
    const row = this.postRepo.row(postId)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    const draft = this.artifacts.readDraft(row.folder)
    const branding = this.settings.get().branding
    const templateForPost = row.template as TemplateId

    const win = this.createWindow()
    try {
      // 1) Per-slide PNGs.
      this.artifacts.clearSlides(row.folder)
      for (let i = 0; i < draft.slides.length; i++) {
        const slide = draft.slides[i]!
        const html = renderSlideHtml(slide, i, draft.slides.length, templateForPost, branding)
        await this.loadHtml(win, html)
        const image = await win.webContents.capturePage()
        const sized = image.resize({ width: SLIDE_WIDTH, height: SLIDE_HEIGHT, quality: 'best' })
        this.artifacts.writeSlidePng(row.folder, i, slide.type, sized.toPNG())
      }

      // 2) Full-deck PDF at exact 4:5 page size.
      const deckHtml = renderDeckHtml(draft, templateForPost, branding)
      await this.loadHtml(win, deckHtml)
      const pdf = await win.webContents.printToPDF({
        printBackground: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        pageSize: { width: pxToMicrons(SLIDE_WIDTH), height: pxToMicrons(SLIDE_HEIGHT) }
      })
      this.artifacts.writePdf(row.folder, pdf)
    } catch (error) {
      throw new AppError('EXPORT', `Export failed: ${String(error)}`)
    } finally {
      win.destroy()
    }

    this.postRepo.update(postId, { status: 'ready', updatedAt: new Date().toISOString() })
    log.info(`exported post ${postId} (${draft.slides.length} slides)`)
    return this.posts.get(postId)
  }

  private createWindow(): BrowserWindow {
    return new BrowserWindow({
      width: SLIDE_WIDTH,
      height: SLIDE_HEIGHT,
      show: false,
      useContentSize: true,
      webPreferences: {
        offscreen: false,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        javascript: false
      }
    })
  }

  private async loadHtml(win: BrowserWindow, html: string): Promise<void> {
    await win.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
    // Allow layout/fonts to settle before capture.
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
}

/** 96 CSS px per inch; 25400 microns per inch. */
function pxToMicrons(px: number): number {
  return Math.round((px / 96) * 25400)
}
