import { FEED_SOURCES } from '../../shared/constants';
import { limitItemBlocks, truncateFeedXml } from '../../shared/feed-xml';
import { dedupeFeedItems, prepareFeedItem } from '../../shared/feed-filter';
import { noticiaOrdenEn } from '../../shared/noticias-db';
import { SNAPSHOT_NOTICIAS_LIMIT } from '../../shared/snapshot';
import { parseRssFeed } from '../../shared/rss';
import { parseNewsSitemap } from '../../shared/sitemap-news';
import type { Env } from '../env';
import { getCronState, setCronState, setFuenteMeta } from '../db/meta';
import { pruneNoticias } from '../db/noticias-cleanup';
import { assembleSnapshot, refreshMetaFuentesFragment, setFragment } from '../snapshot/fragments';

const BATCH_SIZE = 2;
const MAX_ITEMS_PER_FEED = 12;

export async function cronNoticias(env: Env) {
  const ua = env.USER_AGENT;
  const now = new Date().toISOString();
  const batchStr = (await getCronState(env.DB, 'feed_batch')) ?? '0';
  let batch = Number.parseInt(batchStr, 10);
  if (!Number.isFinite(batch)) batch = 0;

  const totalBatches = Math.ceil(FEED_SOURCES.length / BATCH_SIZE);
  const start = (batch % totalBatches) * BATCH_SIZE;
  const slice = FEED_SOURCES.slice(start, start + BATCH_SIZE);

  const prepared: ReturnType<typeof prepareFeedItem>[] = [];
  let okCount = 0;

  for (const src of slice) {
    try {
      const res = await fetch(src.url, { headers: { 'User-Agent': ua } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      let text = await res.text();
      text = truncateFeedXml(text);
      text =
        src.kind === 'rss'
          ? limitItemBlocks(text, 'item', MAX_ITEMS_PER_FEED)
          : limitItemBlocks(text, 'url', MAX_ITEMS_PER_FEED);
      const raw =
        src.kind === 'rss' ? parseRssFeed(text, src.medio) : parseNewsSitemap(text, src.medio);
      for (const item of raw) {
        const p = prepareFeedItem(item);
        if (p) prepared.push(p);
      }
      okCount++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await setFuenteMeta(env.DB, `feed:${src.medio}`, 'error', msg);
    }
  }

  const unique = dedupeFeedItems(prepared.filter((p): p is NonNullable<typeof p> => p !== null));

  const insertStmts = unique.map((item) => {
    const ordenEn = noticiaOrdenEn(item.publicadoEn, now);
    return env.DB.prepare(
      `INSERT INTO noticias (url, titulo, titulo_norm, bajada, medio, publicado_en, orden_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(url) DO UPDATE SET
         titulo = excluded.titulo,
         bajada = excluded.bajada,
         publicado_en = excluded.publicado_en,
         orden_en = excluded.orden_en`,
    ).bind(
      item.url,
      item.titulo,
      item.tituloNorm,
      item.bajada ?? null,
      item.medio,
      item.publicadoEn ?? null,
      ordenEn,
    );
  });
  if (insertStmts.length) await env.DB.batch(insertStmts);

  const pruneCounter = Number.parseInt((await getCronState(env.DB, 'feed_prune')) ?? '0', 10);
  let pruned = { deletedByAge: 0, deletedByCap: 0 };
  if (pruneCounter % 6 === 0) {
    pruned = await pruneNoticias(env.DB, new Date(now));
  }
  await setCronState(env.DB, 'feed_prune', String((pruneCounter + 1) % 6));

  const { results: news } = await env.DB.prepare(
    `SELECT id, titulo, bajada, medio, publicado_en, url FROM noticias
     ORDER BY orden_en DESC LIMIT ?`,
  )
    .bind(SNAPSHOT_NOTICIAS_LIMIT)
    .all();
  await setFragment(env.DB, 'noticias', JSON.stringify(news ?? []));

  await setCronState(env.DB, 'feed_batch', String((batch + 1) % totalBatches));
  await setFuenteMeta(
    env.DB,
    'noticias',
    okCount ? 'ok' : 'error',
    `Lote ${batch + 1}/${totalBatches}: ${unique.length} ítems; poda −${pruned.deletedByAge}/${pruned.deletedByCap}`,
  );
  await refreshMetaFuentesFragment(env.DB);
  await assembleSnapshot(env.DB);
}