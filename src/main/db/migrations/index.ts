/**
 * Ordered schema migrations. Each `up` runs inside a transaction; `version`
 * must be strictly increasing and never reused. Never edit a shipped migration
 * — add a new one.
 */
export interface Migration {
  version: number
  name: string
  up: string
}

export const migrations: Migration[] = [
  {
    version: 1,
    name: 'init',
    up: /* sql */ `
      CREATE TABLE feeds (
        id            TEXT PRIMARY KEY,
        title         TEXT NOT NULL,
        feed_url      TEXT NOT NULL UNIQUE,
        site_url      TEXT,
        source_name   TEXT NOT NULL,
        enabled       INTEGER NOT NULL DEFAULT 1,
        favicon_url   TEXT,
        added_at      TEXT NOT NULL,
        last_fetched_at TEXT,
        health        TEXT NOT NULL DEFAULT 'unknown',
        last_error    TEXT
      );

      CREATE TABLE feed_tags (
        id    INTEGER PRIMARY KEY AUTOINCREMENT,
        name  TEXT NOT NULL UNIQUE
      );

      CREATE TABLE feed_tag_links (
        feed_id TEXT NOT NULL REFERENCES feeds(id) ON DELETE CASCADE,
        tag_id  INTEGER NOT NULL REFERENCES feed_tags(id) ON DELETE CASCADE,
        PRIMARY KEY (feed_id, tag_id)
      );

      CREATE TABLE articles (
        id            TEXT PRIMARY KEY,
        feed_id       TEXT REFERENCES feeds(id) ON DELETE SET NULL,
        source_name   TEXT NOT NULL,
        title         TEXT NOT NULL,
        url           TEXT NOT NULL,
        canonical_url TEXT NOT NULL,
        author        TEXT,
        published_at  TEXT,
        retrieved_at  TEXT NOT NULL,
        excerpt       TEXT,
        guid          TEXT,
        content_hash  TEXT,
        extraction    TEXT NOT NULL DEFAULT 'none',
        extraction_warnings TEXT NOT NULL DEFAULT '[]',
        state         TEXT NOT NULL DEFAULT 'new'
      );

      CREATE UNIQUE INDEX idx_articles_canonical ON articles(canonical_url);
      CREATE INDEX idx_articles_feed ON articles(feed_id);
      CREATE INDEX idx_articles_state ON articles(state);
      CREATE INDEX idx_articles_published ON articles(published_at);

      CREATE TABLE posts (
        id            TEXT PRIMARY KEY,
        article_id    TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
        folder        TEXT NOT NULL UNIQUE,
        template      TEXT NOT NULL DEFAULT 'clean',
        status        TEXT NOT NULL DEFAULT 'draft',
        model         TEXT,
        created_at    TEXT NOT NULL,
        updated_at    TEXT NOT NULL,
        published_url TEXT
      );

      CREATE INDEX idx_posts_article ON posts(article_id);
      CREATE INDEX idx_posts_status ON posts(status);

      CREATE TABLE generation_runs (
        id          TEXT PRIMARY KEY,
        post_id     TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        operation   TEXT NOT NULL,
        model       TEXT,
        prompt_version TEXT,
        status      TEXT NOT NULL,
        error_code  TEXT,
        started_at  TEXT NOT NULL,
        finished_at TEXT,
        duration_ms INTEGER
      );

      CREATE INDEX idx_runs_post ON generation_runs(post_id);

      CREATE TABLE exports (
        id          TEXT PRIMARY KEY,
        post_id     TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        format      TEXT NOT NULL,
        path        TEXT NOT NULL,
        checksum    TEXT,
        created_at  TEXT NOT NULL
      );

      CREATE INDEX idx_exports_post ON exports(post_id);

      CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `
  }
]
