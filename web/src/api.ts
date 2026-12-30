import { normalizePuertoNombre } from '../../shared/puerto-nombre';
import type { SnapshotEstacionFeature, SnapshotNoticia, SnapshotPronostico } from '../../shared/snapshot';

export type EstacionFeature = SnapshotEstacionFeature;
export type Noticia = SnapshotNoticia;
export type PronosticoIna = SnapshotPronostico & {
  fecha_emision?: string | null;
  timeseries_json?: string | null;
  ultimo_valor?: number | null;
};

export function colorNivel(nivel: string): string {
  if (nivel === 'evacuacion') return '#c62828';
  if (nivel === 'alerta') return '#e65100';
  if (nivel === 'normal') return '#2e7d32';
  return '#546e7a';
}

export function pronosticoForEstacion(
  pronosticosPorSeriesId: Record<string, SnapshotPronostico>,
  pronosticosPorNombre: Record<string, number>,
  seriesId: number,
  nombre: string,
): PronosticoIna | null {
  let p = pronosticosPorSeriesId[String(seriesId)];
  if (!p) {
    const pronoSeriesId = pronosticosPorNombre[normalizePuertoNombre(nombre)];
    if (pronoSeriesId != null) p = pronosticosPorSeriesId[String(pronoSeriesId)];
  }
  if (!p) return null;
  return {
    ...p,
    fecha_emision: p.fechaEmision,
    timeseries_json: p.timeseriesJson,
    ultimo_valor: p.ultimoValor,
  };
}