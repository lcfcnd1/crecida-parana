export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_NAME: string;
  USER_AGENT: string;
  /** Secreto: `wrangler secret put INGEST_TOKEN` (mismo valor que GitHub Actions). */
  INGEST_TOKEN?: string;
}