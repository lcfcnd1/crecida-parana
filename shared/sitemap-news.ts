import type { RawFeedItem } from './feed-filter';
import { decodeEntities, stripCdata, tagContent } from './xml-utils';

function namespacedTag(block: string, tag: string): string | undefined {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const m = block.match(re);
  if (!m) return undefined;
  return decodeEntities(stripCdata(m[1].trim()));
}

export function parseNewsSitemap(xml: string, medio: string): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  const urlRe = /<url>([\s\S]*?)<\/url>/gi;
  let match: RegExpExecArray | null;
  while ((match = urlRe.exec(xml)) !== null) {
    const block = match[1];
    const loc = tagContent(block, 'loc');
    const newsBlock = block.match(/<news:news>([\s\S]*?)<\/news:news>/i)?.[1];
    if (!loc || !newsBlock) continue;
    const titulo = namespacedTag(newsBlock, 'news:title');
    const pubDate = namespacedTag(newsBlock, 'news:publication_date');
    if (!titulo) continue;
    items.push({
      titulo,
      url: loc.trim(),
      publicadoEn: pubDate,
      medio,
    });
  }
  return items;
}