import { EventEmitter } from 'node:events'
import type { AuthStatus, DeviceCodePrompt } from '@shared/domain/auth'
import type { JobProgress } from '@shared/api'

/**
 * Typed in-process event bus. The window layer subscribes and forwards these to
 * the renderer over well-known channels; services stay decoupled from Electron.
 */
export interface AppEventMap {
  authStatusChanged: AuthStatus
  deviceCodePrompt: DeviceCodePrompt
  feedsChanged: void
  jobProgress: JobProgress
}

class TypedEmitter {
  private readonly emitter = new EventEmitter()

  on<K extends keyof AppEventMap>(event: K, listener: (payload: AppEventMap[K]) => void): () => void {
    this.emitter.on(event, listener as (payload: unknown) => void)
    return () => this.emitter.off(event, listener as (payload: unknown) => void)
  }

  emit<K extends keyof AppEventMap>(event: K, payload: AppEventMap[K]): void {
    this.emitter.emit(event, payload)
  }
}

export const appEvents = new TypedEmitter()
