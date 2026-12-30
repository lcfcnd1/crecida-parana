import { INA_ALTURAS_WFS, INA_PRONO_WFS } from '../../shared/constants';
import {
  parseInaAlturas,
  parseInaPronosticos,
  type InaAlturasGeoJson,
  type InaPronoGeoJson,
} from '../../shared/ina';
import {
  serializeEstacionesFragment,
  serializePronosticoSeriesFragment,
  type ParsedEstacionRow,
  type ParsedPronoRow,
} from '../../shared/ina-serialize';
import { compactPronoTimeseries } from '../../shared/timeseries-compact';
import type { Env } from '../env';
import { getParanaEstacionNombres } from '../db/estaciones';
import { setFuenteMeta } from '../db/meta';
import { assembleSnapshot, refreshMetaFuentesFragment, setFragment } from '../snapshot/fragments';

export async function cronInaAlturas(env: Env) {
  const ua = env.USER_AGENT;
  const now = new Date().toISOString();

  try {
    const altRes = await fetch(INA_ALTURAS_WFS, { headers: { 'User-Agent': ua } });
    if (!altRes.ok) throw new Error(`INA alturas HTTP ${altRes.status}`);
    const altJson = (await altRes.json()) as InaAlturasGeoJson;
    const estaciones = parseInaAlturas(altJson);

    const stmts: D1PreparedStatement[] = [];
    const fragmentRows: ParsedEstacionRow[] = [];
    for (const e of estaciones) {
      fragmentRows.push({
        seriesId: e.seriesId,
        nombre: e.nombre,
        lon: e.lon,
        lat: e.lat,
        valor: e.valor,
        tendencia: e.tendencia,
        aviso: e.aviso,
        alerta: e.alerta,
        evacuacion: e.evacuacion,
        fechaFormat: e.fechaFormat,
        timeseriesJson: e.timeseriesJson,
        seccionesUrl: e.seccionesUrl,
        actualizadoEn: now,
      });
      stmts.push(
        env.DB.prepare(
          `INSERT INTO estaciones_ina (series_id, nombre, rio, lon, lat, alerta, evacuacion, secciones_url, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(series_id) DO UPDATE SET
             nombre = excluded.nombre, lon = excluded.lon, lat = excluded.lat,
             alerta = excluded.alerta, evacuacion = excluded.evacuacion,
             secciones_url = excluded.secciones_url, actualizado_en = excluded.actualizado_en`,
        ).bind(e.seriesId, e.nombre, e.rio, e.lon, e.lat, e.alerta, e.evacuacion, e.seccionesUrl, now),
      );
      stmts.push(
        env.DB.prepare(
          `INSERT INTO lecturas_ina (series_id, valor, tendencia, aviso, status_text, fecha, fecha_format, timeseries_json, raw_json, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
           ON CONFLICT(series_id) DO UPDATE SET
             valor = excluded.valor, tendencia = excluded.tendencia, aviso = excluded.aviso,
             status_text = excluded.status_text, fecha = excluded.fecha, fecha_format = excluded.fecha_format,
             timeseries_json = excluded.timeseries_json, actualizado_en = excluded.actualizado_en`,
        ).bind(
          e.seriesId,
          e.valor,
          e.tendencia,
          e.aviso,
          e.statusText,
          e.fecha,
          e.fechaFormat,
          e.timeseriesJson,
          now,
        ),
      );
    }
    if (stmts.length) await env.DB.batch(stmts);

    await setFragment(env.DB, 'estaciones', serializeEstacionesFragment(fragmentRows));
    await setFuenteMeta(env.DB, 'ina', 'ok', `${estaciones.length} estaciones Paraná`);
    await refreshMetaFuentesFragment(env.DB);
    await assembleSnapshot(env.DB);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setFuenteMeta(env.DB, 'ina', 'error', msg);
    throw e;
  }
}

export async function cronInaProno(env: Env) {
  const ua = env.USER_AGENT;
  const now = new Date().toISOString();

  try {
    const pronoRes = await fetch(INA_PRONO_WFS, { headers: { 'User-Agent': ua } });
    if (!pronoRes.ok) throw new Error(`INA pronóstico HTTP ${pronoRes.status}`);
    const pronoJson = (await pronoRes.json()) as InaPronoGeoJson;
    const allowed = await getParanaEstacionNombres(env.DB);
    const pronos = parseInaPronosticos(pronoJson, {
      allowedNombres: allowed.size > 0 ? allowed : undefined,
    });
    const pronoRows: ParsedPronoRow[] = pronos.map((p) => ({
      seriesId: p.seriesId,
      estacionNombre: p.estacionNombre,
      fechaEmision: p.fechaEmision,
      tendencia: p.tendencia,
      timeseriesJson: compactPronoTimeseries(p.timeseriesJson),
      ultimoValor: p.ultimoValor,
    }));

    const pronoStmts = pronos.map((p) =>
      env.DB.prepare(
        `INSERT INTO pronosticos_ina (series_id, estacion_nombre, lon, lat, fecha_emision, tendencia, timeseries_json, ultimo_valor, alerta, evacuacion, actualizado_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(series_id) DO UPDATE SET
           estacion_nombre = excluded.estacion_nombre, fecha_emision = excluded.fecha_emision,
           tendencia = excluded.tendencia, timeseries_json = excluded.timeseries_json,
           ultimo_valor = excluded.ultimo_valor, alerta = excluded.alerta, evacuacion = excluded.evacuacion,
           actualizado_en = excluded.actualizado_en`,
      ).bind(
        p.seriesId,
        p.estacionNombre,
        p.lon,
        p.lat,
        p.fechaEmision,
        p.tendencia,
        compactPronoTimeseries(p.timeseriesJson),
        p.ultimoValor,
        p.alerta,
        p.evacuacion,
        now,
      ),
    );
    if (pronoStmts.length) await env.DB.batch(pronoStmts);

    await setFragment(env.DB, 'pronosticos_series', serializePronosticoSeriesFragment(pronoRows));

    const fechaPdf = now.slice(0, 10);
    const pdfUrl = `https://alerta.ina.gob.ar/a5/diario/pdf/reporte_diario_${fechaPdf}.pdf`;
    await env.DB.prepare(
      `INSERT INTO represas (id, nombre, fuente, titulo, resumen, url, datos_json, actualizado_en)
       VALUES ('ina-reporte', 'Cuenca del Plata (INA)', 'INA', 'Reporte diario', 'Enlace al PDF oficial del INA con situación de represas y tramos.', ?, '{}', ?)
       ON CONFLICT(id) DO UPDATE SET url = excluded.url, actualizado_en = excluded.actualizado_en`,
    )
      .bind(pdfUrl, now)
      .run();

    await refreshRepresasFragment(env.DB);
    await setFuenteMeta(env.DB, 'ina-pronostico', 'ok', `${pronos.length} puertos`);
    await refreshMetaFuentesFragment(env.DB);
    await assembleSnapshot(env.DB);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setFuenteMeta(env.DB, 'ina-pronostico', 'error', msg);
    throw e;
  }
}

export async function refreshRepresasFragment(db: D1Database) {
  const { results } = await db
    .prepare('SELECT id, nombre, fuente, titulo, resumen, url, actualizado_en AS actualizadoEn FROM represas ORDER BY nombre')
    .all();
  await setFragment(db, 'represas', JSON.stringify(results ?? []));
}