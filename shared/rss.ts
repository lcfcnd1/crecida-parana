import type { RawFeedItem } from './feed-filter';
import { tagContent } from './xml-utils';

/** Parser RSS 2.0 liviano (sin dependencias XML). */
export function parseRssFeed(xml: string, medio: string): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  const itemRe = /<item[\s>]([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRe.exec(xml)) !== null) {
    const block = match[1];
    const titulo = tagContent(block, 'title');
    const link = tagContent(block, 'link') ?? tagContent(block, 'guid');
    const bajada = tagContent(block, 'description');
    const pubDate = tagContent(block, 'pubDate');
    if (!titulo || !link) continue;
    items.push({
      titulo,
      url: link.trim(),
      bajada,
      publicadoEn: pubDate,
      medio,
    });
  }
  return items;
}