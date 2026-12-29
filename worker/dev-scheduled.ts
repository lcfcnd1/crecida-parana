import type { Env } from './env';

/** Solo `true` en `.dev.vars` con wrangler dev; nunca definir en producción. */
export function isDevScheduledEnabled(env: Env): boolean {
  return env.ENABLE_DEV_SCHEDULED === 'true';
}