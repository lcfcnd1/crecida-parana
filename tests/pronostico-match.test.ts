import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildSnapshotPayload,
  estacionesFromInaAlturas,
  pronosticosFromIna,
} from '../scripts/ingest/snapshot-build';
import type { InaAlturasGeoJson, InaPronoGeoJson } from '../shared/ina';
import { normalizePuertoNombre } from '../shared/puerto-nombre';
import { pronosticoForEstacion } from '../web/src/api';

const PUERTOS_PRONO = [
  'Corrientes',
  'Santa Fe',
  'Paraná',
  'Rosario',
  'Barranqueras',
  'Goya',
  'Reconquista',
  'La Paz',
] as const;

function snapshotFromFixtures() {
  const now = '2026-12-30T12:00:00.000Z';
  const alt = JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8')) as InaAlturasGeoJson;
  const pr = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
  const est = estacionesFromInaAlturas(alt, now);
  const allowed = new Set(est.map((e) => e.nombre));
  return buildSnapshotPayload({
    generatedAt: now,
    estacionesRows: est,
    pronosticos: pronosticosFromIna(pr, allowed),
    clima: [],
    represas: [],
    noticias: [],
    fuentes: [],
  });
}

describe('pronóstico por nombre normalizado', () => {
  it('pronosticosPorNombre apunta a seriesId de pronóstico (≠ alturas)', () => {
    const snap = snapshotFromFixtures();
    expect(Object.keys(snap.pronosticosPorNombre)).toHaveLength(8);
    const corrientesAlt = snap.estaciones.find((e) => e.properties.nombre === 'Corrientes');
    expect(corrientesAlt?.properties.seriesId).toBe(19);
    expect(snap.pronosticosPorNombre[normalizePuertoNombre('Corrientes')]).toBe(1540);
    expect(snap.pronosticosPorSeriesId['1540']).toBeTruthy();
    expect(snap.pronosticosPorSeriesId[String(corrientesAlt!.properties.seriesId)]).toBeUndefined();
  });

  it('los 8 puertos del fixture resuelven pronóstico vía nombre', () => {
    const snap = snapshotFromFixtures();
    for (const nombre of PUERTOS_PRONO) {
      const est = snap.estaciones.find((e) => e.properties.nombre === nombre);
      expect(est, `falta estación ${nombre}`).toBeTruthy();
      const prono = pronosticoForEstacion(
        snap.pronosticosPorSeriesId,
        snap.pronosticosPorNombre,
        est!.properties.seriesId,
        nombre,
      );
      expect(prono, `sin pronóstico para ${nombre}`).toBeTruthy();
      expect(prono!.estacionNombre).toBe(nombre);
      expect(prono!.timeseriesJson).not.toBe('[]');
    }
  });

  it('Santa Fe (altura seriesId 30) obtiene pronóstico seriesId 1542', () => {
    const snap = snapshotFromFixtures();
    const santaFe = snap.estaciones.find((e) => e.properties.nombre === 'Santa Fe');
    expect(santaFe?.properties.seriesId).toBe(30);
    const prono = pronosticoForEstacion(
      snap.pronosticosPorSeriesId,
      snap.pronosticosPorNombre,
      santaFe!.properties.seriesId,
      'Santa Fe',
    );
    expect(prono?.seriesId).toBe(1542);
    expect(prono?.ultimoValor).not.toBeNull();
  });
});