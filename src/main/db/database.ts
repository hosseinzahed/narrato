import Database from 'better-sqlite3'
import { existsSync, copyFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { AppError } from '@shared/errors'
import { createLogger } from '../util/logger'
import { migrations } from './migrations'

const log = createLogger('db')

export type Db = Database.Database

/**
 * Opens the SQLite database, enforces foreign keys + WAL, and runs any pending
 * migrations inside transactions. Backs up the file before applying migrations
 * so a failed upgrade never leaves a half-migrated database.
 */
export function openDatabase(file: string): Db {
  mkdirSync(dirname(file), { recursive: true })
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')

  migrate(db, file)
  return db
}

function currentVersion(db: Db): number {
  const row = db.pragma('user_version', { simple: true })
  return typeof row === 'number' ? row : 0
}

function migrate(db: Db, file: string): void {
  const from = currentVersion(db)
  const pending = migrations.filter((m) => m.version > from).sort((a, b) => a.version - b.version)
  if (pending.length === 0) {
    log.debug(`schema up to date at version ${from}`)
    return
  }

  if (from > 0 && existsSync(file)) {
    const backup = `${file}.backup-v${from}-${Date.now()}`
    try {
      copyFileSync(file, backup)
      log.info(`backed up database before migration → ${backup}`)
    } catch (error) {
      log.warn('database backup failed; aborting migration', error)
      throw new AppError('MIGRATION', 'Could not back up database before migrating')
    }
  }

  for (const migration of pending) {
    log.info(`applying migration ${migration.version} (${migration.name})`)
    const run = db.transaction(() => {
      db.exec(migration.up)
      db.pragma(`user_version = ${migration.version}`)
    })
    try {
      run()
    } catch (error) {
      throw new AppError('MIGRATION', `Migration ${migration.version} failed: ${String(error)}`)
    }
  }
}
