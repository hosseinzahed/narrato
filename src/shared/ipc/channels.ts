/**
 * Canonical IPC channel names. Grouped by domain. The renderer never uses these
 * directly — it calls the typed {@link NarratoApi}; these bind preload⇄main.
 */
export const CHANNELS = {
  system: {
    getStorageInfo: 'system:getStorageInfo',
    openPath: 'system:openPath',
    openExternal: 'system:openExternal',
    copyText: 'system:copyText'
  },
  settings: {
    get: 'settings:get',
    update: 'settings:update'
  },
  feeds: {
    list: 'feeds:list',
    add: 'feeds:add',
    update: 'feeds:update',
    remove: 'feeds:remove',
    refresh: 'feeds:refresh',
    refreshAll: 'feeds:refreshAll',
    discover: 'feeds:discover',
    importOpmlPreview: 'feeds:importOpmlPreview',
    importOpmlApply: 'feeds:importOpmlApply',
    exportOpml: 'feeds:exportOpml'
  },
  articles: {
    list: 'articles:list',
    sources: 'articles:sources',
    importUrl: 'articles:importUrl',
    setState: 'articles:setState',
    getContent: 'articles:getContent'
  },
  posts: {
    list: 'posts:list',
    get: 'posts:get',
    remove: 'posts:remove',
    setStatus: 'posts:setStatus',
    setPublishedUrl: 'posts:setPublishedUrl',
    save: 'posts:save',
    prepareHandoff: 'posts:prepareHandoff'
  },
  generation: {
    generate: 'generation:generate',
    regenerate: 'generation:regenerate',
    export: 'generation:export'
  },
  auth: {
    status: 'auth:status',
    signIn: 'auth:signIn',
    cancelSignIn: 'auth:cancelSignIn',
    listModels: 'auth:listModels'
  }
} as const

/** Main→renderer push events. */
export const EVENTS = {
  authStatusChanged: 'event:authStatusChanged',
  deviceCodePrompt: 'event:deviceCodePrompt',
  feedsChanged: 'event:feedsChanged',
  jobProgress: 'event:jobProgress'
} as const

export type EventName = (typeof EVENTS)[keyof typeof EVENTS]
