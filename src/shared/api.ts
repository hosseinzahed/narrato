import type { Result } from './result'
import type { Settings, StorageInfo, UpdateSettingsInput } from './domain/settings'
import type {
  AddFeedInput,
  DiscoveredFeed,
  Feed,
  OpmlImportEntry,
  UpdateFeedInput
} from './domain/feed'
import type {
  Article,
  ArticleContent,
  ArticleFilter,
  ArticleState,
  ImportUrlInput
} from './domain/article'
import type { Post, PostStatus, RegenerateSection } from './domain/draft'
import type { AuthStatus, DeviceCodePrompt, ModelList } from './domain/auth'

/** Result of preparing the LinkedIn manual-publish handoff. */
export interface HandoffPayload {
  caption: string
  pdfPath: string
  postFolder: string
  linkedInUrl: string
}

export interface GenerateInput {
  articleId: string
  template?: string | undefined
}

export interface RegenerateInput {
  postId: string
  section: RegenerateSection
  /** Slide id, required when section === 'slide'. */
  slideId?: string | undefined
}

export interface JobProgress {
  jobId: string
  kind: string
  message: string
  done: boolean
}

/**
 * The complete, typed surface exposed on `window.narrato`. Every method returns
 * a {@link Result} — nothing throws across the bridge.
 */
export interface NarratoApi {
  system: {
    getStorageInfo(): Promise<Result<StorageInfo>>
    openPath(path: string): Promise<Result<void>>
    openExternal(url: string): Promise<Result<void>>
    copyText(text: string): Promise<Result<void>>
  }
  settings: {
    get(): Promise<Result<Settings>>
    update(input: UpdateSettingsInput): Promise<Result<Settings>>
  }
  feeds: {
    list(): Promise<Result<Feed[]>>
    add(input: AddFeedInput): Promise<Result<Feed>>
    update(input: UpdateFeedInput): Promise<Result<Feed>>
    remove(id: string): Promise<Result<void>>
    refresh(id: string): Promise<Result<Feed>>
    refreshAll(): Promise<Result<Feed[]>>
    discover(siteUrl: string): Promise<Result<DiscoveredFeed[]>>
    importOpmlPreview(xml: string): Promise<Result<OpmlImportEntry[]>>
    importOpmlApply(feedUrls: string[]): Promise<Result<Feed[]>>
    exportOpml(): Promise<Result<string>>
  }
  articles: {
    list(filter: ArticleFilter): Promise<Result<Article[]>>
    sources(): Promise<Result<string[]>>
    importUrl(input: ImportUrlInput): Promise<Result<Article>>
    setState(id: string, state: ArticleState): Promise<Result<Article>>
    getContent(id: string): Promise<Result<ArticleContent>>
  }
  posts: {
    list(): Promise<Result<Post[]>>
    get(id: string): Promise<Result<Post>>
    remove(id: string): Promise<Result<void>>
    setStatus(id: string, status: PostStatus): Promise<Result<Post>>
    setPublishedUrl(id: string, url: string | null): Promise<Result<Post>>
    save(post: Post): Promise<Result<Post>>
    prepareHandoff(id: string): Promise<Result<HandoffPayload>>
  }
  generation: {
    generate(input: GenerateInput): Promise<Result<Post>>
    regenerate(input: RegenerateInput): Promise<Result<Post>>
    export(postId: string): Promise<Result<Post>>
  }
  auth: {
    status(): Promise<Result<AuthStatus>>
    signIn(): Promise<Result<AuthStatus>>
    cancelSignIn(): Promise<Result<void>>
    listModels(refresh?: boolean): Promise<Result<ModelList>>
  }
  events: {
    onAuthStatusChanged(cb: (status: AuthStatus) => void): () => void
    onDeviceCodePrompt(cb: (prompt: DeviceCodePrompt) => void): () => void
    onFeedsChanged(cb: () => void): () => void
    onJobProgress(cb: (progress: JobProgress) => void): () => void
  }
}

declare global {
  interface Window {
    narrato: NarratoApi
  }
}
