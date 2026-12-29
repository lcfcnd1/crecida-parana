import {
  NOTICIAS_MAX_ROWS,
  NOTICIAS_RETENTION_DAYS,
  noticiasCutoffIso,
} from '../../shared/noticias-db';

export async function pruneNoticias(db: D1Database, now = new Date()): Promise<{ deletedByAge: number; deletedByCap: number }> {
  const cutoff = noticiasCutoffIso(now, NOTICIAS_RETENTION_DAYS);
  const ageResult = await db.prepare('DELETE FROM noticias WHERE orden_en < ?').bind(cutoff).run();
  const deletedByAge = ageResult.meta.changes ?? 0;

  const countRow = await db.prepare('SELECT COUNT(*) AS c FROM noticias').first<{ c: number }>();
  const total = countRow?.c ?? 0;
  const excess = total - NOTICIAS_MAX_ROWS;
  let deletedByCap = 0;
  if (excess > 0) {
    const capResult = await db
      .prepare(
        `DELETE FROM noticias WHERE id IN (
          SELECT id FROM noticias ORDER BY orden_en ASC LIMIT ?
        )`,
      )
      .bind(excess)
      .run();
    deletedByCap = capResult.meta.changes ?? 0;
  }
  return { deletedByAge, deletedByCap };
}