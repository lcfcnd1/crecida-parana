import { PREFECTURA_ALTURAS } from '../../shared/constants';
import { parsePrefecturaAlturasHtml } from '../../shared/prefectura';
import type { Env } from '../env';
import { setFuenteMeta } from '../db/meta';

export async function cronPrefectura(env: Env) {
  const now = new Date().toISOString();
  try {
    const res = await fetch(PREFECTURA_ALTURAS, {
      headers: { 'User-Agent': env.USER_AGENT },
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) throw new Error(`Prefectura HTTP ${res.status}`);
    const html = await res.text();
    if (html.length < 500) throw new Error('Respuesta HTML demasiado corta');
    const rows = parsePrefecturaAlturasHtml(html);
    if (!rows.length) throw new Error('No se parsearon filas del Paraná');

    const stmts: D1PreparedStatement[] = [];
    for (const r of rows) {
      stmts.push(
        env.DB.prepare(
          `INSERT INTO estaciones_prefectura (id_externo, nombre, rio, lon, lat, actualizado_en)
           VALUES (?, ?, ?, NULL, NULL, ?)
           ON CONFLICT(id_externo) DO UPDATE SET nombre = excluded.nombre, actualizado_en = excluded.actualizado_en`,
        ).bind(r.idExterno, r.nombre, r.rio, now),
      );
      stmts.push(
        env.DB.prepare(
          `INSERT INTO lecturas_prefectura (id_externo, ultimo, variacion, estado, alerta, evacuacion, fecha_lectura, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id_externo) DO UPDATE SET
             ultimo = excluded.ultimo, variacion = excluded.variacion, estado = excluded.estado,
             alerta = excluded.alerta, evacuacion = excluded.evacuacion, actualizado_en = excluded.actualizado_en`,
        ).bind(r.idExterno, r.ultimo, r.variacion, r.estado, r.alerta, r.evacuacion, now, now),
      );
    }
    await env.DB.batch(stmts);
    await setFuenteMeta(env.DB, 'prefectura', 'ok', `${rows.length} estaciones`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setFuenteMeta(env.DB, 'prefectura', 'error', msg);
  }
}