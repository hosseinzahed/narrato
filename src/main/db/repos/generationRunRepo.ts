import type { Db } from '../database'

export interface GenerationRunInsert {
  id: string
  postId: string
  operation: string
  model: string | null
  promptVersion: string
  status: 'success' | 'error'
  errorCode: string | null
  startedAt: string
  finishedAt: string
  durationMs: number
}

/** Records the provenance of each generation/regeneration for a post. */
export class GenerationRunRepo {
  constructor(private readonly db: Db) {}

  insert(run: GenerationRunInsert): void {
    this.db
      .prepare(
        `INSERT INTO generation_runs(
           id, post_id, operation, model, prompt_version, status, error_code,
           started_at, finished_at, duration_ms
         ) VALUES(
           @id, @postId, @operation, @model, @promptVersion, @status, @errorCode,
           @startedAt, @finishedAt, @durationMs
         )`
      )
      .run(run)
  }
}
