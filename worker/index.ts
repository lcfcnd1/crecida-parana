import { createApi } from './api';
import type { Env } from './env';
import { handleScheduled } from './scheduled';

const api = createApi();

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return api.fetch(request, env, ctx);
    }

    if (url.pathname === '/__scheduled' && request.method === 'GET') {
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