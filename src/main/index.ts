import { app, BrowserWindow, Menu } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServices, type Services } from './context'
import { registerIpc } from './ipc/registry'
import { applyCsp, createMainWindow } from './window'
import { createLogger } from './util/logger'
import { findCopilotCli, ghAuthToken } from './services/generation/ghCli'

const log = createLogger('main')

let services: Services | null = null

// Single-instance: focus the existing window instead of starting a second app.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  app.whenReady().then(bootstrap).catch((error) => {
    log.error('failed to start', error)
    app.quit()
  })
}

async function bootstrap(): Promise<void> {
  applyCsp()

  // Single-user desktop app: no default application menu is needed.
  Menu.setApplicationMenu(null)

  services = createServices()
  registerIpc(services)

  createMainWindow()

  void writeStartupDiagnostics()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })

  // Best-effort startup refresh; never blocks window creation.
  void startupRefresh()
}

/** Writes a one-shot auth self-check to userData so sign-in issues are debuggable. */
async function writeStartupDiagnostics(): Promise<void> {
  if (!services) return
  try {
    const status = await services.auth.status(true)
    const diag = {
      at: new Date().toISOString(),
      status,
      copilotCliResolved: findCopilotCli() ?? null,
      ghLoginDetected: Boolean(await ghAuthToken())
    }
    writeFileSync(join(app.getPath('userData'), 'auth-diag.json'), JSON.stringify(diag, null, 2))
    log.info(`startup auth diagnostics written: state=${status.state}`)
  } catch (error) {
    log.warn('diagnostics failed', error)
  }
}

async function startupRefresh(): Promise<void> {
  if (!services) return
  try {
    if (services.settings.get().refreshOnStartup) {
      await services.feeds.refreshAll()
    }
  } catch (error) {
    log.warn('startup refresh failed', error)
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  void services?.gateway.dispose()
  try {
    services?.db.close()
  } catch (error) {
    log.warn('db close failed', error)
  }
})
