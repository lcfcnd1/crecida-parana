import { isBearerAuthorized } from '../shared/bearer-auth';
import { parseIngestAlturasField, type IngestAlturaHistorial } from '../shared/historial-alturas';
import { SNAPSHOT_ROW_ID, SNAPSHOT_VERSION } from '../shared/snapshot';
import type { Env } from './env';
import { insertHistorialAlturasBatch } from './db/historial-alturas';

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

/** Cuerpo envuelto: `{ snapshot: "<json>", alturas?: [...] }` — parse mínimo, sin leer el snapshot entero. */
export function parseIngestEnvelope(text: string): {
  snapshot: string;
  alturas: IngestAlturaHistorial[];
} | null {
  const trimmed = text.trimStart();
  if (!trimmed.startsWith('{')) return null;
  const probe = trimmed.slice(0, 80);
  if (!probe.includes('"snapshot"')) return null;
  try {
    const outer = JSON.parse(text) as { snapshot?: unknown; alturas?: unknown };
    if (typeof outer.snapshot !== 'string') return null;
    return {
      snapshot: outer.snapshot,
      alturas: parseIngestAlturasField(outer.alturas),
    };
  } catch {
    return null;
  }
}

export function resolveIngestPayload(
  text: string,
): { ok: true; snapshot: string; alturas: IngestAlturaHistorial[]; snapshotBytes: number } | { ok: false; status: number; message: string } {
  const envelope = parseIngestEnvelope(text);
  const snapshot = envelope?.snapshot ?? text;
  const alturas = envelope?.alturas ?? [];
  const bodyBytes = new TextEncoder().encode(text).byteLength;
  if (bodyBytes > INGEST_MAX_BYTES) {
    return { ok: false, status: 413, message: 'payload too large' };
  }
  const v = cheapValidateSnapshotBody(snapshot);
  if (!v.ok) return v;
  return { ok: true, snapshot, alturas, snapshotBytes: v.bytes };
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
  const resolved = resolveIngestPayload(text);
  if (!resolved.ok) {
    return Response.json({ ok: false, error: resolved.message }, { status: resolved.status });
  }
  const { snapshot, alturas, snapshotBytes } = resolved;

  const recibidoEn = new Date().toISOString();
  const historial = await insertHistorialAlturasBatch(env.DB, alturas, recibidoEn);
  await saveSnapshotRaw(env.DB, snapshot, snapshotBytes);

  return Response.json({
    ok: true,
    bytes: snapshotBytes,
    generatedAt: extractGeneratedAt(snapshot),
    historial,
  });
}