#!/usr/bin/env npx tsx
/**
 * Ingesta completa desde GitHub Actions (o local): fuentes → snapshot v2 → POST /__ingest
 *
 * Env: WORKER_URL, INGEST_TOKEN, USER_AGENT (opcional)
 */
import {
  CIUDADES_CLIMA,
  FEED_SOURCES,
  INA_ALTURAS_WFS,
  INA_PRONO_WFS,
  USER_AGENT_FALLBACK,
  YACYRETA_RSS,
} from '../../shared/constants';
import { limitItemBlocks, truncateFeedXml } from '../../shared/feed-xml';
import { dedupeFeedItems, prepareFeedItem } from '../../shared/feed-filter';
import { inaReporteDiarioPdfUrl } from '../../shared/argentina-date';
import type { FuenteMetaEntry } from '../../shared/ingest-meta';
import type { InaAlturasGeoJson, InaPronoGeoJson } from '../../shared/ina';
import { parsePrefecturaAlturasHtml } from '../../shared/prefectura';
import type { AppSnapshotPayload } from '../../shared/snapshot';
import { SNAPSHOT_MAX_BYTES } from '../../shared/snapshot';
import { buildOpenMeteoMultiUrl, parseOpenMeteoMulti, type OpenMeteoResponse } from '../../shared/open-meteo';
import { parseRssFeed } from '../../shared/rss';
import { parseNewsSitemap } from '../../shared/sitemap-news';
import { parseYacyretaResumen } from '../../shared/yacyreta';
import { mergeNoticiasForIngest } from './noticias-merge';
import { fetchPrefecturaHtml } from './prefectura-fetch';
import {
  emitGithubWarnings,
  formatSummaryTable,
  writeGithubStepSummary,
  type SourceRunResult,
} from './report';
import {
  assertSnapshotSize,
  buildSnapshotJson,
  estacionesFromInaAlturas,
  prefecturaRowsFromParser,
  pronosticosFromIna,
  type IngestSourceData,
} from './snapshot-build';
import type { FeedItem } from '../../shared/feed-filter';

const SOURCE_KEYS = ['ina-alturas', 'ina-pronostico', 'clima', 'yacyreta', 'represas-pdf', 'noticias', 'prefectura'] as const;
type SourceKey = (typeof SOURCE_KEYS)[number];

function parseSourcesArg(raw: string | undefined): Set<SourceKey> | 'all' {
  if (!raw || raw === 'all') return 'all';
  const keys = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const set = new Set<SourceKey>();
  for (const k of keys) {
    if ((SOURCE_KEYS as readonly string[]).includes(k)) set.add(k as SourceKey);
  }
  return set.size ? set : 'all';
}

function enabledSources(sel: Set<SourceKey> | 'all', key: SourceKey): boolean {
  return sel === 'all' || sel.has(key);
}

async function fetchExistingSnapshot(workerUrl: string, ua: string): Promise<AppSnapshotPayload | null> {
  const res = await fetch(`${workerUrl.replace(/\/$/, '')}/api/snapshot`, {
    headers: { 'User-Agent': ua, Accept: 'application/json' },
  });
  if (res.status === 503) return null;
  if (!res.ok) throw new Error(`GET /api/snapshot HTTP ${res.status}`);
  return (await res.json()) as AppSnapshotPayload;
}

function metaEntry(
  fuente: string,
  estado: FuenteMetaEntry['estado'],
  mensaje: string | null,
  when: string,
): FuenteMetaEntry {
  return { fuente, estado, mensaje, actualizado_en: when };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const sourcesArg = process.argv.find((a) => a.startsWith('--sources='))?.slice('--sources='.length);
  const sources = parseSourcesArg(process.env.INGEST_SOURCES ?? sourcesArg);

  const workerUrl = process.env.WORKER_URL;
  const token = process.env.INGEST_TOKEN;
  if (!dryRun) {
    if (!workerUrl) throw new Error('Falta WORKER_URL');
    if (!token) throw new Error('Falta INGEST_TOKEN');
  }

  const ua = process.env.USER_AGENT ?? USER_AGENT_FALLBACK;
  const now = new Date().toISOString();

  const prior = workerUrl && !dryRun ? await fetchExistingSnapshot(workerUrl, ua) : null;

  const fuentes: FuenteMetaEntry[] = [];
  const sourceResults: SourceRunResult[] = [];
  const data: IngestSourceData = {
    generatedAt: now,
    estacionesRows: prior
      ? prior.estaciones.map((f) => ({
          seriesId: f.properties.seriesId,
          nombre: f.properties.nombre,
          lon: f.geometry.coordinates[0],
          lat: f.geometry.coordinates[1],
          valor: f.properties.valor,
          tendencia: f.properties.tendencia ?? null,
          aviso: f.properties.aviso ?? null,
          alerta: f.properties.alerta ?? null,
          evacuacion: f.properties.evacuacion ?? null,
          fechaFormat: f.properties.fechaFormat ?? null,
          timeseriesJson: '[]',
          seccionesUrl: f.properties.seccionesUrl ?? null,
          actualizadoEn: f.properties.actualizadoEn ?? now,
        }))
      : [],
    pronosticos: prior
      ? Object.values(prior.pronosticosPorSeriesId).map((p) => ({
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
        }))
      : [],
    clima: prior?.clima ?? [],
    represas: prior?.represas ?? [],
    prefectura: prior?.prefectura ?? [],
    noticias: prior?.noticias ?? [],
    fuentes: [],
  };

  if (enabledSources(sources, 'ina-alturas')) {
    try {
      const res = await fetch(INA_ALTURAS_WFS, { headers: { 'User-Agent': ua } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as InaAlturasGeoJson;
      data.estacionesRows = estacionesFromInaAlturas(json, now);
      const okMsg = `${data.estacionesRows.length} estaciones Paraná`;
      fuentes.push(metaEntry('ina', 'ok', okMsg, now));
      sourceResults.push({ fuente: 'ina', ok: true, mensaje: okMsg });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      fuentes.push(metaEntry('ina', 'error', msg, now));
      sourceResults.push({ fuente: 'ina', ok: false, mensaje: msg });
    }
  }

  const allowedNombres = new Set(data.estacionesRows.map((e) => e.nombre));

  if (enabledSources(sources, 'ina-pronostico')) {
    try {
      const res = await fetch(INA_PRONO_WFS, { headers: { 'User-Agent': ua } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as InaPronoGeoJson;
      data.pronosticos = pronosticosFromIna(
        json,
        allowedNombres.size > 0 ? allowedNombres : undefined,
      );
      const okMsg = `${data.pronosticos.length} puertos`;
      fuentes.push(metaEntry('ina-pronostico', 'ok', okMsg, now));
      sourceResults.push({ fuente: 'ina-pronostico', ok: true, mensaje: okMsg });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      fuentes.push(metaEntry('ina-pronostico', 'error', msg, now));
      sourceResults.push({ fuente: 'ina-pronostico', ok: false, mensaje: msg });
    }
  }

  if (enabledSources(sources, 'clima')) {
    try {
      const url = buildOpenMeteoMultiUrl(CIUDADES_CLIMA.map((c) => ({ lat: c.lat, lon: c.lon })));
      const res = await fetch(url, { headers: { 'User-Agent': ua } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as OpenMeteoResponse[];
      data.clima = parseOpenMeteoMulti(json, CIUDADES_CLIMA.map((c) => ({ id: c.id, nombre: c.nombre })));
      const okMsg = '1 request multi 6 ciudades';
      fuentes.push(metaEntry('open-meteo', 'ok', okMsg, now));
      sourceResults.push({ fuente: 'open-meteo', ok: true, mensaje: okMsg });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      fuentes.push(metaEntry('open-meteo', 'error', msg, now));
      sourceResults.push({ fuente: 'open-meteo', ok: false, mensaje: msg });
    }
  }

  if (enabledSources(sources, 'yacyreta')) {
    try {
      const res = await fetch(YACYRETA_RSS, { headers: { 'User-Agent': ua } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let xml = await res.text();
      xml = limitItemBlocks(truncateFeedXml(xml, 48_000), 'item', 8);
      const resumen = parseYacyretaResumen(xml);
      if (!resumen) throw new Error('RSS sin ítem usable');
      const others = data.represas.filter((r) => r.id !== 'yacyreta' && r.id !== 'ina-reporte');
      data.represas = [
        ...others,
        {
          id: 'yacyreta',
          nombre: 'Yacyretá',
          fuente: 'EBY RSS',
          titulo: resumen.titulo,
          resumen: resumen.resumen,
          url: resumen.url,
          actualizadoEn: now,
        },
      ];
      fuentes.push(metaEntry('yacyreta', 'ok', resumen.titulo, now));
      sourceResults.push({ fuente: 'yacyreta', ok: true, mensaje: resumen.titulo });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      fuentes.push(metaEntry('yacyreta', 'error', msg, now));
      sourceResults.push({ fuente: 'yacyreta', ok: false, mensaje: msg });
    }
  }

  if (enabledSources(sources, 'represas-pdf')) {
    const pdfUrl = inaReporteDiarioPdfUrl(new Date());
    const others = data.represas.filter((r) => r.id !== 'ina-reporte');
    data.represas = [
      ...others,
      {
        id: 'ina-reporte',
        nombre: 'Cuenca del Plata (INA)',
        fuente: 'INA',
        titulo: 'Reporte diario',
        resumen: 'Enlace al PDF oficial del INA con situación de represas y tramos.',
        url: pdfUrl,
        actualizadoEn: now,
      },
    ];
    fuentes.push(metaEntry('ina-pdf', 'ok', pdfUrl, now));
    sourceResults.push({ fuente: 'ina-pdf', ok: true, mensaje: pdfUrl });
  }

  if (enabledSources(sources, 'prefectura')) {
    try {
      const html = await fetchPrefecturaHtml(ua);
      const rows = parsePrefecturaAlturasHtml(html);
      data.prefectura = prefecturaRowsFromParser(rows);
      const okMsg = `${data.prefectura.length} estaciones Paraná`;
      fuentes.push(metaEntry('prefectura', 'ok', okMsg, now));
      sourceResults.push({ fuente: 'prefectura', ok: true, mensaje: okMsg });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      fuentes.push(metaEntry('prefectura', 'error', msg, now));
      sourceResults.push({ fuente: 'prefectura', ok: false, mensaje: msg });
    }
  }

  if (enabledSources(sources, 'noticias')) {
    const prepared: FeedItem[] = [];
    let okFeeds = 0;
    for (const src of FEED_SOURCES) {
      try {
        const res = await fetch(src.url, { headers: { 'User-Agent': ua } });
        if (!res.ok) throw new Error(`${src.medio}: HTTP ${res.status}`);
        let text = await res.text();
        text = truncateFeedXml(text);
        text =
          src.kind === 'rss'
            ? limitItemBlocks(text, 'item', 12)
            : limitItemBlocks(text, 'url', 12);
        const raw =
          src.kind === 'rss' ? parseRssFeed(text, src.medio) : parseNewsSitemap(text, src.medio);
        for (const item of raw) {
          const p = prepareFeedItem(item);
          if (p) prepared.push(p);
        }
        okFeeds++;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        fuentes.push(metaEntry(`feed:${src.medio}`, 'error', msg, now));
      }
    }
    const unique = dedupeFeedItems(prepared);
    const { snapshotList } = mergeNoticiasForIngest(prior?.noticias ?? data.noticias, unique, new Date(now));
    data.noticias = snapshotList;
    const noticiasMsg = `${unique.length} ítems nuevos (${okFeeds}/${FEED_SOURCES.length} feeds OK)`;
    fuentes.push(metaEntry('noticias', okFeeds ? 'ok' : 'error', noticiasMsg, now));
    sourceResults.push({ fuente: 'noticias', ok: okFeeds > 0, mensaje: noticiasMsg });
  }

  const priorMeta = prior?.meta.fuentes ?? [];
  const metaByName = new Map(priorMeta.map((f) => [f.fuente, f]));
  for (const f of fuentes) metaByName.set(f.fuente, f);
  data.fuentes = [...metaByName.values()].sort((a, b) => a.fuente.localeCompare(b.fuente));

  const json = buildSnapshotJson(data);
  const { bytes } = assertSnapshotSize(json, SNAPSHOT_MAX_BYTES);

  console.log(`Snapshot ${bytes} B (máx ${SNAPSHOT_MAX_BYTES}), fuentes actualizadas: ${fuentes.length}`);

  const okCount = sourceResults.filter((r) => r.ok).length;
  const summaryMd = `### Ingesta snapshot (${now})\n\n${formatSummaryTable(sourceResults)}\n`;
  console.log(`\n${formatSummaryTable(sourceResults)}\n`);
  await writeGithubStepSummary(summaryMd);
  emitGithubWarnings(sourceResults.filter((r) => !r.ok));

  if (dryRun) {
    console.log('dry-run: no se envió al Worker');
    if (okCount === 0) process.exit(1);
    return;
  }

  const ingestRes = await fetch(`${workerUrl!.replace(/\/$/, '')}/__ingest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=utf-8',
      'User-Agent': ua,
    },
    body: json,
  });
  const bodyText = await ingestRes.text();
  if (!ingestRes.ok) {
    throw new Error(`POST /__ingest HTTP ${ingestRes.status}: ${bodyText.slice(0, 500)}`);
  }
  console.log(bodyText);

  if (okCount === 0) {
    console.error('Ninguna fuente respondió OK en esta corrida.');
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});