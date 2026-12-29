import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { OFFICIAL_LINKS, OPENFREEMAP_STYLE } from '../shared/constants';
import { nivelFromAviso } from '../shared/ina';
import type { Env } from './env';
import { D1QuotaError, d1Call, workerLimitResponse } from './db/d1-errors';
import { getAllFuenteMeta } from './db/meta';
import { loadSnapshotPayload } from './snapshot/store';

/** Alineado con refresco del frontend (10 min) y workers.dev sin edge cache. */
const SNAPSHOT_CACHE = 'public, max-age=600, stale-while-revalidate=120';
const LEGACY_CACHE = 'public, max-age=600, stale-while-revalidate=120';

export function createApi() {
  const app = new Hono<{ Bindings: Env }>();

  app.use('/api/*', cors());

  app.onError((err, c) => {
    if (err instanceof D1QuotaError) {
      return workerLimitResponse('d1', err.message);
    }
    throw err;
  });

  app.get('/api/health', (c) => c.json({ ok: true, nombre: c.env.SITE_NAME }));

  app.get('/api/snapshot', async (c) => {
    try {
      const payload = await d1Call(() => loadSnapshotPayload(c.env.DB));
      if (!payload) {
        return c.json({ error: 'empty', message: 'Snapshot aún no generado. Esperá el próximo cron.' }, 503, {
          'Cache-Control': 'no-store',
        });
      }
      return c.json(payload, 200, {
        'Cache-Control': SNAPSHOT_CACHE,
        'X-Snapshot-Bytes': String(new TextEncoder().encode(JSON.stringify(payload)).byteLength),
      });
    } catch (e) {
      if (e instanceof D1QuotaError) return workerLimitResponse('d1', e.message);
      throw e;
    }
  });

  app.get('/api/meta', async (c) => {
    const fuentes = await d1Call(() => getAllFuenteMeta(c.env.DB));
    return c.json(
      {
        noOficial: true,
        aviso:
          'Este sitio no es una fuente oficial. Los datos provienen del INA, Prefectura Naval y otros proveedores públicos. Ante emergencias, seguí las indicaciones de Defensa Civil y los organismos oficiales.',
        enlacesOficiales: OFFICIAL_LINKS,
        mapaBase: OPENFREEMAP_STYLE,
        fuentes,
      },
      200,
      { 'Cache-Control': LEGACY_CACHE, 'X-Deprecated': 'use /api/snapshot' },
    );
  });

  app.get('/api/estaciones', async (c) => {
    const { results: estaciones } = await d1Call(() =>
      c.env.DB.prepare(
        `SELECT e.*, l.valor, l.tendencia, l.aviso, l.status_text, l.fecha, l.fecha_format, l.timeseries_json, l.actualizado_en AS lectura_actualizado
         FROM estaciones_ina e
         LEFT JOIN lecturas_ina l ON l.series_id = e.series_id
         WHERE e.rio IN ('Paraná', 'Parana')
         ORDER BY e.nombre`,
      ).all(),
    );

    const features = (estaciones ?? []).map((row: Record<string, unknown>) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [row.lon, row.lat] },
      properties: {
        seriesId: row.series_id,
        nombre: row.nombre,
        valor: row.valor,
        tendencia: row.tendencia,
        aviso: row.aviso,
        nivel: nivelFromAviso(row.aviso as string),
        alerta: row.alerta,
        evacuacion: row.evacuacion,
        statusText: row.status_text,
        fecha: row.fecha,
        fechaFormat: row.fecha_format,
        timeseriesJson: row.timeseries_json,
        fuente: 'INA',
        actualizadoEn: row.lectura_actualizado ?? row.actualizado_en,
        seccionesUrl: row.secciones_url,
      },
    }));

    return c.json(
      { type: 'FeatureCollection', features },
      200,
      { 'Cache-Control': LEGACY_CACHE, 'X-Deprecated': 'use /api/snapshot' },
    );
  });

  app.get('/api/estaciones/:seriesId', async (c) => {
    const id = Number(c.req.param('seriesId'));
    const est = await d1Call(() =>
      c.env.DB.prepare(
        `SELECT e.*, l.* FROM estaciones_ina e
         LEFT JOIN lecturas_ina l ON l.series_id = e.series_id WHERE e.series_id = ?`,
      )
        .bind(id)
        .first(),
    );
    let prono = await d1Call(() =>
      c.env.DB.prepare('SELECT * FROM pronosticos_ina WHERE series_id = ?').bind(id).first(),
    );
    if (!prono && est) {
      const nombre = (est as { nombre?: string }).nombre;
      if (nombre) {
        prono = await d1Call(() =>
          c.env.DB.prepare('SELECT * FROM pronosticos_ina WHERE estacion_nombre = ?').bind(nombre).first(),
        );
      }
    }
    if (!est) return c.json({ error: 'No encontrado' }, 404);
    return c.json({ estacion: est, pronostico: prono, fuente: 'INA' }, 200, {
      'Cache-Control': LEGACY_CACHE,
      'X-Deprecated': 'use /api/snapshot',
    });
  });

  app.get('/api/prefectura', async (c) => {
    const { results } = await d1Call(() =>
      c.env.DB.prepare(
        `SELECT p.id_externo, p.nombre, p.rio, l.ultimo, l.variacion, l.estado, l.alerta, l.evacuacion, l.actualizado_en
         FROM estaciones_prefectura p
         JOIN lecturas_prefectura l ON l.id_externo = p.id_externo
         ORDER BY p.nombre`,
      ).all(),
    );
    return c.json({ fuente: 'Prefectura Naval Argentina', estaciones: results ?? [] }, 200, {
      'Cache-Control': LEGACY_CACHE,
      'X-Deprecated': 'use /api/snapshot',
    });
  });

  app.get('/api/pronosticos', async (c) => {
    const { results } = await d1Call(() => c.env.DB.prepare('SELECT * FROM pronosticos_ina ORDER BY estacion_nombre').all());
    return c.json({ fuente: 'INA', pronosticos: results ?? [] }, 200, {
      'Cache-Control': LEGACY_CACHE,
      'X-Deprecated': 'use /api/snapshot',
    });
  });

  app.get('/api/clima', async (c) => {
    const { results } = await d1Call(() => c.env.DB.prepare('SELECT * FROM clima_ciudad ORDER BY nombre').all());
    const ciudades = (results ?? []).map((row: Record<string, unknown>) => ({
      ...row,
      dias: JSON.parse((row.payload_json as string) ?? '[]'),
      fuente: 'Open-Meteo (uso no comercial)',
    }));
    return c.json({ ciudades }, 200, { 'Cache-Control': LEGACY_CACHE, 'X-Deprecated': 'use /api/snapshot' });
  });

  app.get('/api/represas', async (c) => {
    const { results } = await d1Call(() => c.env.DB.prepare('SELECT * FROM represas ORDER BY nombre').all());
    return c.json({ represas: results ?? [] }, 200, { 'Cache-Control': LEGACY_CACHE, 'X-Deprecated': 'use /api/snapshot' });
  });

  app.get('/api/noticias', async (c) => {
    const limit = Math.min(Number(c.req.query('limit') ?? 40), 80);
    const { results } = await d1Call(() =>
      c.env.DB.prepare(
        `SELECT id, titulo, bajada, medio, publicado_en, url FROM noticias
         ORDER BY orden_en DESC LIMIT ?`,
      )
        .bind(limit)
        .all(),
    );
    return c.json({ noticias: results ?? [] }, 200, {
      'Cache-Control': LEGACY_CACHE,
      'X-Deprecated': 'use /api/snapshot',
    });
  });

  return app;
}