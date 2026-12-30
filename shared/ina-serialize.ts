import { nivelFromAviso } from './ina';

export interface ParsedEstacionRow {
  seriesId: number;
  nombre: string;
  lon: number;
  lat: number;
  valor: number;
  tendencia: string | null;
  aviso: string | null;
  alerta: number | null;
  evacuacion: number | null;
  fechaFormat: string | null;
  timeseriesJson: string;
  seccionesUrl: string | null;
  actualizadoEn: string;
}

export interface ParsedPronoRow {
  seriesId: number;
  estacionNombre: string;
  fechaEmision: string | null;
  tendencia: string | null;
  timeseriesJson: string;
  ultimoValor: number | null;
}

function esc(s: string): string {
  return JSON.stringify(s);
}

/** GeoJSON FeatureCollection como string, sin JSON.stringify del árbol completo. */
export function serializeEstacionesFragment(rows: ParsedEstacionRow[]): string {
  const feats = rows.map((e) => {
    return (
      `{"type":"Feature","geometry":{"type":"Point","coordinates":[${e.lon},${e.lat}]},` +
      `"properties":{"seriesId":${e.seriesId},"nombre":${esc(e.nombre)},"valor":${e.valor},` +
      `"tendencia":${e.tendencia ? esc(e.tendencia) : 'null'},` +
      `"aviso":${e.aviso ? esc(e.aviso) : 'null'},` +
      `"nivel":${esc(nivelFromAviso(e.aviso))},` +
      `"alerta":${e.alerta ?? 'null'},"evacuacion":${e.evacuacion ?? 'null'},` +
      `"fechaFormat":${e.fechaFormat ? esc(e.fechaFormat) : 'null'},` +
      `"timeseriesJson":${esc(e.timeseriesJson)},` +
      `"actualizadoEn":${esc(e.actualizadoEn)},` +
      `"seccionesUrl":${e.seccionesUrl ? esc(e.seccionesUrl) : 'null'}}}`
    );
  });
  return `[${feats.join(',')}]`;
}

export function serializePronosticoMaps(rows: ParsedPronoRow[]): { bySeries: string; byNombre: string } {
  const bySeries: Record<string, unknown> = {};
  const byNombre: Record<string, unknown> = {};
  for (const p of rows) {
    const o = {
      seriesId: p.seriesId,
      estacionNombre: p.estacionNombre,
      fechaEmision: p.fechaEmision,
      tendencia: p.tendencia,
      timeseriesJson: p.timeseriesJson,
      ultimoValor: p.ultimoValor,
    };
    bySeries[String(p.seriesId)] = o;
    byNombre[p.estacionNombre] = o;
  }
  return { bySeries: JSON.stringify(bySeries), byNombre: JSON.stringify(byNombre) };
}