import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseInaAlturas, nivelFromAviso, type InaAlturasGeoJson } from '../shared/ina';
import { SNAPSHOT_NOTICIAS_LIMIT, SNAPSHOT_VERSION } from '../shared/snapshot';
import { persistSnapshot, loadSnapshotPayload } from '../worker/snapshot/store';
import type { AppSnapshotPayload } from '../shared/snapshot';

describe('snapshot payload', () => {
  it('tamaño razonable con estaciones INA reales', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8')) as InaAlturasGeoJson;
    const rows = parseInaAlturas(json);
    const snap: AppSnapshotPayload = {
      version: SNAPSHOT_VERSION,
      generatedAt: '2026-12-29T12:00:00.000Z',
      meta: { noOficial: true, aviso: 'x', enlacesOficiales: {}, fuentes: [] },
      estaciones: rows.map((e) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [e.lon, e.lat] },
        properties: {
          seriesId: e.seriesId,
          nombre: e.nombre,
          valor: e.valor,
          tendencia: e.tendencia ?? undefined,
          aviso: e.aviso ?? undefined,
          nivel: nivelFromAviso(e.aviso),
          alerta: e.alerta ?? undefined,
          evacuacion: e.evacuacion ?? undefined,
          timeseriesJson: e.timeseriesJson,
        },
      })),
      pronosticosPorSeriesId: {},
      pronosticosPorNombre: {},
      clima: [],
      represas: [],
      prefectura: [],
      noticias: [],
    };
    const bytes = new TextEncoder().encode(JSON.stringify(snap)).byteLength;
    expect(bytes).toBeLessThan(45_000);
    expect(snap.estaciones.length).toBeGreaterThan(5);
  });

  it('persistSnapshot y loadSnapshotPayload (1 fila)', async () => {
    let stored: string | null = null;
    const db = {
      prepare(sql: string) {
        const norm = sql.replace(/\s+/g, ' ').toLowerCase();
        const stmt = {
          bind: (...args: unknown[]) => ({
            run: async () => {
              if (norm.includes('insert into app_snapshot')) stored = args[1] as string;
              return { meta: { changes: 1 } };
            },
            first: async () => (stored ? { payload_json: stored } : null),
          }),
          first: async () => (stored ? { payload_json: stored } : null),
          run: async () => ({ meta: { changes: 1 } }),
        };
        return stmt;
      },
    } as unknown as D1Database;

    const payload: AppSnapshotPayload = {
      version: SNAPSHOT_VERSION,
      generatedAt: '2026-12-29T12:00:00.000Z',
      meta: { noOficial: true, aviso: 'a', enlacesOficiales: {}, fuentes: [] },
      estaciones: [],
      pronosticosPorSeriesId: {},
      pronosticosPorNombre: {},
      clima: [],
      represas: [],
      prefectura: [],
      noticias: [],
    };
    const bytes = await persistSnapshot(db, payload);
    expect(bytes).toBeGreaterThan(10);
    const loaded = await loadSnapshotPayload(db);
    expect(loaded?.generatedAt).toBe(payload.generatedAt);
  });

  it('noticias limit constant', () => {
    expect(SNAPSHOT_NOTICIAS_LIMIT).toBe(40);
  });
});