/** Recorta XML/RSS para no parsear feeds enormes en el cron. */
export function truncateFeedXml(xml: string, maxChars = 96_000): string {
  if (xml.length <= maxChars) return xml;
  return xml.slice(0, maxChars);
}

/** Limita items RSS/sitemap antes del parseo profundo. */
export function limitItemBlocks(xml: string, tag: 'item' | 'url', maxItems: number): string {
  const re = tag === 'item' ? /<item[\s>]/gi : /<url>/gi;
  let count = 0;
  let cut = xml.length;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    count++;
    if (count > maxItems) {
      cut = m.index;
      break;
    }
  }
  if (cut < xml.length) {
    return `${xml.slice(0, cut)}</channel></rss>`;
  }
  return xml;
}