import { CIUDADES_CLIMA, YACYRETA_RSS } from '../../shared/constants';
import { limitItemBlocks, truncateFeedXml } from '../../shared/feed-xml';
import {
  buildOpenMeteoMultiUrl,
  parseOpenMeteoMulti,
  type OpenMeteoResponse,
} from '../../shared/open-meteo';
import { parseYacyretaResumen } from '../../shared/yacyreta';
import type { Env } from '../env';
import { getCronState, setCronState, setFuenteMeta } from '../db/meta';
import { assembleSnapshot, refreshMetaFuentesFragment, setFragment } from '../snapshot/fragments';
import { refreshRepresasFragment } from './ina';

async function runOpenMeteo(env: Env, now: string, ua: string) {
  const points = CIUDADES_CLIMA.map((c) => ({ lat: c.lat, lon: c.lon }));
  const url = buildOpenMeteoMultiUrl(points);
  const res = await fetch(url, { headers: { 'User-Agent': ua } });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = (await res.json()) as OpenMeteoResponse[];
  const ciudades = parseOpenMeteoMulti(
    json,
    CIUDADES_CLIMA.map((c) => ({ id: c.id, nombre: c.nombre })),
  );

  const stmts = ciudades.map((c, i) =>
    env.DB.prepare(
      `INSERT INTO clima_ciudad (ciudad_id, nombre, lat, lon, payload_json, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(ciudad_id) DO UPDATE SET payload_json = excluded.payload_json, actualizado_en = excluded.actualizado_en`,
    ).bind(
      CIUDADES_CLIMA[i].id,
      CIUDADES_CLIMA[i].nombre,
      CIUDADES_CLIMA[i].lat,
      CIUDADES_CLIMA[i].lon,
      JSON.stringify(c.dias),
      now,
    ),
  );
  if (stmts.length) await env.DB.batch(stmts);
  await setFragment(env.DB, 'clima', JSON.stringify(ciudades));
  await setFuenteMeta(env.DB, 'open-meteo', 'ok', '1 request multi 6 ciudades');
}

async function runYacyreta(env: Env, now: string, ua: string) {
  const res = await fetch(YACYRETA_RSS, { headers: { 'User-Agent': ua } });
  if (!res.ok) throw new Error(`Yacyretá HTTP ${res.status}`);
  let xml = await res.text();
  xml = limitItemBlocks(truncateFeedXml(xml, 48_000), 'item', 8);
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
  await refreshRepresasFragment(env.DB);
}

/** Alterna Open-Meteo y Yacyretá por corrida (mitad de subrequests y CPU por tick). */
export async function cronClimaYRepresas(env: Env) {
  const now = new Date().toISOString();
  const ua = env.USER_AGENT;
  const tick = Number.parseInt((await getCronState(env.DB, 'clima_tick')) ?? '0', 10);
  const doClima = tick % 2 === 0;
  await setCronState(env.DB, 'clima_tick', String((tick + 1) % 2));

  if (doClima) {
    try {
      await runOpenMeteo(env, now, ua);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await setFuenteMeta(env.DB, 'open-meteo', 'error', msg);
    }
  } else {
    try {
      await runYacyreta(env, now, ua);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await setFuenteMeta(env.DB, 'yacyreta', 'error', msg);
    }
  }

  await refreshMetaFuentesFragment(env.DB);
  await assembleSnapshot(env.DB);
}