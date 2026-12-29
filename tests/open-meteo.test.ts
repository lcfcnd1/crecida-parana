import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseOpenMeteoForecast, type OpenMeteoResponse } from '../shared/open-meteo';

describe('open-meteo', () => {
  it('parsea pronóstico diario', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/open-meteo.json', 'utf8')) as OpenMeteoResponse;
    const dias = parseOpenMeteoForecast(json);
    expect(dias).toHaveLength(3);
    expect(dias[0].lluviaMm).toBe(12.4);
  });
});