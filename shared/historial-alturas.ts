/** Lectura enviada en POST /__ingest para historial D1 (sin parsear el snapshot completo). */
export interface IngestAlturaHistorial {
  seriesId: number;
  nombre: string;
  altura: number;
  /** ISO de la medición INA (campo `fecha` del WFS). */
  fechaMedicion: string;
}

export interface HistorialAlturaRow {
  series_id: number;
  nombre: string;
  altura: number;
  fecha_medicion: string;
  recibido_en: string;
}

export const HISTORIAL_DIAS_MAX = 30;
export const HISTORIAL_CACHE = 'public, max-age=600, stale-while-revalidate=120';

export function isIngestAlturaHistorial(v: unknown): v is IngestAlturaHistorial {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.seriesId === 'number' &&
    Number.isFinite(o.seriesId) &&
    typeof o.nombre === 'string' &&
    typeof o.altura === 'number' &&
    Number.isFinite(o.altura) &&
    typeof o.fechaMedicion === 'string' &&
    o.fechaMedicion.length > 0
  );
}

export function alturasHistorialFromEstaciones(
  rows: { seriesId: number; nombre: string; valor: number; fechaMedicion: string | null }[],
): IngestAlturaHistorial[] {
  const out: IngestAlturaHistorial[] = [];
  for (const e of rows) {
    if (!e.fechaMedicion) continue;
    out.push({
      seriesId: e.seriesId,
      nombre: e.nombre,
      altura: e.valor,
      fechaMedicion: e.fechaMedicion,
    });
  }
  return out;
}

export function parseIngestAlturasField(raw: unknown): IngestAlturaHistorial[] {
  if (!Array.isArray(raw)) return [];
  const out: IngestAlturaHistorial[] = [];
  for (const item of raw) {
    if (isIngestAlturaHistorial(item)) out.push(item);
  }
  return out;
}