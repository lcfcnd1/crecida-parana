import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  assertSnapshotSize,
  buildSnapshotJson,
  buildSnapshotPayload,
  estacionesFromInaAlturas,
  prefecturaRowsFromParser,
  pronosticosFromIna,
} from '../scripts/ingest/snapshot-build';
import type { InaAlturasGeoJson, InaPronoGeoJson } from '../shared/ina';
import { parsePrefecturaAlturasHtml } from '../shared/prefectura';
import { SNAPSHOT_MAX_BYTES } from '../shared/snapshot';

describe('ingest snapshot build', () => {
  it('arma snapshot v2 compacto bajo 40 KB con fixtures', () => {
    const now = '2026-12-30T12:00:00.000Z';
    const alt = JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8')) as InaAlturasGeoJson;
    const pr = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const est = estacionesFromInaAlturas(alt, now);
    const allowed = new Set(est.map((e) => e.nombre));
    const pronos = pronosticosFromIna(pr, allowed);
    const html = readFileSync('tests/fixtures/prefectura-sample.html', 'utf8');
    const json = buildSnapshotJson({
      generatedAt: now,
      estacionesRows: est,
      pronosticos: pronos,
      clima: [],
      represas: [],
      prefectura: prefecturaRowsFromParser(parsePrefecturaAlturasHtml(html)),
      noticias: [],
      fuentes: [{ fuente: 'test', estado: 'ok', mensaje: null, actualizado_en: now }],
    });
    const { bytes } = assertSnapshotSize(json, SNAPSHOT_MAX_BYTES);
    expect(bytes).toBeLessThan(SNAPSHOT_MAX_BYTES);
    expect(json).toContain('"prefectura":');
    expect(json).toContain('"version":2');
  });

  it('reutilizar snapshot previo no vacía las series de pronóstico (build → reuse → build)', () => {
    const now = '2026-12-30T12:00:00.000Z';
    const alt = JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8')) as InaAlturasGeoJson;
    const pr = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const est = estacionesFromInaAlturas(alt, now);
    const allowed = new Set(est.map((e) => e.nombre));
    const base = {
      generatedAt: now,
      estacionesRows: est,
      pronosticos: pronosticosFromIna(pr, allowed),
      clima: [],
      represas: [],
      prefectura: [],
      noticias: [],
      fuentes: [{ fuente: 'test', estado: 'ok' as const, mensaje: null, actualizado_en: now }],
    };
    const first = buildSnapshotPayload(base);
    const reusedPronos = Object.values(first.pronosticosPorSeriesId).map((p) => ({
      seriesId: p.seriesId,
      estacionNombre: p.estacionNombre,
      lon: null,
      lat: null,
      fechaEmision: p.fechaEmision ?? null,
      tendencia: p.tendencia ?? null,
      timeseriesJson: p.timeseriesJson ?? '[]',
      ultimoValor: p.ultimoValor ?? null,
      alerta: null,
      evacuacion: null,
    }));
    const second = buildSnapshotPayload({ ...base, pronosticos: reusedPronos });
    for (const [id, row] of Object.entries(first.pronosticosPorSeriesId)) {
      expect(second.pronosticosPorSeriesId[id].timeseriesJson).not.toBe('[]');
      expect(second.pronosticosPorSeriesId[id].timeseriesJson).toBe(row.timeseriesJson);
    }
  });
});