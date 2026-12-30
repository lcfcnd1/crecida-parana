import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../worker/env';
import worker from '../worker/index';

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;

const SNAPSHOT_JSON = '{"version":2,"generatedAt":"2026-12-29T12:00:00.000Z","meta":{"noOficial":true,"aviso":"a","enlacesOficiales":{},"fuentes":[]},"estaciones":[],"pronosticosPorSeriesId":{},"pronosticosPorNombre":{},"clima":[],"represas":[],"prefectura":[],"noticias":[]}';

function envWithSnapshot(): Env {
  let payload = SNAPSHOT_JSON;
  const db = {
    prepare(sql: string) {
      const norm = sql.replace(/\s+/g, ' ').toLowerCase();
      return {
        bind: (...args: unknown[]) => ({
          first: async () => {
            if (norm.includes('from app_snapshot') && norm.includes('payload_json')) {
              return { payload_json: payload, bytes: payload.length, actualizado_en: '2026-12-29T12:00:00.000Z' };
            }
            return null;
          },
        }),
        first: async () => null,
      };
    },
  } as unknown as D1Database;
  return {
    DB: db,
    ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
    SITE_NAME: 'T',
    USER_AGENT: 't',
  };
}

describe('GET /api/snapshot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('devuelve el JSON de D1 sin re-serializar', async () => {
    const res = await worker.fetch(new Request('http://localhost/api/snapshot'), envWithSnapshot(), ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('max-age=600');
    const text = await res.text();
    expect(text).toBe(SNAPSHOT_JSON);
    expect(res.headers.get('X-Snapshot-Bytes')).toBe(String(SNAPSHOT_JSON.length));
  });
});