import { describe, expect, it, vi } from 'vitest';
import { cheapValidateSnapshotBody } from '../worker/ingest';
import type { Env } from '../worker/env';
import worker from '../worker/index';

const SECRET = 'ingest-test-secret-value-32chars!';
const SNAPSHOT = '{"version":2,"generatedAt":"2026-12-30T00:00:00.000Z","meta":{"noOficial":true,"aviso":"a","enlacesOficiales":{},"fuentes":[]},"estaciones":[],"pronosticosPorSeriesId":{},"pronosticosPorNombre":{},"clima":[],"represas":[],"noticias":[]}';

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;

function envWithIngest(stored?: string): Env {
  let payload = stored ?? null;
  const db = {
    prepare(sql: string) {
      const norm = sql.replace(/\s+/g, ' ').toLowerCase();
      return {
        bind: (...args: unknown[]) => ({
          run: async () => {
            if (norm.includes('insert into app_snapshot')) payload = args[1] as string;
            return { meta: { changes: 1 } };
          },
          first: async () =>
            payload
              ? { payload_json: payload, bytes: payload.length, actualizado_en: '2026-12-30T00:00:00.000Z' }
              : null,
        }),
        first: async () => null,
      };
    },
    batch: async () => [{ success: true }],
  } as unknown as D1Database;
  return {
    DB: db,
    ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
    SITE_NAME: 'T',
    USER_AGENT: 't',
    INGEST_TOKEN: SECRET,
  };
}

describe('cheapValidateSnapshotBody', () => {
  it('rechaza payload demasiado grande', () => {
    const big = `{${'"x":'.repeat(100_000)}`;
    const r = cheapValidateSnapshotBody(big, 1000);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(413);
  });
});

describe('POST /__ingest', () => {
  it('404 sin secreto configurado', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__ingest', { method: 'POST', body: SNAPSHOT }),
      { ...envWithIngest(), INGEST_TOKEN: undefined },
      ctx,
    );
    expect(res.status).toBe(404);
  });

  it('404 con token inválido', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__ingest', {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong' },
        body: SNAPSHOT,
      }),
      envWithIngest(),
      ctx,
    );
    expect(res.status).toBe(404);
  });

  it('405 GET', async () => {
    const res = await worker.fetch(
      new Request('http://localhost/__ingest', {
        method: 'GET',
        headers: { Authorization: `Bearer ${SECRET}` },
      }),
      envWithIngest(),
      ctx,
    );
    expect(res.status).toBe(405);
  });

  it('413 por tamaño', async () => {
    const huge = `{"version":2,"generatedAt":"x","pad":"${'a'.repeat(250_000)}"}`;
    const res = await worker.fetch(
      new Request('http://localhost/__ingest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}` },
        body: huge,
      }),
      envWithIngest(),
      ctx,
    );
    expect(res.status).toBe(413);
  });

  it('acepta envelope con alturas y guarda solo el snapshot', async () => {
    const env = envWithIngest();
    const body = JSON.stringify({
      snapshot: SNAPSHOT,
      alturas: [{ seriesId: 19, nombre: 'Corrientes', altura: 8.31, fechaMedicion: '2026-12-29T03:00:00.000Z' }],
    });
    const post = await worker.fetch(
      new Request('http://localhost/__ingest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body,
      }),
      env,
      ctx,
    );
    expect(post.status).toBe(200);
    const get = await worker.fetch(new Request('http://localhost/api/snapshot'), env, ctx);
    expect(await get.text()).toBe(SNAPSHOT);
  });

  it('guarda y GET /api/snapshot devuelve el mismo texto', async () => {
    const env = envWithIngest();
    const post = await worker.fetch(
      new Request('http://localhost/__ingest', {
        method: 'POST',
        headers: { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' },
        body: SNAPSHOT,
      }),
      env,
      ctx,
    );
    expect(post.status).toBe(200);
    const get = await worker.fetch(new Request('http://localhost/api/snapshot'), env, ctx);
    expect(get.status).toBe(200);
    expect(await get.text()).toBe(SNAPSHOT);
  });
});

describe('rutas cron legacy', () => {
  it('404 en /__cron y /__scheduled', async () => {
    const env = envWithIngest();
    expect((await worker.fetch(new Request('http://localhost/__cron/ina-alturas', { method: 'POST' }), env, ctx)).status).toBe(404);
    expect((await worker.fetch(new Request('http://localhost/__scheduled'), env, ctx)).status).toBe(404);
  });
});