import { describe, expect, it, beforeEach } from 'vitest';
import { createApi } from '../worker/api';
import type { Env } from '../worker/env';

function createMockDb() {
  const stores: Record<string, unknown[]> = {
    estaciones_ina: [
      {
        series_id: 19,
        nombre: 'Corrientes',
        rio: 'Paraná',
        lon: -58.83,
        lat: -27.46,
        alerta: 6.5,
        evacuacion: 7,
        secciones_url: 'https://example.com',
        actualizado_en: '2026-12-29T00:00:00Z',
        valor: 8.31,
        tendencia: 'crece',
        aviso: 'evacuacion',
        status_text: 'aguas altas',
        fecha: '2026-12-29T03:00:00Z',
        fecha_format: '29/12/2026 00:00',
        timeseries_json: '[]',
        lectura_actualizado: '2026-12-29T00:00:00Z',
      },
    ],
  };

  const db = {
    prepare(sql: string) {
      const s = sql.replace(/\s+/g, ' ').toLowerCase();
      const stmt = {
        bind: (..._args: unknown[]) => stmt,
        async all() {
          if (s.includes('from estaciones_ina')) {
            return { results: stores.estaciones_ina };
          }
          if (s.includes('from fuente_meta')) return { results: [] };
          if (s.includes('from noticias')) {
            if (!s.includes('order by orden_en desc')) {
              throw new Error('noticias debe ordenar por orden_en con índice');
            }
            return { results: [] };
          }
          return { results: [] };
        },
        async first() {
          return null;
        },
        async run() {
          return { success: true };
        },
      };
      return stmt;
    },
  };
  return db as unknown as D1Database;
}

describe('API routes', () => {
  let app: ReturnType<typeof createApi>;
  let env: Env;

  beforeEach(() => {
    app = createApi();
    env = {
      DB: createMockDb(),
      ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
      SITE_NAME: 'Test',
      USER_AGENT: 'test',
    };
  });

  it('GET /api/health', async () => {
    const res = await app.request('/api/health', {}, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it('GET /api/noticias usa orden_en indexado', async () => {
    const res = await app.request('/api/noticias?limit=10', {}, env);
    expect(res.status).toBe(200);
  });

  it('GET /api/estaciones devuelve GeoJSON', async () => {
    const res = await app.request('/api/estaciones', {}, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { type: string; features: unknown[] };
    expect(body.type).toBe('FeatureCollection');
    expect(body.features.length).toBeGreaterThan(0);
  });
});