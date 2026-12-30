import {
  CRON_EXPRESSION_BY_TASK,
  FUENTE_KEYS_BY_TASK,
  type CronTaskId,
  isCronTaskId,
} from '../shared/cron-tasks';
import { getCronState, getFuenteMetaRows, setCronState } from './db/meta';
import type { Env } from './env';
import { runCronTaskById } from './scheduled';

const MANUAL_COOLDOWN_MS = 60_000;
const CRON_TRIGGER_PREFIX = '/__cron/';

function timingSafeEqual(expected: string, provided: string): boolean {
  const enc = new TextEncoder();
  const a = enc.encode(expected);
  const b = enc.encode(provided);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization');
  if (!header) return null;
  const m = /^Bearer\s+(.+)$/i.exec(header);
  return m?.[1]?.trim() ?? null;
}

function isCronTriggerConfigured(env: Env): boolean {
  const secret = env.CRON_TRIGGER_TOKEN;
  return typeof secret === 'string' && secret.length > 0;
}

function isAuthorized(request: Request, env: Env): boolean {
  if (!isCronTriggerConfigured(env)) return false;
  const token = extractBearerToken(request);
  if (!token) return false;
  return timingSafeEqual(env.CRON_TRIGGER_TOKEN!, token);
}

function notFound(): Response {
  return new Response('Not Found', { status: 404 });
}

function manualTriggerStateKey(taskId: CronTaskId): string {
  return `manual_trigger_ms:${taskId}`;
}

export async function tryHandleCronTrigger(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith(CRON_TRIGGER_PREFIX)) return null;

  const taskSlug = url.pathname.slice(CRON_TRIGGER_PREFIX.length).replace(/\/$/, '');
  if (!taskSlug || taskSlug.includes('/')) return notFound();

  if (!isAuthorized(request, env)) return notFound();

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  if (!isCronTaskId(taskSlug)) return notFound();

  const taskId = taskSlug;
  const lastMs = await getCronState(env.DB, manualTriggerStateKey(taskId));
  if (lastMs) {
    const elapsed = Date.now() - Number.parseInt(lastMs, 10);
    if (Number.isFinite(elapsed) && elapsed < MANUAL_COOLDOWN_MS) {
      return Response.json(
        { task: taskId, ok: false, error: 'rate_limited', retryAfterSeconds: Math.ceil((MANUAL_COOLDOWN_MS - elapsed) / 1000) },
        { status: 429 },
      );
    }
  }

  await setCronState(env.DB, manualTriggerStateKey(taskId), String(Date.now()));

  let ok = true;
  let errorMessage: string | undefined;
  try {
    await runCronTaskById(taskId, env);
  } catch (e) {
    ok = false;
    errorMessage = e instanceof Error ? e.message : String(e);
  }

  const fuentes = await getFuenteMetaRows(env.DB, FUENTE_KEYS_BY_TASK[taskId]);

  return Response.json({
    task: taskId,
    cron: CRON_EXPRESSION_BY_TASK[taskId],
    ok,
    ...(errorMessage ? { error: errorMessage } : {}),
    fuentes,
  });
}