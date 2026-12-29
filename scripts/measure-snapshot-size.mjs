import { readFileSync } from 'node:fs';

const ina = JSON.parse(readFileSync('tests/fixtures/ina-alturas.json', 'utf8'));
const features = ina.features.filter((f) => f.properties.rio === 'Paraná');
const snap = {
  version: 1,
  generatedAt: new Date().toISOString(),
  meta: { fuentes: [] },
  estaciones: features.map((f) => ({
    type: 'Feature',
    geometry: f.geometry,
    properties: {
      seriesId: f.properties.series_id,
      nombre: f.properties.nombre,
      valor: f.properties.valor,
      timeseriesJson: f.properties.timeseries,
    },
  })),
  pronosticosPorSeriesId: {},
  pronosticosPorNombre: {},
  prefectura: Array.from({ length: 40 }, (_, i) => ({ idExterno: String(i), nombre: `P${i}`, ultimo: 5 })),
  clima: Array.from({ length: 6 }, (_, i) => ({
    ciudadId: `c${i}`,
    nombre: `C${i}`,
    dias: [{ fecha: '2026-12-29', lluviaMm: 1, probMax: 10 }],
  })),
  represas: [{ id: 'y', nombre: 'Yacyretá', fuente: 'RSS', resumen: 'x'.repeat(400) }],
  noticias: Array.from({ length: 40 }, (_, i) => ({
    id: i,
    titulo: `Nota ${i} crecida del Paraná`,
    bajada: 'Bajada '.repeat(12),
    medio: 'Test',
    url: `https://example.com/${i}`,
  })),
};
const text = JSON.stringify(snap);
const bytes = new TextEncoder().encode(text).byteLength;
const t0 = performance.now();
for (let i = 0; i < 300; i++) JSON.stringify(snap);
const cpuMs = (performance.now() - t0) / 300;
console.log(JSON.stringify({ bytes, kb: (bytes / 1024).toFixed(1), cpuStringifyMsEst: Number(cpuMs.toFixed(3)) }));