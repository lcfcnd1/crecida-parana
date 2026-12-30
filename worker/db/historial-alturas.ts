import type { IngestAlturaHistorial } from '../../shared/historial-alturas';

const INSERT_SQL = `INSERT OR IGNORE INTO historial_alturas (series_id, nombre, altura, fecha_medicion, recibido_en)
  VALUES (?, ?, ?, ?, ?)`;

export async function insertHistorialAlturasBatch(
  db: D1Database,
  alturas: IngestAlturaHistorial[],
  recibidoEn: string,
): Promise<{ attempted: number }> {
  if (!alturas.length) return { attempted: 0 };
  const stmts = alturas.map((a) =>
    db.prepare(INSERT_SQL).bind(a.seriesId, a.nombre, a.altura, a.fechaMedicion, recibidoEn),
  );
  await db.batch(stmts);
  return { attempted: alturas.length };
}

export async function queryHistorialAlturas(
  db: D1Database,
  seriesId: number,
  dias: number,
): Promise<
  {
    series_id: number;
    nombre: string;
    altura: number;
    fecha_medicion: string;
    recibido_en: string;
  }[]
> {
  const cutoff = new Date(Date.now() - dias * 86_400_000).toISOString();
  const { results } = await db
    .prepare(
      `SELECT series_id, nombre, altura, fecha_medicion, recibido_en
       FROM historial_alturas
       WHERE series_id = ? AND fecha_medicion >= ?
       ORDER BY fecha_medicion ASC`,
    )
    .bind(seriesId, cutoff)
    .all();
  return (results ?? []) as {
    series_id: number;
    nombre: string;
    altura: number;
    fecha_medicion: string;
    recibido_en: string;
  }[];
}