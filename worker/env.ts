export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_NAME: string;
  USER_AGENT: string;
  /** Solo en `.dev.vars` local: habilita GET /__scheduled */
  ENABLE_DEV_SCHEDULED?: string;
  /** Secreto de producción: `wrangler secret put CRON_TRIGGER_TOKEN` */
  CRON_TRIGGER_TOKEN?: string;
}