import { BrowserWindow, shell, session } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { EVENTS } from '@shared/ipc/channels'
import { appEvents } from './events'

const ALLOWED_EXTERNAL = /^https:\/\/([a-z0-9-]+\.)*linkedin\.com\//i

/**
 * Content-Security-Policy applied to the renderer. No remote content is allowed
 * in production. In development the Vite dev server needs a looser policy: the
 * React Fast Refresh runtime is injected as an inline module script and HMR
 * talks to the dev server over WebSocket, so we permit inline scripts and a
 * ws:/http: connect source for the local dev origin only.
 */
function buildCsp(devUrl: string | undefined): string {
  if (devUrl) {
    return [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' ${devUrl}`,
      "style-src 'self' 'unsafe-inline'",
      'img-src * data: blob:',
      "font-src 'self' data:",
      `connect-src 'self' ${devUrl} ws://localhost:* http://localhost:*`,
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'"
    ].join('; ')
  }
  return [
    "default-src 'self'",
    "script-src 'self'",
    // Tailwind ships a static stylesheet; components use inline style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'"
  ].join('; ')
}

export function applyCsp(): void {
  const csp = buildCsp(process.env['ELECTRON_RENDERER_URL'])
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp]
      }
    })
  })
  // Deny all permission requests (camera, geolocation, notifications, etc.).
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
}

export function createMainWindow(): BrowserWindow {
  const appIconPath = join(__dirname, '../../build/icon.png')
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#1B1F23',
    ...(existsSync(appIconPath) ? { icon: appIconPath } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  win.once('ready-to-show', () => win.show())

  // Block popups and in-window navigation to remote content.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (ALLOWED_EXTERNAL.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (devUrl && url.startsWith(devUrl)) return
    event.preventDefault()
  })
  win.webContents.on('will-attach-webview', (event) => event.preventDefault())

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  forwardEvents(win)
  return win
}

/** Bridge in-process app events to the renderer over well-known channels. */
function forwardEvents(win: BrowserWindow): void {
  const send = (channel: string, payload: unknown): void => {
    if (!win.isDestroyed()) win.webContents.send(channel, payload)
  }
  const unsubs = [
    appEvents.on('authStatusChanged', (p) => send(EVENTS.authStatusChanged, p)),
    appEvents.on('deviceCodePrompt', (p) => send(EVENTS.deviceCodePrompt, p)),
    appEvents.on('feedsChanged', () => send(EVENTS.feedsChanged, undefined)),
    appEvents.on('jobProgress', (p) => send(EVENTS.jobProgress, p))
  ]
  win.on('closed', () => unsubs.forEach((off) => off()))
}
