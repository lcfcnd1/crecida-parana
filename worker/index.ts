import { createApi } from './api';
import { tryHandleIngest } from './ingest';
import type { Env } from './env';
import { handleSnapshotGet } from './snapshot/http';
import { handleScheduled } from './scheduled';

const api = createApi();

export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    await handleScheduled(controller, env, ctx);
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/snapshot' && request.method === 'GET') {
      return handleSnapshotGet(env);
    }

    const ingest = await tryHandleIngest(request, env, url);
    if (ingest) return ingest;

    if (url.pathname.startsWith('/api/')) {
      return api.fetch(request, env, ctx);
    }

    if (url.pathname === '/__scheduled' || url.pathname.startsWith('/__cron/')) {
      return new Response('Not Found', { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;