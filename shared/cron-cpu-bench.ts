import { readFileSync } from 'node:fs';
import { CIUDADES_CLIMA } from './constants';
import { limitItemBlocks, truncateFeedXml } from './feed-xml';
import { dedupeFeedItems, prepareFeedItem } from './feed-filter';
import { parseInaAlturas, parseInaPronosticos, type InaAlturasGeoJson, type InaPronoGeoJson } from './ina';
import { serializeEstacionesFragment, serializePronosticoSeriesFragment } from './ina-serialize';
import { buildOpenMeteoMultiUrl, parseOpenMeteoMulti, type OpenMeteoResponse } from './open-meteo';
import { SNAPSHOT_VERSION } from './snapshot';
import { compactPronoTimeseries } from './timeseries-compact';
import { parseRssFeed } from './rss';
import { parseYacyretaResumen } from './yacyreta';

export interface CpuBenchRow {
  task: string;
  ms: number;
  bytes?: number;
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

function assemblePayloadFromFragments(fragments: Map<string, string>, generatedAt: string): string {
  return (
    `{"version":${SNAPSHOT_VERSION},` +
    `"generatedAt":${JSON.stringify(generatedAt)},` +
    `"meta":{"noOficial":true,"aviso":"x","enlacesOficiales":{},"fuentes":${fragments.get('meta_fuentes') ?? '[]'}},` +
    `"estaciones":${fragments.get('estaciones') ?? '[]'},` +
    `"pronosticosPorSeriesId":${fragments.get('pronosticos_series') ?? '{}'},` +
    `"pronosticosPorNombre":{},` +
    `"clima":${fragments.get('clima') ?? '[]'},` +
    `"represas":${fragments.get('represas') ?? '[]'},` +
    `"noticias":${fragments.get('noticias') ?? '[]'}}`
  );
}

export function buildRealisticSnapshotPayload(fixtureRoot = 'tests/fixtures'): string {
  const altText = readFileSync(`${fixtureRoot}/ina-alturas.json`, 'utf8');
  const pronoText = readFileSync(`${fixtureRoot}/ina-pronostico.json`, 'utf8');
  const omText = readFileSync(`${fixtureRoot}/open-meteo-multi.json`, 'utf8');
  const rssXml = readFileSync(`${fixtureRoot}/unosantafe.xml`, 'utf8');

  const altJson = JSON.parse(altText) as InaAlturasGeoJson;
  const est = parseInaAlturas(altJson);
  const allowed = new Set(est.map((e) => e.nombre));
  const pronoJson = JSON.parse(pronoText) as InaPronoGeoJson;
  const pronos = parseInaPronosticos(pronoJson, { allowedNombres: allowed }).map((p) => ({
    seriesId: p.seriesId,
    estacionNombre: p.estacionNombre,
    fechaEmision: p.fechaEmision,
    tendencia: p.tendencia,
    timeseriesJson: compactPronoTimeseries(p.timeseriesJson),
    ultimoValor: p.ultimoValor,
  }));

  const estFrag = serializeEstacionesFragment(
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
      fechaMedicion: e.fecha ?? null,
      timeseriesJson: e.timeseriesJson,
      seccionesUrl: e.seccionesUrl,
      actualizadoEn: '2026-12-30T00:00:00.000Z',
    })),
  );
  const prFrag = serializePronosticoSeriesFragment(pronos);
  const omJson = JSON.parse(omText) as OpenMeteoResponse[];
  const clima = JSON.stringify(
    parseOpenMeteoMulti(omJson, CIUDADES_CLIMA.map((c) => ({ id: c.id, nombre: c.nombre }))),
  );
  let xml = truncateFeedXml(rssXml);
  xml = limitItemBlocks(xml, 'item', 8);
  const raw = parseRssFeed(xml, 'Uno Santa Fe');
  const prepared = raw.map((item) => prepareFeedItem(item)).filter(Boolean);
  const unique = dedupeFeedItems(prepared as NonNullable<(typeof prepared)[number]>[]);
  const noticias = JSON.stringify(
    unique.slice(0, 40).map((n, i) => ({
      id: i + 1,
      titulo: n.titulo,
      bajada: n.bajada,
      medio: n.medio,
      publicado_en: n.publicadoEn,
      url: n.url,
    })),
  );

  const frags = new Map<string, string>([
    ['estaciones', estFrag],
    ['pronosticos_series', prFrag],
    ['clima', clima],
    ['represas', '[]'],
    ['noticias', noticias],
    ['meta_fuentes', '[]'],
  ]);
  return assemblePayloadFromFragments(frags, '2026-12-30T00:00:00.000Z');
}

/**
 * CPU síncrono más cercano a prod: parseo de respuestas completas + serialización a D1/snapshot.
 * La verificación definitiva de cpuTimeMs: GET /api/snapshot y POST /__ingest en Workers; ingesta pesada en GitHub Actions.
 */
export function benchCronCpuTasks(fixtureRoot = 'tests/fixtures'): CpuBenchRow[] {
  const altText = readFileSync(`${fixtureRoot}/ina-alturas.json`, 'utf8');
  const pronoText = readFileSync(`${fixtureRoot}/ina-pronostico.json`, 'utf8');
  const omText = readFileSync(`${fixtureRoot}/open-meteo-multi.json`, 'utf8');
  let rssXml = readFileSync(`${fixtureRoot}/unosantafe.xml`, 'utf8');
  const yacyXml = readFileSync(`${fixtureRoot}/yacyreta.xml`, 'utf8');

  const rows: CpuBenchRow[] = [];

  rows.push(
    measure('ina-alturas: res.json alturas + parse + fragmento D1', () => {
      const altJson = JSON.parse(altText) as InaAlturasGeoJson;
      const est = parseInaAlturas(altJson);
      serializeEstacionesFragment(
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
          fechaMedicion: e.fecha ?? null,
          timeseriesJson: e.timeseriesJson,
          seccionesUrl: e.seccionesUrl,
          actualizadoEn: '2026-12-30T00:00:00.000Z',
        })),
      );
    }),
  );

  rows.push(
    measure('ina-pronostico: res.json WFS + parse filtrado + fragmento', () => {
      const pronoJson = JSON.parse(pronoText) as InaPronoGeoJson;
      const altJson = JSON.parse(altText) as InaAlturasGeoJson;
      const allowed = new Set(parseInaAlturas(altJson).map((e) => e.nombre));
      const pronos = parseInaPronosticos(pronoJson, { allowedNombres: allowed }).map((p) => ({
        seriesId: p.seriesId,
        estacionNombre: p.estacionNombre,
        fechaEmision: p.fechaEmision,
        tendencia: p.tendencia,
        timeseriesJson: compactPronoTimeseries(p.timeseriesJson),
        ultimoValor: p.ultimoValor,
      }));
      serializePronosticoSeriesFragment(pronos);
    }),
  );

  rows.push(
    measure('clima-represas: Open-Meteo parse + fragmento (mitad del cron)', () => {
      const omJson = JSON.parse(omText) as OpenMeteoResponse[];
      const ciudades = parseOpenMeteoMulti(omJson, CIUDADES_CLIMA.map((c) => ({ id: c.id, nombre: c.nombre })));
      JSON.stringify(ciudades);
    }),
  );

  rows.push(
    measure('clima-represas: Yacyretá text + parse (mitad del cron)', () => {
      const xml = limitItemBlocks(truncateFeedXml(yacyXml, 48_000), 'item', 8);
      parseYacyretaResumen(xml);
    }),
  );

  rows.push(
    measure('noticias: 1× RSS + parse + dedupe', () => {
      rssXml = truncateFeedXml(rssXml);
      rssXml = limitItemBlocks(rssXml, 'item', 8);
      const raw = parseRssFeed(rssXml, 'Uno Santa Fe');
      const prepared = raw.map((item) => prepareFeedItem(item)).filter(Boolean);
      dedupeFeedItems(prepared as NonNullable<(typeof prepared)[number]>[]);
    }),
  );

  const payload = buildRealisticSnapshotPayload(fixtureRoot);
  const payloadBytes = new TextEncoder().encode(payload).byteLength;

  rows.push(
    measure('assemble snapshot (pipeline completo fixture → payload)', () => {
      void buildRealisticSnapshotPayload(fixtureRoot);
    }),
  );

  rows.push(
    measure('GET /api/snapshot: entregar body D1 sin parse', () => {
      new Response(payload, {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Snapshot-Bytes': String(payloadBytes) },
      });
    }),
  );

  rows.push({
    task: 'snapshot payload (bytes UTF-8)',
    ms: 0,
    bytes: payloadBytes,
    note: `v${SNAPSHOT_VERSION}; antes ~235 KB solo prono duplicado en fixture sin compactar`,
  });

  rows.push({
    task: 'referencia Open-Meteo URL',
    ms: 0,
    note: buildOpenMeteoMultiUrl(CIUDADES_CLIMA.map((c) => ({ lat: c.lat, lon: c.lon }))),
  });

  rows.push({
    task: 'nota',
    ms: 0,
    note: 'Medir cpuTimeMs real: POST /__ingest + GET /api/snapshot en prod (ingesta en GitHub Actions)',
  });

  return rows;
}