import { openDatabase, type Db } from './db/database'
import { paths } from './util/paths'
import { SettingsRepo } from './db/repos/settingsRepo'
import { FeedRepo } from './db/repos/feedRepo'
import { ArticleRepo } from './db/repos/articleRepo'
import { PostRepo } from './db/repos/postRepo'
import { GenerationRunRepo } from './db/repos/generationRunRepo'
import { SettingsService } from './services/SettingsService'
import { ContentService } from './services/ContentService'
import { FeedService } from './services/FeedService'
import { ArticleService } from './services/ArticleService'
import { ArtifactService } from './services/ArtifactService'
import { PostService } from './services/PostService'
import { GenerationService } from './services/GenerationService'
import { ExportService } from './services/ExportService'
import { AuthService } from './services/AuthService'
import { TokenStore } from './services/TokenStore'
import { CopilotGateway } from './services/generation/CopilotGateway'
import { ghAuthToken } from './services/generation/ghCli'
import type { GenerationGateway } from './services/generation/GenerationGateway'

export interface Services {
  db: Db
  settings: SettingsService
  feeds: FeedService
  articles: ArticleService
  posts: PostService
  generation: GenerationService
  exports: ExportService
  auth: AuthService
  gateway: GenerationGateway
}

/** Constructs the fully-wired service graph. Call once at app startup. */
export function createServices(): Services {
  const db = openDatabase(paths.database())

  const settingsRepo = new SettingsRepo(db)
  const feedRepo = new FeedRepo(db)
  const articleRepo = new ArticleRepo(db)
  const postRepo = new PostRepo(db)
  const runRepo = new GenerationRunRepo(db)

  const settings = new SettingsService(settingsRepo)
  const content = new ContentService()
  const feeds = new FeedService(feedRepo, articleRepo)
  const articles = new ArticleService(articleRepo, content)
  const artifacts = new ArtifactService()
  const posts = new PostService(postRepo, articleRepo, artifacts, settings)

  const tokens = new TokenStore()
  // Resolve auth strictly from an explicit sign-in token or the local gh CLI
  // login (shared across terminals) — never from ambient environment variables.
  const resolveToken = async (): Promise<string | null> => tokens.get() ?? (await ghAuthToken())
  const gateway = new CopilotGateway(resolveToken)
  const auth = new AuthService(gateway, tokens)
  const generation = new GenerationService(
    gateway,
    articles,
    articleRepo,
    settings,
    artifacts,
    posts,
    postRepo,
    runRepo
  )
  const exports = new ExportService(postRepo, posts, artifacts, settings)

  return { db, settings, feeds, articles, posts, generation, exports, auth, gateway }
}
