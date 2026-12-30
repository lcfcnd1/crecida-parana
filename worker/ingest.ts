import { isBearerAuthorized } from '../shared/bearer-auth';
import { SNAPSHOT_ROW_ID, SNAPSHOT_VERSION } from '../shared/snapshot';
import type { Env } from './env';

export const INGEST_MAX_BYTES = 200_000;
const INGEST_PREFIX = '/__ingest';

function notFound(): Response {
  return new Response('Not Found', { status: 404 });
}

/** Validación barata sin JSON.parse completo. */
export function cheapValidateSnapshotBody(text: string, maxBytes = INGEST_MAX_BYTES): { ok: true; bytes: number } | { ok: false; status: number; message: string } {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes === 0) return { ok: false, status: 400, message: 'empty body' };
  if (bytes > maxBytes) return { ok: false, status: 413, message: 'payload too large' };
  if (!text.startsWith('{')) return { ok: false, status: 400, message: 'invalid json' };
  if (!text.includes(`"version":${SNAPSHOT_VERSION}`) && !text.includes(`"version": ${SNAPSHOT_VERSION}`)) {
    return { ok: false, status: 400, message: 'unsupported version' };
  }
  return { ok: true, bytes };
}

function extractGeneratedAt(text: string): string {
  const m = /"generatedAt"\s*:\s*"([^"]+)"/.exec(text);
  return m?.[1] ?? new Date().toISOString();
}

export async function saveSnapshotRaw(db: D1Database, payloadJson: string, bytes: number): Promise<void> {
  const generatedAt = extractGeneratedAt(payloadJson);
  await db
    .prepare(
      `INSERT INTO app_snapshot (id, payload_json, actualizado_en, bytes)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, actualizado_en = excluded.actualizado_en, bytes = excluded.bytes`,
    )
    .bind(SNAPSHOT_ROW_ID, payloadJson, generatedAt, bytes)
    .run();
}

export async function tryHandleIngest(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (url.pathname !== INGEST_PREFIX) return null;

  if (!env.INGEST_TOKEN || !isBearerAuthorized(request, env.INGEST_TOKEN)) {
    return notFound();
  }

  if (request.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const text = await request.text();
  const v = cheapValidateSnapshotBody(text);
  if (!v.ok) {
    return Response.json({ ok: false, error: v.message }, { status: v.status });
  }

  await saveSnapshotRaw(env.DB, text, v.bytes);

  return Response.json({
    ok: true,
    bytes: v.bytes,
    generatedAt: extractGeneratedAt(text),
  });
}