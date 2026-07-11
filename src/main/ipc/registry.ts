import { ipcMain, shell, clipboard, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { AppError } from '@shared/errors'
import { ok, err, type Result } from '@shared/result'
import { CHANNELS } from '@shared/ipc/channels'
import { storageInfo, updateSettingsInput } from '@shared/domain/settings'
import { addFeedInput, updateFeedInput } from '@shared/domain/feed'
import { articleFilter, articleState, importUrlInput } from '@shared/domain/article'
import { postStatus, regenerateSection, post as postSchema } from '@shared/domain/draft'
import { httpUrl } from '@shared/domain/common'
import type { Services } from '../context'
import { paths } from '../util/paths'
import { dirSize } from '../util/fs'
import { createLogger } from '../util/logger'

const log = createLogger('ipc')

/** Only these hosts may be opened externally. */
const ALLOWED_EXTERNAL = /^https:\/\/([a-z0-9-]+\.)*linkedin\.com\//i

/**
 * Registers every IPC handler. Each handler validates its input with Zod and
 * returns a {@link Result} — nothing throws across the bridge. Handlers are
 * authorized to the app's own frames only.
 */
export function registerIpc(services: Services): void {
  const s = CHANNELS

  // --- system ---
  handle(s.system.getStorageInfo, z.void(), async () =>
    storageInfo.parse({
      userDataPath: paths.userData(),
      postsPath: paths.postsRoot(),
      databasePath: paths.database(),
      postCount: services.posts.count(),
      bytesUsed: dirSize(paths.userData())
    })
  )
  handle(s.system.openPath, z.string(), async (p) => {
    await shell.openPath(p)
  })
  handle(s.system.openExternal, z.string(), async (url) => {
    if (!ALLOWED_EXTERNAL.test(url)) {
      throw new AppError('BLOCKED_URL', 'Only LinkedIn HTTPS links may be opened')
    }
    await shell.openExternal(url)
  })
  handle(s.system.copyText, z.string(), async (text) => {
    clipboard.writeText(text)
  })

  // --- settings ---
  handle(s.settings.get, z.void(), async () => services.settings.get())
  handle(s.settings.update, updateSettingsInput, async (input) => services.settings.update(input))

  // --- feeds ---
  handle(s.feeds.list, z.void(), async () => services.feeds.list())
  handle(s.feeds.add, addFeedInput, async (input) => services.feeds.add(input))
  handle(s.feeds.update, updateFeedInput, async (input) => services.feeds.update(input))
  handle(s.feeds.remove, z.string().uuid(), async (id) => {
    services.feeds.remove(id)
  })
  handle(s.feeds.refresh, z.string().uuid(), async (id) => services.feeds.refresh(id))
  handle(s.feeds.refreshAll, z.void(), async () => services.feeds.refreshAll())
  handle(s.feeds.discover, httpUrl, async (url) => services.feeds.discover(url))
  handle(s.feeds.importOpmlPreview, z.string(), async (xml) => services.feeds.importOpmlPreview(xml))
  handle(s.feeds.importOpmlApply, z.array(httpUrl), async (urls) => services.feeds.importOpmlApply(urls))
  handle(s.feeds.exportOpml, z.void(), async () => services.feeds.exportOpml())

  // --- articles ---
  handle(s.articles.list, articleFilter, async (filter) => services.articles.list(filter))
  handle(s.articles.sources, z.void(), async () => services.articles.sources())
  handle(s.articles.importUrl, importUrlInput, async (input) => services.articles.importUrl(input.url))
  handle(
    s.articles.setState,
    z.object({ id: z.string().uuid(), state: articleState }),
    async ({ id, state }) => services.articles.setState(id, state)
  )
  handle(s.articles.getContent, z.string().uuid(), async (id) => services.articles.getContent(id))

  // --- posts ---
  handle(s.posts.list, z.void(), async () => services.posts.list())
  handle(s.posts.get, z.string().uuid(), async (id) => services.posts.get(id))
  handle(s.posts.remove, z.string().uuid(), async (id) => {
    services.posts.remove(id)
  })
  handle(
    s.posts.setStatus,
    z.object({ id: z.string().uuid(), status: postStatus }),
    async ({ id, status }) => services.posts.setStatus(id, status)
  )
  handle(
    s.posts.setPublishedUrl,
    z.object({ id: z.string().uuid(), url: z.string().url().nullable() }),
    async ({ id, url }) => services.posts.setPublishedUrl(id, url)
  )
  handle(s.posts.save, z.unknown(), async (postValue) =>
    services.posts.save(postSchema.parse(postValue))
  )
  handle(s.posts.prepareHandoff, z.string().uuid(), async (id) => services.posts.prepareHandoff(id))

  // --- generation ---
  handle(
    s.generation.generate,
    z.object({ articleId: z.string().uuid(), template: z.string().optional() }),
    async (input) => services.generation.generate(input)
  )
  handle(
    s.generation.regenerate,
    z.object({
      postId: z.string().uuid(),
      section: regenerateSection,
      slideId: z.string().optional()
    }),
    async (input) => services.generation.regenerate(input)
  )
  handle(s.generation.export, z.string().uuid(), async (postId) => services.exports.export(postId))

  // --- auth ---
  handle(s.auth.status, z.void(), async () => services.auth.status(true))
  handle(s.auth.signIn, z.void(), async () => services.auth.signIn())
  handle(s.auth.cancelSignIn, z.void(), async () => {
    await services.auth.cancelSignIn()
  })
  handle(s.auth.listModels, z.boolean().optional(), async (refresh) =>
    services.auth.listModels(refresh ?? false)
  )
}

/**
 * Wrap an async handler: validate the sender, parse input with Zod, and convert
 * the return (or any thrown error) into a serialized {@link Result}.
 */
function handle<S extends z.ZodTypeAny, O>(
  channel: string,
  schema: S,
  fn: (input: z.output<S>, event: IpcMainInvokeEvent) => Promise<O>
): void {
  ipcMain.handle(channel, async (event, rawInput): Promise<Result<O>> => {
    try {
      const input = schema.parse(rawInput === undefined ? undefined : rawInput) as z.output<S>
      const value = await fn(input, event)
      return ok(value)
    } catch (error) {
      const appError =
        error instanceof z.ZodError
          ? new AppError('VALIDATION', error.issues.map((i) => i.message).join('; '))
          : AppError.from(error)
      if (appError.code === 'UNKNOWN') log.error(`handler ${channel} failed`, error)
      return err(appError.toSerialized())
    }
  })
}
