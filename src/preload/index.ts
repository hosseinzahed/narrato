import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, EVENTS } from '@shared/ipc/channels'
import type { NarratoApi } from '@shared/api'

/** Invoke a channel; the main process always resolves with a Result envelope. */
function invoke<T>(channel: string, payload?: unknown): Promise<T> {
  return ipcRenderer.invoke(channel, payload) as Promise<T>
}

/** Subscribe to a push event; returns an unsubscribe function. */
function on<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.off(channel, listener)
}

const api: NarratoApi = {
  system: {
    getStorageInfo: () => invoke(CHANNELS.system.getStorageInfo),
    openPath: (path) => invoke(CHANNELS.system.openPath, path),
    openExternal: (url) => invoke(CHANNELS.system.openExternal, url),
    copyText: (text) => invoke(CHANNELS.system.copyText, text)
  },
  settings: {
    get: () => invoke(CHANNELS.settings.get),
    update: (input) => invoke(CHANNELS.settings.update, input)
  },
  feeds: {
    list: () => invoke(CHANNELS.feeds.list),
    add: (input) => invoke(CHANNELS.feeds.add, input),
    update: (input) => invoke(CHANNELS.feeds.update, input),
    remove: (id) => invoke(CHANNELS.feeds.remove, id),
    refresh: (id) => invoke(CHANNELS.feeds.refresh, id),
    refreshAll: () => invoke(CHANNELS.feeds.refreshAll),
    discover: (siteUrl) => invoke(CHANNELS.feeds.discover, siteUrl),
    importOpmlPreview: (xml) => invoke(CHANNELS.feeds.importOpmlPreview, xml),
    importOpmlApply: (feedUrls) => invoke(CHANNELS.feeds.importOpmlApply, feedUrls),
    exportOpml: () => invoke(CHANNELS.feeds.exportOpml)
  },
  articles: {
    list: (filter) => invoke(CHANNELS.articles.list, filter),
    sources: () => invoke(CHANNELS.articles.sources),
    importUrl: (input) => invoke(CHANNELS.articles.importUrl, input),
    setState: (id, state) => invoke(CHANNELS.articles.setState, { id, state }),
    getContent: (id) => invoke(CHANNELS.articles.getContent, id)
  },
  posts: {
    list: () => invoke(CHANNELS.posts.list),
    get: (id) => invoke(CHANNELS.posts.get, id),
    remove: (id) => invoke(CHANNELS.posts.remove, id),
    setStatus: (id, status) => invoke(CHANNELS.posts.setStatus, { id, status }),
    setPublishedUrl: (id, url) => invoke(CHANNELS.posts.setPublishedUrl, { id, url }),
    save: (post) => invoke(CHANNELS.posts.save, post),
    prepareHandoff: (id) => invoke(CHANNELS.posts.prepareHandoff, id)
  },
  generation: {
    generate: (input) => invoke(CHANNELS.generation.generate, input),
    regenerate: (input) => invoke(CHANNELS.generation.regenerate, input),
    export: (postId) => invoke(CHANNELS.generation.export, postId)
  },
  auth: {
    status: () => invoke(CHANNELS.auth.status),
    signIn: () => invoke(CHANNELS.auth.signIn),
    cancelSignIn: () => invoke(CHANNELS.auth.cancelSignIn),
    listModels: (refresh) => invoke(CHANNELS.auth.listModels, refresh)
  },
  events: {
    onAuthStatusChanged: (cb) => on(EVENTS.authStatusChanged, cb),
    onDeviceCodePrompt: (cb) => on(EVENTS.deviceCodePrompt, cb),
    onFeedsChanged: (cb) => on(EVENTS.feedsChanged, cb),
    onJobProgress: (cb) => on(EVENTS.jobProgress, cb)
  }
}

contextBridge.exposeInMainWorld('narrato', api)
