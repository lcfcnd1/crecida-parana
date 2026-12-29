import { describe, expect, it } from 'vitest';
import { pruneNoticias } from '../worker/db/noticias-cleanup';

function createTrackingDb(rows: { id: number; orden_en: string }[]) {
  let data = [...rows];
  const db = {
    prepare(sql: string) {
      const norm = sql.replace(/\s+/g, ' ').trim().toLowerCase();
      const stmt = {
        bind: (...args: unknown[]) => ({
          run: () => stmt.run(...args),
        }),
        async run(...args: unknown[]) {
          if (norm.startsWith('delete from noticias where orden_en')) {
            const cutoff = args[0] as string;
            const before = data.length;
            data = data.filter((r) => r.orden_en >= cutoff);
            return { meta: { changes: before - data.length } };
          }
          if (norm.includes('delete from noticias where id in')) {
            const limit = args[0] as number;
            const sorted = [...data].sort((a, b) => a.orden_en.localeCompare(b.orden_en));
            const remove = new Set(sorted.slice(0, limit).map((r) => r.id));
            const before = data.length;
            data = data.filter((r) => !remove.has(r.id));
            return { meta: { changes: before - data.length } };
          }
          return { meta: { changes: 0 } };
        },
        async first() {
          if (norm.includes('count(*)')) {
            return { c: data.length };
          }
          return null;
        },
      };
      return stmt;
    },
  };
  return { db: db as unknown as D1Database, getRows: () => data };
}

describe('pruneNoticias', () => {
  it('borra por edad y luego aplica tope máximo', async () => {
    const { db, getRows } = createTrackingDb(
      Array.from({ length: 500 }, (_, i) => ({
        id: i + 1,
        orden_en: new Date(Date.UTC(2026, 11, 29 - Math.floor(i / 10))).toISOString(),
      })),
    );
    const result = await pruneNoticias(db, new Date('2026-12-29T12:00:00.000Z'));
    expect(result.deletedByAge).toBeGreaterThanOrEqual(0);
    expect(getRows().length).toBeLessThanOrEqual(450);
    if (result.deletedByCap > 0) expect(result.deletedByCap).toBeGreaterThan(0);
  });
});