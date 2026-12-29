import { OFFICIAL_LINKS } from '../../shared/constants';
import { nivelFromAviso } from '../../shared/ina';
import {
  SNAPSHOT_NOTICIAS_LIMIT,
  SNAPSHOT_VERSION,
  type AppSnapshotPayload,
  type SnapshotClimaCiudad,
  type SnapshotEstacionFeature,
  type SnapshotNoticia,
  type SnapshotPronostico,
  type SnapshotPrefecturaRow,
  type SnapshotRepresa,
} from '../../shared/snapshot';

export async function buildSnapshotFromDb(db: D1Database): Promise<AppSnapshotPayload> {
  const generatedAt = new Date().toISOString();

  const { results: estaciones } = await db
    .prepare(
      `SELECT e.*, l.valor, l.tendencia, l.aviso, l.status_text, l.fecha_format, l.timeseries_json,
              l.actualizado_en AS lectura_actualizado
       FROM estaciones_ina e
       LEFT JOIN lecturas_ina l ON l.series_id = e.series_id
       WHERE e.rio IN ('Paraná', 'Parana')
       ORDER BY e.nombre`,
    )
    .all();

  const features: SnapshotEstacionFeature[] = (estaciones ?? []).map((row: Record<string, unknown>) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [row.lon as number, row.lat as number] },
    properties: {
      seriesId: row.series_id as number,
      nombre: row.nombre as string,
      valor: row.valor as number,
      tendencia: row.tendencia as string | undefined,
      aviso: row.aviso as string | undefined,
      nivel: nivelFromAviso(row.aviso as string),
      alerta: row.alerta as number | undefined,
      evacuacion: row.evacuacion as number | undefined,
      fechaFormat: row.fecha_format as string | undefined,
      timeseriesJson: row.timeseries_json as string | undefined,
      actualizadoEn: (row.lectura_actualizado ?? row.actualizado_en) as string | undefined,
      seccionesUrl: row.secciones_url as string | undefined,
    },
  }));

  const { results: pronos } = await db.prepare('SELECT * FROM pronosticos_ina').all();
  const pronosticosPorSeriesId: Record<string, SnapshotPronostico> = {};
  const pronosticosPorNombre: Record<string, SnapshotPronostico> = {};
  for (const row of pronos ?? []) {
    const r = row as Record<string, unknown>;
    const p: SnapshotPronostico = {
      seriesId: r.series_id as number,
      estacionNombre: r.estacion_nombre as string,
      fechaEmision: (r.fecha_emision as string) ?? null,
      tendencia: (r.tendencia as string) ?? null,
      timeseriesJson: (r.timeseries_json as string) ?? null,
      ultimoValor: r.ultimo_valor != null ? Number(r.ultimo_valor) : null,
    };
    pronosticosPorSeriesId[String(p.seriesId)] = p;
    pronosticosPorNombre[p.estacionNombre] = p;
  }

  const { results: pref } = await db
    .prepare(
      `SELECT p.id_externo, p.nombre, l.ultimo, l.variacion, l.estado, l.actualizado_en
       FROM estaciones_prefectura p
       JOIN lecturas_prefectura l ON l.id_externo = p.id_externo
       ORDER BY p.nombre`,
    )
    .all();

  const prefectura: SnapshotPrefecturaRow[] = (pref ?? []).map((row: Record<string, unknown>) => ({
    idExterno: row.id_externo as string,
    nombre: row.nombre as string,
    ultimo: row.ultimo != null ? Number(row.ultimo) : null,
    variacion: (row.variacion as string) ?? null,
    estado: (row.estado as string) ?? null,
    actualizadoEn: (row.actualizado_en as string) ?? null,
  }));

  const { results: climaRows } = await db.prepare('SELECT ciudad_id, nombre, payload_json FROM clima_ciudad ORDER BY nombre').all();
  const clima: SnapshotClimaCiudad[] = (climaRows ?? []).map((row: Record<string, unknown>) => ({
    ciudadId: row.ciudad_id as string,
    nombre: row.nombre as string,
    dias: JSON.parse((row.payload_json as string) ?? '[]'),
  }));

  const { results: repRows } = await db.prepare('SELECT id, nombre, fuente, titulo, resumen, url, actualizado_en FROM represas ORDER BY nombre').all();
  const represas: SnapshotRepresa[] = (repRows ?? []).map((row: Record<string, unknown>) => ({
    id: row.id as string,
    nombre: row.nombre as string,
    fuente: row.fuente as string,
    titulo: (row.titulo as string) ?? null,
    resumen: (row.resumen as string) ?? null,
    url: (row.url as string) ?? null,
    actualizadoEn: (row.actualizado_en as string) ?? null,
  }));

  const { results: news } = await db
    .prepare(
      `SELECT id, titulo, bajada, medio, publicado_en, url FROM noticias
       ORDER BY orden_en DESC LIMIT ?`,
    )
    .bind(SNAPSHOT_NOTICIAS_LIMIT)
    .all();

  const noticias = (news ?? []) as unknown as SnapshotNoticia[];

  const { results: fuentes } = await db.prepare('SELECT * FROM fuente_meta ORDER BY fuente').all();

  return {
    version: SNAPSHOT_VERSION,
    generatedAt,
    meta: {
      noOficial: true,
      aviso:
        'Este sitio no es una fuente oficial. Los datos provienen del INA, Prefectura Naval y otros proveedores públicos. Ante emergencias, seguí las indicaciones de Defensa Civil y los organismos oficiales.',
      enlacesOficiales: OFFICIAL_LINKS,
      fuentes: (fuentes ?? []) as AppSnapshotPayload['meta']['fuentes'],
    },
    estaciones: features,
    pronosticosPorSeriesId,
    pronosticosPorNombre,
    prefectura,
    clima,
    represas,
    noticias,
  };
}