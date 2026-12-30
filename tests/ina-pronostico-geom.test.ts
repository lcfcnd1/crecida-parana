import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseInaAlturas, parseInaPronosticos, type InaPronoGeoJson } from '../shared/ina';

describe('INA pronóstico WFS', () => {
  it('parsea fixture real con geometría', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const alt = parseInaAlturas(JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8')));
    const allowed = new Set(alt.map((e) => e.nombre));
    const rows = parseInaPronosticos(json, { allowedNombres: allowed });
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.every((r) => r.lon !== null && r.lat !== null)).toBe(true);
  });

  it('omite features con geometry null sin fallar (propertyName sin geom)', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const noGeom = {
      ...json,
      features: json.features.map((f) => ({ ...f, geometry: null })),
    };
    const rows = parseInaPronosticos(noGeom);
    expect(rows.length).toBe(json.features.length);
    expect(rows.every((r) => r.lon === null && r.lat === null)).toBe(true);
  });
});