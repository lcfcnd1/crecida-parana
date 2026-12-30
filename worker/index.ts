import { createApi } from './api';
import { tryHandleCronTrigger } from './cron-trigger';
import { isDevScheduledEnabled } from './dev-scheduled';
import type { Env } from './env';
import { handleScheduled } from './scheduled';
import { handleSnapshotGet } from './snapshot/http';

const api = createApi();

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/snapshot' && request.method === 'GET') {
      return handleSnapshotGet(env);
    }

    if (url.pathname.startsWith('/api/')) {
      return api.fetch(request, env, ctx);
    }

    const cronTrigger = await tryHandleCronTrigger(request, env, url);
    if (cronTrigger) return cronTrigger;

    if (url.pathname === '/__scheduled') {
      if (!isDevScheduledEnabled(env)) {
        return new Response('Not Found', { status: 404 });
      }
      if (request.method !== 'GET') {
        return new Response('Method Not Allowed', { status: 405 });
      }
      const cron = url.searchParams.get('cron') ?? '0 * * * *';
      await handleScheduled({ cron }, env, ctx);
      return new Response(`scheduled ok: ${cron}`);
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduled({ cron: controller.cron }, env, ctx));
  },
} satisfies ExportedHandler<Env>;