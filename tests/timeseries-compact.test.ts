import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseInaPronosticos, type InaPronoGeoJson } from '../shared/ina';
import { compactPronoTimeseries, isCompactPronoTimeseries } from '../shared/timeseries-compact';

describe('compactPronoTimeseries', () => {
  it('reduce drásticamente series enormes', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const huge = json.features.find((f) => (f.properties.timeseries?.length ?? 0) > 10_000);
    expect(huge).toBeTruthy();
    const raw = huge!.properties.timeseries!;
    const compact = compactPronoTimeseries(raw);
    expect(compact.length).toBeLessThan(raw.length / 100);
    const bands = JSON.parse(compact) as unknown[];
    expect(bands.length).toBeGreaterThan(0);
    expect(bands.length).toBeLessThanOrEqual(8);
  });

  it('mantiene datos para al menos un puerto del Paraná', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const corrientes = parseInaPronosticos(json).find((p) => p.estacionNombre === 'Corrientes');
    expect(corrientes).toBeTruthy();
    const compact = compactPronoTimeseries(corrientes!.timeseriesJson);
    const bands = JSON.parse(compact) as [string, number, number, number][];
    expect(bands[0][0]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('es idempotente sobre series ya compactadas', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-pronostico.json', 'utf8')) as InaPronoGeoJson;
    const corrientes = parseInaPronosticos(json).find((p) => p.estacionNombre === 'Corrientes');
    expect(corrientes).toBeTruthy();
    const once = compactPronoTimeseries(corrientes!.timeseriesJson);
    expect(isCompactPronoTimeseries(once)).toBe(true);
    const twice = compactPronoTimeseries(once);
    expect(twice).toBe(once);
    expect(JSON.parse(twice).length).toBeGreaterThan(0);
  });
});