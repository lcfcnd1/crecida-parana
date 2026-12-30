import type { Env } from '../env';

export async function setFuenteMeta(
  db: D1Database,
  fuente: string,
  estado: 'ok' | 'error' | 'parcial',
  mensaje: string | null,
) {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO fuente_meta (fuente, estado, mensaje, actualizado_en)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(fuente) DO UPDATE SET estado = excluded.estado, mensaje = excluded.mensaje, actualizado_en = excluded.actualizado_en`,
    )
    .bind(fuente, estado, mensaje, now)
    .run();
}

export async function getAllFuenteMeta(db: D1Database) {
  const { results } = await db.prepare('SELECT * FROM fuente_meta ORDER BY fuente').all();
  return results ?? [];
}

export interface FuenteMetaRow {
  fuente: string;
  estado: string;
  mensaje: string | null;
  actualizado_en: string;
}

export async function getFuenteMetaRows(db: D1Database, fuentes: string[]): Promise<FuenteMetaRow[]> {
  if (!fuentes.length) return [];
  const placeholders = fuentes.map(() => '?').join(', ');
  const { results } = await db
    .prepare(
      `SELECT fuente, estado, mensaje, actualizado_en FROM fuente_meta WHERE fuente IN (${placeholders}) ORDER BY fuente`,
    )
    .bind(...fuentes)
    .all();
  return (results ?? []) as unknown as FuenteMetaRow[];
}

export async function getCronState(db: D1Database, clave: string): Promise<string | null> {
  const row = await db.prepare('SELECT valor FROM cron_state WHERE clave = ?').bind(clave).first<{ valor: string }>();
  return row?.valor ?? null;
}

export async function setCronState(db: D1Database, clave: string, valor: string) {
  await db
    .prepare(
      `INSERT INTO cron_state (clave, valor) VALUES (?, ?)
       ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
    )
    .bind(clave, valor)
    .run();
}