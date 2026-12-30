import { SNAPSHOT_CACHE } from '../../shared/snapshot';
import { D1QuotaError, d1Call, workerLimitResponse } from '../db/d1-errors';
import type { Env } from '../env';
import { loadSnapshotBody } from './store';

/** Handler directo sin Hono/c.json — devuelve el JSON ya serializado en D1. */
export async function handleSnapshotGet(env: Env): Promise<Response> {
  let row: Awaited<ReturnType<typeof loadSnapshotBody>>;
  try {
    row = await d1Call(() => loadSnapshotBody(env.DB));
  } catch (e) {
    if (e instanceof D1QuotaError) return workerLimitResponse('d1', e.message);
    throw e;
  }
  if (!row) {
    return new Response(
      JSON.stringify({ error: 'empty', message: 'Snapshot aún no generado. Esperá el próximo cron.' }),
      { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
    );
  }
  return new Response(row.payloadJson, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': SNAPSHOT_CACHE,
      'X-Snapshot-Bytes': String(row.bytes),
    },
  });
}