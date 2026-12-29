import { CIUDADES_CLIMA, YACYRETA_RSS } from '../../shared/constants';
import { buildOpenMeteoUrl, parseOpenMeteoForecast, type OpenMeteoResponse } from '../../shared/open-meteo';
import { parseYacyretaResumen } from '../../shared/yacyreta';
import type { Env } from '../env';
import { setFuenteMeta } from '../db/meta';

export async function cronClimaYRepresas(env: Env) {
  const now = new Date().toISOString();
  const ua = env.USER_AGENT;

  for (const ciudad of CIUDADES_CLIMA) {
    try {
      const url = buildOpenMeteoUrl(ciudad.lat, ciudad.lon);
      const res = await fetch(url, { headers: { 'User-Agent': ua } });
      if (!res.ok) {
        await setFuenteMeta(env.DB, 'open-meteo', 'error', `HTTP ${res.status} (${ciudad.id})`);
        continue;
      }
      const json = (await res.json()) as OpenMeteoResponse;
      const dias = parseOpenMeteoForecast(json);
      await env.DB.prepare(
        `INSERT INTO clima_ciudad (ciudad_id, nombre, lat, lon, payload_json, actualizado_en)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(ciudad_id) DO UPDATE SET payload_json = excluded.payload_json, actualizado_en = excluded.actualizado_en`,
      )
        .bind(ciudad.id, ciudad.nombre, ciudad.lat, ciudad.lon, JSON.stringify(dias), now)
        .run();
      await setFuenteMeta(env.DB, 'open-meteo', 'ok', `${CIUDADES_CLIMA.length} ciudades`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await setFuenteMeta(env.DB, 'open-meteo', 'error', msg);
    }
  }

  try {
    const res = await fetch(YACYRETA_RSS, { headers: { 'User-Agent': ua } });
    if (!res.ok) throw new Error(`Yacyretá HTTP ${res.status}`);
    const xml = await res.text();
    const resumen = parseYacyretaResumen(xml);
    if (resumen) {
      await env.DB.prepare(
        `INSERT INTO represas (id, nombre, fuente, titulo, resumen, url, datos_json, actualizado_en)
         VALUES ('yacyreta', 'Yacyretá', 'EBY RSS', ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET titulo = excluded.titulo, resumen = excluded.resumen, url = excluded.url, actualizado_en = excluded.actualizado_en`,
      )
        .bind(resumen.titulo, resumen.resumen, resumen.url, JSON.stringify({ cotaMsnm: resumen.cotaMsnm }), now)
        .run();
      await setFuenteMeta(env.DB, 'yacyreta', 'ok', resumen.titulo);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await setFuenteMeta(env.DB, 'yacyreta', 'error', msg);
  }
}