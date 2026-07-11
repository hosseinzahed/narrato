import { AppError } from '@shared/errors'
import type { GenerateInput, RegenerateInput } from '@shared/api'
import {
  DRAFT_SCHEMA_VERSION,
  draft as draftSchema,
  generatedDraft,
  type Draft,
  type GeneratedDraft,
  type Post
} from '@shared/domain/draft'
import { templateId, type TemplateId } from '@shared/domain/settings'
import type { ArticleService } from './ArticleService'
import type { SettingsService } from './SettingsService'
import type { ArtifactService, PostManifest, SourceSnapshot } from './ArtifactService'
import type { PostService } from './PostService'
import type { PostRepo } from '../db/repos/postRepo'
import type { ArticleRepo } from '../db/repos/articleRepo'
import type { GenerationRunRepo } from '../db/repos/generationRunRepo'
import type { GenerationGateway } from './generation/GenerationGateway'
import {
  GENERATION_PROMPT_VERSION,
  buildGenerationPrompt,
  buildRepairPrompt,
  systemInstructions
} from './generation/prompts'
import { parseModelJson } from './generation/parseModelJson'
import { composeCaption, composeTranscript } from './captionComposer'
import { newId } from '../util/ids'
import { createLogger } from '../util/logger'

const log = createLogger('generation')

/**
 * Orchestrates grounded generation: extract → prompt → validate → repair →
 * assemble → persist. Section regeneration reuses one validated generation path
 * and merges only the requested part, guaranteeing the draft stays schema-valid.
 */
export class GenerationService {
  constructor(
    private readonly gateway: GenerationGateway,
    private readonly articles: ArticleService,
    private readonly articleRepo: ArticleRepo,
    private readonly settings: SettingsService,
    private readonly artifacts: ArtifactService,
    private readonly posts: PostService,
    private readonly postRepo: PostRepo,
    private readonly runs: GenerationRunRepo
  ) {}

  async generate(input: GenerateInput, signal?: AbortSignal): Promise<Post> {
    const article = this.articles.get(input.articleId)
    const content = await this.articles.ensureContent(article)
    const settings = this.settings.get()
    const template: TemplateId = input.template
      ? templateId.parse(input.template)
      : settings.defaultTemplate
    const model = settings.modelSelection.slides ?? settings.defaultModel

    const startedAt = new Date().toISOString()
    const started = Date.now()
    const generated = await this.runGeneration(
      {
        title: content.title,
        url: article.url,
        byline: content.byline,
        markdown: content.markdown,
        style: settings.styleProfile
      },
      model,
      signal
    )

    const draft = draftSchema.parse({
      ...generated,
      schemaVersion: DRAFT_SCHEMA_VERSION,
      selectedHookIndex: 0
    })

    const postId = newId()
    const folder = this.artifacts.folderName(postId, article.title)
    this.artifacts.init(folder)

    const source: SourceSnapshot = {
      url: article.url,
      canonicalUrl: article.canonicalUrl,
      title: content.title,
      author: content.byline,
      publishedAt: article.publishedAt,
      retrievedAt: article.retrievedAt,
      contentHash: article.contentHash ?? '',
      extractionWarnings: content.warnings
    }
    this.artifacts.writeSource(folder, source, content.markdown)
    this.persistDraft(folder, draft, article.url, template, model, postId, article.id)

    const now = new Date().toISOString()
    this.postRepo.insert({
      id: postId,
      article_id: article.id,
      folder,
      template,
      status: 'draft',
      model,
      created_at: now,
      updated_at: now,
      published_url: null
    })
    this.articleRepo.setState(article.id, 'generated')
    this.recordRun(postId, 'generate', model, 'success', null, startedAt, started)

    return this.posts.get(postId)
  }

  async regenerate(input: RegenerateInput, signal?: AbortSignal): Promise<Post> {
    const existing = this.posts.get(input.postId)
    const row = this.postRepo.row(input.postId)
    if (!row) throw new AppError('NOT_FOUND', 'Post not found')
    const article = this.articles.get(existing.articleId)
    const content = await this.articles.ensureContent(article)
    const settings = this.settings.get()
    const model = settings.modelSelection.slides ?? settings.defaultModel ?? existing.model

    const startedAt = new Date().toISOString()
    const started = Date.now()
    const fresh = await this.runGeneration(
      {
        title: content.title,
        url: article.url,
        byline: content.byline,
        markdown: content.markdown,
        style: settings.styleProfile
      },
      model,
      signal
    )

    const merged = this.mergeSection(existing.draft, fresh, input)
    this.persistDraft(row.folder, merged, article.url, existing.template, model, existing.id, existing.articleId)
    this.postRepo.update(existing.id, { model, updatedAt: new Date().toISOString() })
    this.recordRun(existing.id, `regenerate:${input.section}`, model, 'success', null, startedAt, started)
    return this.posts.get(existing.id)
  }

  private mergeSection(current: Draft, fresh: GeneratedDraft, input: RegenerateInput): Draft {
    switch (input.section) {
      case 'all':
        return draftSchema.parse({
          ...fresh,
          schemaVersion: DRAFT_SCHEMA_VERSION,
          selectedHookIndex: 0
        })
      case 'hooks':
        return draftSchema.parse({ ...current, hookVariants: fresh.hookVariants, selectedHookIndex: 0 })
      case 'caption':
        return draftSchema.parse({
          ...current,
          caption: fresh.caption,
          cta: fresh.cta,
          hashtags: fresh.hashtags,
          emoji: fresh.emoji
        })
      case 'outline':
        return draftSchema.parse({ ...current, slides: fresh.slides, evidence: fresh.evidence })
      case 'slide': {
        if (!input.slideId) throw new AppError('VALIDATION', 'slideId is required to regenerate a slide')
        const replacement =
          fresh.slides.find((s) => s.id === input.slideId) ??
          fresh.slides.find(
            (s) => s.type === current.slides.find((c) => c.id === input.slideId)?.type
          )
        if (!replacement) throw new AppError('GENERATION', 'Could not regenerate that slide')
        const slides = current.slides.map((s) =>
          s.id === input.slideId ? { ...replacement, id: s.id } : s
        )
        return draftSchema.parse({ ...current, slides })
      }
      default:
        return current
    }
  }

  private async runGeneration(
    prompt: Parameters<typeof buildGenerationPrompt>[0],
    model: string | null,
    signal?: AbortSignal
  ): Promise<GeneratedDraft> {
    const system = systemInstructions()
    const userPrompt = buildGenerationPrompt(prompt)
    const raw = await this.gateway.complete({ system, prompt: userPrompt, model, ...(signal ? { signal } : {}) })

    const first = this.tryValidate(raw)
    if (first.ok) return first.value

    log.warn(`generation output invalid, attempting one repair: ${first.error}`)
    const repaired = await this.gateway.complete({
      system,
      prompt: buildRepairPrompt(raw, first.error),
      model,
      ...(signal ? { signal } : {})
    })
    const second = this.tryValidate(repaired)
    if (second.ok) return second.value
    throw new AppError('SCHEMA_INVALID', `Model output did not match the schema: ${second.error}`)
  }

  private tryValidate(raw: string): { ok: true; value: GeneratedDraft } | { ok: false; error: string } {
    let json: unknown
    try {
      json = parseModelJson(raw)
    } catch (error) {
      return { ok: false, error: String(error) }
    }
    const parsed = generatedDraft.safeParse(json)
    if (parsed.success) return { ok: true, value: parsed.data }
    return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }
  }

  private persistDraft(
    folder: string,
    draft: Draft,
    url: string,
    template: TemplateId,
    model: string | null,
    postId: string,
    articleId: string
  ): void {
    const linkInPost = this.settings.get().styleProfile.linkPlacement === 'in_post'
    const caption = composeCaption(draft, url, linkInPost)
    this.artifacts.writeDraft(folder, draft)
    this.artifacts.writeCaptionAndTranscript(folder, caption, composeTranscript(draft, caption))
    const now = new Date().toISOString()
    const manifest: PostManifest = {
      schemaVersion: 1,
      postId,
      articleId,
      template,
      model,
      currentRevision: 1,
      createdAt: now,
      updatedAt: now
    }
    this.artifacts.writeManifest(folder, manifest)
    this.artifacts.writeRevision(folder, 1, draft)
  }

  private recordRun(
    postId: string,
    operation: string,
    model: string | null,
    status: 'success' | 'error',
    errorCode: string | null,
    startedAt: string,
    startedMs: number
  ): void {
    this.runs.insert({
      id: newId(),
      postId,
      operation,
      model,
      promptVersion: GENERATION_PROMPT_VERSION,
      status,
      errorCode,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - startedMs
    })
  }
}
