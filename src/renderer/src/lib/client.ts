import { unwrap } from '@shared/result'
import type { NarratoApi } from '@shared/api'

/** The typed bridge exposed by the preload. */
const bridge: NarratoApi = window.narrato

/**
 * Thin client that unwraps every {@link Result} into a value or a thrown Error,
 * so TanStack Query can treat failures uniformly. Grouped to mirror the bridge.
 */
export const client = {
  system: {
    getStorageInfo: async () => unwrap(await bridge.system.getStorageInfo()),
    openPath: async (path: string) => unwrap(await bridge.system.openPath(path)),
    openExternal: async (url: string) => unwrap(await bridge.system.openExternal(url)),
    copyText: async (text: string) => unwrap(await bridge.system.copyText(text))
  },
  settings: {
    get: async () => unwrap(await bridge.settings.get()),
    update: async (input: Parameters<NarratoApi['settings']['update']>[0]) =>
      unwrap(await bridge.settings.update(input))
  },
  feeds: {
    list: async () => unwrap(await bridge.feeds.list()),
    add: async (input: Parameters<NarratoApi['feeds']['add']>[0]) =>
      unwrap(await bridge.feeds.add(input)),
    update: async (input: Parameters<NarratoApi['feeds']['update']>[0]) =>
      unwrap(await bridge.feeds.update(input)),
    remove: async (id: string) => unwrap(await bridge.feeds.remove(id)),
    refresh: async (id: string) => unwrap(await bridge.feeds.refresh(id)),
    refreshAll: async () => unwrap(await bridge.feeds.refreshAll()),
    discover: async (siteUrl: string) => unwrap(await bridge.feeds.discover(siteUrl)),
    importOpmlPreview: async (xml: string) => unwrap(await bridge.feeds.importOpmlPreview(xml)),
    importOpmlApply: async (feedUrls: string[]) => unwrap(await bridge.feeds.importOpmlApply(feedUrls)),
    exportOpml: async () => unwrap(await bridge.feeds.exportOpml())
  },
  articles: {
    list: async (filter: Parameters<NarratoApi['articles']['list']>[0]) =>
      unwrap(await bridge.articles.list(filter)),
    sources: async () => unwrap(await bridge.articles.sources()),
    importUrl: async (input: Parameters<NarratoApi['articles']['importUrl']>[0]) =>
      unwrap(await bridge.articles.importUrl(input)),
    setState: async (id: string, state: Parameters<NarratoApi['articles']['setState']>[1]) =>
      unwrap(await bridge.articles.setState(id, state)),
    getContent: async (id: string) => unwrap(await bridge.articles.getContent(id))
  },
  posts: {
    list: async () => unwrap(await bridge.posts.list()),
    get: async (id: string) => unwrap(await bridge.posts.get(id)),
    remove: async (id: string) => unwrap(await bridge.posts.remove(id)),
    setStatus: async (id: string, status: Parameters<NarratoApi['posts']['setStatus']>[1]) =>
      unwrap(await bridge.posts.setStatus(id, status)),
    setPublishedUrl: async (id: string, url: string | null) =>
      unwrap(await bridge.posts.setPublishedUrl(id, url)),
    save: async (post: Parameters<NarratoApi['posts']['save']>[0]) =>
      unwrap(await bridge.posts.save(post)),
    prepareHandoff: async (id: string) => unwrap(await bridge.posts.prepareHandoff(id))
  },
  generation: {
    generate: async (input: Parameters<NarratoApi['generation']['generate']>[0]) =>
      unwrap(await bridge.generation.generate(input)),
    regenerate: async (input: Parameters<NarratoApi['generation']['regenerate']>[0]) =>
      unwrap(await bridge.generation.regenerate(input)),
    export: async (postId: string) => unwrap(await bridge.generation.export(postId))
  },
  auth: {
    status: async () => unwrap(await bridge.auth.status()),
    signIn: async () => unwrap(await bridge.auth.signIn()),
    cancelSignIn: async () => unwrap(await bridge.auth.cancelSignIn()),
    listModels: async (refresh?: boolean) => unwrap(await bridge.auth.listModels(refresh))
  },
  events: bridge.events
}
