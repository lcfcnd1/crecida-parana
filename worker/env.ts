export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_NAME: string;
  USER_AGENT: string;
  /** Solo en `.dev.vars` local: habilita GET /__scheduled */
  ENABLE_DEV_SCHEDULED?: string;
}