import {
  FEED_KEYWORDS_EVENTO,
  FEED_KEYWORDS_RIO,
} from './constants';
import { canonicalUrl, normalizeText, truncateBajada } from './text';

export interface RawFeedItem {
  titulo: string;
  url: string;
  bajada?: string;
  publicadoEn?: string;
  medio: string;
}

export interface FeedItem extends RawFeedItem {
  tituloNorm: string;
  bajada: string | undefined;
  url: string;
}

const FALSE_POSITIVE_TITLE = [
  'paranaenses',
  'paraná rowing',
  'parana rowing',
  'club regatas',
];

export function matchesRiverFloodKeywords(title: string, description?: string): boolean {
  const blob = normalizeText(`${title} ${description ?? ''}`);
  if (FALSE_POSITIVE_TITLE.some((fp) => blob.includes(normalizeText(fp)))) {
    const hasEvento = FEED_KEYWORDS_EVENTO.some((k) => blob.includes(normalizeText(k)));
    const hasRioStrict = blob.includes('rio parana') || blob.includes('río paraná') || blob.includes('crecida');
    if (!hasEvento && !hasRioStrict) return false;
  }
  const hasRio = FEED_KEYWORDS_RIO.some((k) => blob.includes(normalizeText(k)));
  const hasEvento = FEED_KEYWORDS_EVENTO.some((k) => blob.includes(normalizeText(k)));
  return hasRio && hasEvento;
}

export function prepareFeedItem(raw: RawFeedItem): FeedItem | null {
  if (!raw.titulo?.trim() || !raw.url?.trim()) return null;
  if (!matchesRiverFloodKeywords(raw.titulo, raw.bajada)) return null;
  return {
    ...raw,
    url: canonicalUrl(raw.url),
    titulo: raw.titulo.trim(),
    tituloNorm: normalizeText(raw.titulo),
    bajada: truncateBajada(raw.bajada),
  };
}

/** Deduplica por URL y títulos casi iguales. */
export function dedupeFeedItems(items: FeedItem[]): FeedItem[] {
  const seenUrl = new Set<string>();
  const seenTitle: string[] = [];
  const out: FeedItem[] = [];
  for (const item of items) {
    if (seenUrl.has(item.url)) continue;
    const similar = seenTitle.some(
      (t) => t === item.tituloNorm || titleSimilarity(t, item.tituloNorm) > 0.92,
    );
    if (similar) continue;
    seenUrl.add(item.url);
    seenTitle.push(item.tituloNorm);
    out.push(item);
  }
  return out;
}

function titleSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  if (longer.length === 0) return 1;
  let matches = 0;
  const words = shorter.split(' ');
  for (const w of words) {
    if (w.length > 3 && longer.includes(w)) matches++;
  }
  return matches / Math.max(words.length, 1);
}