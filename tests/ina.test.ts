import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseInaAlturas, parseInaPronosticos, nivelFromAviso } from '../shared/ina';

describe('INA parsers', () => {
  it('parsea estaciones del Paraná desde WFS', () => {
    const json = JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8'));
    const rows = parseInaAlturas(json);
    expect(rows.length).toBeGreaterThan(5);
    const corr = rows.find((r) => r.nombre === 'Corrientes');
    expect(corr?.valor).toBeGreaterThan(7);
    expect(corr?.aviso).toBe('evacuacion');
  });

  it('nivelFromAviso', () => {
    expect(nivelFromAviso('evacuacion')).toBe('evacuacion');
    expect(nivelFromAviso('alerta')).toBe('alerta');
  });

  it('parseInaPronosticos estructura', () => {
    const sample = {
      type: 'FeatureCollection' as const,
      features: [
        {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [-58.83, -27.46] as [number, number] },
          properties: {
            series_id: 1,
            estacion_nombre: 'Corrientes',
            fecha_emision: '2026-12-22T03:00:00Z',
            timeseries: '[]',
            ultimo_valor: '8.4',
            nivel_de_alerta: 6.5,
            nivel_de_evacuacion: 7,
          },
        },
      ],
    };
    const p = parseInaPronosticos(sample);
    expect(p[0].ultimoValor).toBe(8.4);
  });
});