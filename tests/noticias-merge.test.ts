import { describe, expect, it } from 'vitest';
import { mergeNoticiasForIngest } from '../scripts/ingest/noticias-merge';

describe('mergeNoticiasForIngest', () => {
  it('fusiona por URL y respeta límite de snapshot', () => {
    const existing = [
      { id: 1, titulo: 'Vieja', medio: 'A', url: 'https://a.com/1', publicado_en: '2026-12-29T10:00:00.000Z' },
    ];
    const fresh = [
      {
        titulo: 'Nueva crecida Paraná evacuados',
        url: 'https://b.com/2',
        bajada: 'foo',
        medio: 'B',
        publicadoEn: '2026-12-30T08:00:00.000Z',
        tituloNorm: 'nueva crecida parana evacuados',
      },
    ];
    const { snapshotList } = mergeNoticiasForIngest(existing, fresh, new Date('2026-12-30T12:00:00.000Z'));
    expect(snapshotList.length).toBe(2);
    expect(snapshotList[0].url).toBe('https://b.com/2');
  });
});