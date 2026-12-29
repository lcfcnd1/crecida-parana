import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dedupeFeedItems, matchesRiverFloodKeywords, prepareFeedItem } from '../shared/feed-filter';
import { parseRssFeed } from '../shared/rss';

describe('feed filter', () => {
  it('filtra notas del Paraná en RSS', () => {
    const xml = readFileSync('tests/fixtures/unosantafe.xml', 'utf8');
    const raw = parseRssFeed(xml, 'Uno Santa Fe');
    const filtered = raw.map(prepareFeedItem).filter(Boolean);
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.some((f) => f!.titulo.toLowerCase().includes('paraná'))).toBe(true);
  });

  it('rechaza falso positivo paranaenses sin crecida', () => {
    expect(matchesRiverFloodKeywords('Los paranaenses festejan el rowing', '')).toBe(false);
  });

  it('deduplica por URL', () => {
    const a = prepareFeedItem({
      titulo: 'Crecida del Paraná en Santa Fe',
      url: 'https://ejemplo.com/a?utm_source=x',
      bajada: 'Evacuados',
      medio: 'Test',
    })!;
    const b = prepareFeedItem({
      titulo: 'Crecida del Paraná en Santa Fe',
      url: 'https://ejemplo.com/a',
      bajada: 'Evacuados',
      medio: 'Test',
    })!;
    const d = dedupeFeedItems([a, b]);
    expect(d).toHaveLength(1);
  });
});