import { readFileSync } from 'node:fs';
import { CIUDADES_CLIMA } from './constants';
import { limitItemBlocks, truncateFeedXml } from './feed-xml';
import { dedupeFeedItems, prepareFeedItem } from './feed-filter';
import { parseInaAlturas, parseInaPronosticos, type InaAlturasGeoJson, type InaPronoGeoJson } from './ina';
import { serializeEstacionesFragment, serializePronosticoMaps } from './ina-serialize';
import { buildOpenMeteoMultiUrl, parseOpenMeteoMulti, type OpenMeteoResponse } from './open-meteo';
import { parseRssFeed } from './rss';
import { parseYacyretaResumen } from './yacyreta';

export interface CpuBenchRow {
  task: string;
  ms: number;
  note?: string;
}

function measure(label: string, fn: () => void, repeats = 5): CpuBenchRow {
  const times: number[] = [];
  for (let i = 0; i < repeats; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const ms = times[Math.floor(times.length / 2)]!;
  return { task: label, ms: Math.round(ms * 100) / 100 };
}

function assemblePayloadFromFragments(fragments: Map<string, string>): string {
  const generatedAt = '2026-12-30T00:00:00.000Z';
  return (
    `{"version":1,` +
    `"generatedAt":${JSON.stringify(generatedAt)},` +
    `"meta":{"noOficial":true,"aviso":"x","enlacesOficiales":{},"fuentes":${fragments.get('meta_fuentes') ?? '[]'}},` +
    `"estaciones":${fragments.get('estaciones') ?? '[]'},` +
    `"pronosticosPorSeriesId":${fragments.get('pronosticos_series') ?? '{}'},` +
    `"pronosticosPorNombre":${fragments.get('pronosticos_nombre') ?? '{}'},` +
    `"clima":${fragments.get('clima') ?? '[]'},` +
    `"represas":${fragments.get('represas') ?? '[]'},` +
    `"noticias":${fragments.get('noticias') ?? '[]'}}`
  );
}

/** CPU estimado por corrida (sin I/O fetch ni D1). */
export function benchCronCpuTasks(fixtureRoot = 'tests/fixtures'): CpuBenchRow[] {
  const altJson = JSON.parse(readFileSync(`${fixtureRoot}/ina-alturas.json`, 'utf8')) as InaAlturasGeoJson;
  const pronoJson = JSON.parse(readFileSync(`${fixtureRoot}/ina-pronostico.json`, 'utf8')) as InaPronoGeoJson;
  const omJson = JSON.parse(readFileSync(`${fixtureRoot}/open-meteo-multi.json`, 'utf8')) as OpenMeteoResponse[];
  let rssXml = readFileSync(`${fixtureRoot}/unosantafe.xml`, 'utf8');
  const yacyXml = readFileSync(`${fixtureRoot}/yacyreta.xml`, 'utf8');

  const rows: CpuBenchRow[] = [];

  rows.push(
    measure('cron 0 * * * * — parse INA alturas + fragmento', () => {
      const est = parseInaAlturas(altJson);
      const now = '2026-12-30T00:00:00.000Z';
      const fragRows = est.map((e) => ({
        seriesId: e.seriesId,
        nombre: e.nombre,
        lon: e.lon,
        lat: e.lat,
        valor: e.valor,
        tendencia: e.tendencia,
        aviso: e.aviso,
        alerta: e.alerta,
        evacuacion: e.evacuacion,
        fechaFormat: e.fechaFormat,
        timeseriesJson: e.timeseriesJson,
        seccionesUrl: e.seccionesUrl,
        actualizadoEn: now,
      }));
      serializeEstacionesFragment(fragRows);
    }),
  );

  rows.push(
    measure('cron 0 * * * * — assemble snapshot (solo concat)', () => {
      const est = parseInaAlturas(altJson);
      const frag = serializeEstacionesFragment(
        est.map((e) => ({
          seriesId: e.seriesId,
          nombre: e.nombre,
          lon: e.lon,
          lat: e.lat,
          valor: e.valor,
          tendencia: e.tendencia,
          aviso: e.aviso,
          alerta: e.alerta,
          evacuacion: e.evacuacion,
          fechaFormat: e.fechaFormat,
          timeseriesJson: e.timeseriesJson,
          seccionesUrl: e.seccionesUrl,
          actualizadoEn: '2026-12-30T00:00:00.000Z',
        })),
      );
      const frags = new Map<string, string>([
        ['estaciones', frag],
        ['meta_fuentes', '[]'],
        ['pronosticos_series', '{}'],
        ['pronosticos_nombre', '{}'],
        ['clima', '[]'],
        ['represas', '[]'],
        ['noticias', '[]'],
      ]);
      assemblePayloadFromFragments(frags);
    }),
  );

  rows.push(
    measure('cron 15 * * * * — parse INA pronóstico + fragmentos', () => {
      const pr = parseInaPronosticos(pronoJson);
      const rowsP = pr.map((p) => ({
        seriesId: p.seriesId,
        estacionNombre: p.estacionNombre,
        fechaEmision: p.fechaEmision,
        tendencia: p.tendencia,
        timeseriesJson: p.timeseriesJson,
        ultimoValor: p.ultimoValor,
      }));
      serializePronosticoMaps(rowsP);
    }),
  );

  rows.push(
    measure('cron 30 * * * * — Open-Meteo multi parse + clima fragment', () => {
      const ciudades = parseOpenMeteoMulti(
        omJson,
        CIUDADES_CLIMA.map((c) => ({ id: c.id, nombre: c.nombre })),
      );
      JSON.stringify(ciudades);
    }),
  );

  rows.push(
    measure('cron 30 * * * * — Yacyretá RSS recorte + parse', () => {
      const xml = limitItemBlocks(truncateFeedXml(yacyXml, 48_000), 'item', 8);
      parseYacyretaResumen(xml);
    }),
  );

  rows.push(
    measure('cron 5,25,45 — 2× RSS recorte + parse + dedupe', () => {
      rssXml = truncateFeedXml(rssXml);
      rssXml = limitItemBlocks(rssXml, 'item', 12);
      const raw = parseRssFeed(rssXml, 'Uno Santa Fe');
      const prepared = raw.map((item) => prepareFeedItem(item)).filter(Boolean);
      dedupeFeedItems(prepared as NonNullable<(typeof prepared)[number]>[]);
    }),
  );

  rows.push({
    task: 'open-meteo multi URL (referencia)',
    ms: 0,
    note: buildOpenMeteoMultiUrl(CIUDADES_CLIMA.map((c) => ({ lat: c.lat, lon: c.lon }))).length + ' chars, 1 HTTP/día × 24',
  });

  const altMs = rows.find((r) => r.task.startsWith('cron 0'))!.ms;
  const asmMs = rows.find((r) => r.task.includes('assemble'))!.ms;
  rows.push({
    task: 'Σ estimado cron horario INA alturas (CPU local, sin red/D1)',
    ms: Math.round((altMs + asmMs) * 100) / 100,
    note: 'prod antigua ~74 ms CPU (todo en una corrida)',
  });

  return rows;
}