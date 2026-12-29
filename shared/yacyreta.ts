import { parseRssFeed } from './rss';
import { truncateBajada } from './text';

export interface YacyretaResumen {
  titulo: string;
  url: string;
  resumen: string;
  cotaMsnm?: number;
  publicadoEn?: string;
}

export function parseYacyretaResumen(rssXml: string): YacyretaResumen | null {
  const items = parseRssFeed(rssXml, 'Yacyretá');
  const item = items.find((i) => /resumen ejecutivo|cota/i.test(i.titulo));
  if (!item) return items[0] ? mapItem(items[0]) : null;
  return mapItem(item);
}

function mapItem(item: { titulo: string; url: string; bajada?: string; publicadoEn?: string }): YacyretaResumen {
  const cotaMatch = item.titulo.match(/(\d+[.,]\d+)\s*m/i);
  const cotaMsnm = cotaMatch ? Number(cotaMatch[1].replace(',', '.')) : undefined;
  const bajada = truncateBajada(item.bajada, 400) ?? item.titulo;
  return {
    titulo: item.titulo,
    url: item.url,
    resumen: bajada,
    cotaMsnm,
    publicadoEn: item.publicadoEn,
  };
}