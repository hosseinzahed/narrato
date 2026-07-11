/* Minimal leveled logger. Avoids pulling a dependency for the main process. */

type Level = 'debug' | 'info' | 'warn' | 'error'

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 }
const threshold: number = order[(process.env.NARRATO_LOG_LEVEL as Level) ?? 'info'] ?? order.info

function emit(level: Level, scope: string, message: string, meta?: unknown): void {
  if (order[level] < threshold) return
  const prefix = `[${new Date().toISOString()}] ${level.toUpperCase()} (${scope})`
  if (meta !== undefined) {
    console[level === 'debug' ? 'log' : level](prefix, message, meta)
  } else {
    console[level === 'debug' ? 'log' : level](prefix, message)
  }
}

export function createLogger(scope: string) {
  return {
    debug: (m: string, meta?: unknown) => emit('debug', scope, m, meta),
    info: (m: string, meta?: unknown) => emit('info', scope, m, meta),
    warn: (m: string, meta?: unknown) => emit('warn', scope, m, meta),
    error: (m: string, meta?: unknown) => emit('error', scope, m, meta)
  }
}

export type Logger = ReturnType<typeof createLogger>
