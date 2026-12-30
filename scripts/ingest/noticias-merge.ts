import {
  NOTICIAS_MAX_ROWS,
  NOTICIAS_RETENTION_DAYS,
  noticiaOrdenEn,
  noticiasCutoffIso,
} from '../../shared/noticias-db';
import type { FeedItem } from '../../shared/feed-filter';
import type { SnapshotNoticia } from '../../shared/snapshot';
import { normalizeText } from '../../shared/text';

export interface NoticiaStoreRow {
  id?: number;
  url: string;
  titulo: string;
  tituloNorm: string;
  bajada?: string | null;
  medio: string;
  publicado_en?: string | null;
  orden_en: string;
}

export function snapshotNoticiasToStore(rows: SnapshotNoticia[]): NoticiaStoreRow[] {
  const now = new Date().toISOString();
  return rows.map((n) => ({
    id: n.id,
    url: n.url,
    titulo: n.titulo,
    tituloNorm: normalizeText(n.titulo),
    bajada: n.bajada ?? null,
    medio: n.medio,
    publicado_en: n.publicado_en ?? null,
    orden_en: noticiaOrdenEn(n.publicado_en ?? null, now),
  }));
}

export function mergeNoticiasForIngest(
  existing: SnapshotNoticia[],
  freshItems: FeedItem[],
  now = new Date(),
): { store: NoticiaStoreRow[]; snapshotList: SnapshotNoticia[] } {
  const byUrl = new Map<string, NoticiaStoreRow>();
  const isoNow = now.toISOString();

  for (const n of snapshotNoticiasToStore(existing)) {
    byUrl.set(n.url, n);
  }

  for (const item of freshItems) {
    const orden_en = noticiaOrdenEn(item.publicadoEn ?? null, isoNow);
    byUrl.set(item.url, {
      url: item.url,
      titulo: item.titulo,
      tituloNorm: item.tituloNorm,
      bajada: item.bajada ?? null,
      medio: item.medio,
      publicado_en: item.publicadoEn ?? null,
      orden_en,
    });
  }

  let rows = [...byUrl.values()];
  const cutoff = noticiasCutoffIso(now, NOTICIAS_RETENTION_DAYS);
  rows = rows.filter((r) => r.orden_en >= cutoff);
  rows.sort((a, b) => (a.orden_en < b.orden_en ? 1 : a.orden_en > b.orden_en ? -1 : 0));

  if (rows.length > NOTICIAS_MAX_ROWS) {
    rows = rows.slice(0, NOTICIAS_MAX_ROWS);
  }

  rows.forEach((r, i) => {
    r.id = i + 1;
  });

  const snapshotList: SnapshotNoticia[] = rows.map((r) => ({
    id: r.id!,
    titulo: r.titulo,
    bajada: r.bajada ?? undefined,
    medio: r.medio,
    publicado_en: r.publicado_en ?? undefined,
    url: r.url,
  }));

  return { store: rows, snapshotList };
}