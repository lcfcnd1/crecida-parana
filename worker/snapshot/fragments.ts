import { OFFICIAL_LINKS } from '../../shared/constants';
import { SNAPSHOT_ROW_ID, SNAPSHOT_VERSION } from '../../shared/snapshot';

const META_AVISO =
  'Este sitio no es una fuente oficial. Los datos provienen del INA y otros proveedores públicos. ' +
  'Alturas complementarias en la página de Prefectura Naval (link oficial abajo). ' +
  'Ante emergencias, seguí Defensa Civil y los organismos oficiales.';

export async function setFragment(db: D1Database, key: string, payload: string) {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO snapshot_fragments (fragment_key, payload, actualizado_en)
       VALUES (?, ?, ?)
       ON CONFLICT(fragment_key) DO UPDATE SET payload = excluded.payload, actualizado_en = excluded.actualizado_en`,
    )
    .bind(key, payload, now)
    .run();
}

export async function refreshMetaFuentesFragment(db: D1Database) {
  const { results } = await db
    .prepare('SELECT fuente, estado, mensaje, actualizado_en FROM fuente_meta ORDER BY fuente')
    .all();
  await setFragment(db, 'meta_fuentes', JSON.stringify(results ?? []));
}

/** Ensambla app_snapshot solo concatenando fragmentos (sin re-leer tablas de datos). */
export async function assembleSnapshot(db: D1Database): Promise<{ bytes: number }> {
  const { results } = await db.prepare('SELECT fragment_key, payload FROM snapshot_fragments').all();
  const map = new Map<string, string>();
  for (const row of results ?? []) {
    const r = row as { fragment_key: string; payload: string };
    map.set(r.fragment_key, r.payload);
  }

  const generatedAt = new Date().toISOString();
  const payload =
    `{"version":${SNAPSHOT_VERSION},` +
    `"generatedAt":${JSON.stringify(generatedAt)},` +
    `"meta":{"noOficial":true,` +
    `"aviso":${JSON.stringify(META_AVISO)},` +
    `"enlacesOficiales":${JSON.stringify(OFFICIAL_LINKS)},` +
    `"fuentes":${map.get('meta_fuentes') ?? '[]'}},` +
    `"estaciones":${map.get('estaciones') ?? '[]'},` +
    `"pronosticosPorSeriesId":${map.get('pronosticos_series') ?? '{}'},` +
    `"pronosticosPorNombre":${map.get('pronosticos_nombre') ?? '{}'},` +
    `"clima":${map.get('clima') ?? '[]'},` +
    `"represas":${map.get('represas') ?? '[]'},` +
    `"noticias":${map.get('noticias') ?? '[]'}}`;

  const bytes = new TextEncoder().encode(payload).byteLength;
  await db
    .prepare(
      `INSERT INTO app_snapshot (id, payload_json, actualizado_en, bytes)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json, actualizado_en = excluded.actualizado_en, bytes = excluded.bytes`,
    )
    .bind(SNAPSHOT_ROW_ID, payload, generatedAt, bytes)
    .run();
  return { bytes };
}