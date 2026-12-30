export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_NAME: string;
  USER_AGENT: string;
  /** Secreto: `wrangler secret put INGEST_TOKEN` (mismo valor que GitHub Actions). */
  INGEST_TOKEN?: string;
  /** Fine-grained PAT: Actions Read and write en este repo → dispara ingest.yml cada 15 min. */
  GITHUB_DISPATCH_TOKEN?: string;
}