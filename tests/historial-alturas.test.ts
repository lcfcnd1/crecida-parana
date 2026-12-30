import { describe, expect, it, vi } from 'vitest';
import {
  alturasHistorialFromEstaciones,
  parseIngestAlturasField,
} from '../shared/historial-alturas';
import { insertHistorialAlturasBatch, queryHistorialAlturas } from '../worker/db/historial-alturas';
import { parseIngestEnvelope, resolveIngestPayload } from '../worker/ingest';
import type { Env } from '../worker/env';
import worker from '../worker/index';

const SNAPSHOT =
  '{"version":2,"generatedAt":"2026-12-30T00:00:00.000Z","meta":{"noOficial":true,"aviso":"a","enlacesOficiales":{},"fuentes":[]},"estaciones":[],"pronosticosPorSeriesId":{},"pronosticosPorNombre":{},"clima":[],"represas":[],"noticias":[]}';

describe('ingest envelope + alturas', () => {
  it('parsea snapshot envuelto y alturas sin validar el snapshot entero en el Action', () => {
    const alturas = [{ seriesId: 19, nombre: 'Corrientes', altura: 8.31, fechaMedicion: '2026-12-29T03:00:00.000Z' }];
    const body = JSON.stringify({ snapshot: SNAPSHOT, alturas });
    const env = parseIngestEnvelope(body);
    expect(env?.snapshot).toBe(SNAPSHOT);
    expect(env?.alturas).toEqual(alturas);
    const resolved = resolveIngestPayload(body);
    expect(resolved.ok).toBe(true);
    if (resolved.ok) expect(resolved.alturas).toHaveLength(1);
  });

  it('filtra alturas mal formadas', () => {
    const rows = parseIngestAlturasField([
      { seriesId: 1, nombre: 'X', altura: 1, fechaMedicion: '2026-01-01T00:00:00.000Z' },
      { seriesId: 'nope', nombre: 'Y', altura: 2, fechaMedicion: 'x' },
    ]);
    expect(rows).toHaveLength(1);
  });

  it('arma alturas solo con fecha de medición INA', () => {
    const rows = alturasHistorialFromEstaciones([
      { seriesId: 19, nombre: 'Corrientes', valor: 8.3, fechaMedicion: '2026-12-29T03:00:00Z' },
      { seriesId: 20, nombre: 'Barranqueras', valor: 8.0, fechaMedicion: null },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0].seriesId).toBe(19);
  });
});

describe('insertHistorialAlturasBatch dedupe', () => {
  it('usa INSERT OR IGNORE en batch', async () => {
    const batch = vi.fn(async () => [{ success: true }]);
    const binds: unknown[][] = [];
    const db = {
      prepare: () => ({
        bind: (...args: unknown[]) => {
          binds.push(args);
          return {};
        },
      }),
      batch,
    } as unknown as D1Database;

    await insertHistorialAlturasBatch(
      db,
      [{ seriesId: 19, nombre: 'Corrientes', altura: 8.31, fechaMedicion: '2026-12-29T03:00:00.000Z' }],
      '2026-12-30T12:00:00.000Z',
    );
    expect(batch).toHaveBeenCalledTimes(1);
    expect(binds[0]).toEqual([19, 'Corrientes', 8.31, '2026-12-29T03:00:00.000Z', '2026-12-30T12:00:00.000Z']);
  });
});

describe('GET /api/historial', () => {
  const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;

  it('devuelve lecturas con cache', async () => {
    const db = {
      prepare: () => ({
        bind: () => ({
          all: async () => ({
            results: [
              {
                series_id: 19,
                nombre: 'Corrientes',
                altura: 8.31,
                fecha_medicion: '2026-12-29T03:00:00.000Z',
                recibido_en: '2026-12-30T00:00:00.000Z',
              },
            ],
          }),
        }),
      }),
    } as unknown as D1Database;
    const env = {
      DB: db,
      ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
      SITE_NAME: 'T',
      USER_AGENT: 't',
    } satisfies Env;

    const res = await worker.fetch(new Request('http://localhost/api/historial?estacion=19&dias=7'), env, ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('max-age=600');
    const body = (await res.json()) as { seriesId: number; lecturas: unknown[] };
    expect(body.seriesId).toBe(19);
    expect(body.lecturas).toHaveLength(1);
  });

  it('limita dias a 30', async () => {
    let boundDias = '';
    const db = {
      prepare: () => ({
        bind: (_id: number, cutoff: string) => {
          boundDias = cutoff;
          return { all: async () => ({ results: [] }) };
        },
      }),
    } as unknown as D1Database;
    const env = {
      DB: db,
      ASSETS: { fetch: async () => new Response('') } as unknown as Fetcher,
      SITE_NAME: 'T',
      USER_AGENT: 't',
    } satisfies Env;
    await worker.fetch(new Request('http://localhost/api/historial?estacion=19&dias=90'), env, ctx);
    const cutoffMs = Date.parse(boundDias);
    const thirtyAgo = Date.now() - 30 * 86_400_000;
    expect(cutoffMs).toBeGreaterThan(thirtyAgo - 86_400_000);
    expect(cutoffMs).toBeLessThan(Date.now());
  });
});

describe('queryHistorialAlturas', () => {
  it('ordena por fecha_medicion asc', async () => {
    const sqls: string[] = [];
    const db = {
      prepare: (sql: string) => {
        sqls.push(sql);
        return {
          bind: () => ({
            all: async () => ({ results: [] }),
          }),
        };
      },
    } as unknown as D1Database;
    await queryHistorialAlturas(db, 19, 14);
    expect(sqls[0]).toContain('ORDER BY fecha_medicion ASC');
  });
});