import { nivelFromAviso } from './ina';
import { compactAlturaSerie, compactPronoTimeseries } from './timeseries-compact';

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
  /** Timestamp ISO de la medición INA (`fecha` en WFS). */
  fechaMedicion: string | null;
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

/** GeoJSON Feature[] como string; en snapshot solo `serie` compacta (sin timeseriesJson crudo). */
export function serializeEstacionesFragment(rows: ParsedEstacionRow[]): string {
  const feats = rows.map((e) => {
    const serie = compactAlturaSerie(e.timeseriesJson);
    const serieJson = serie.length ? `,"serie":${JSON.stringify(serie)}` : '';
    return (
      `{"type":"Feature","geometry":{"type":"Point","coordinates":[${e.lon},${e.lat}]},` +
      `"properties":{"seriesId":${e.seriesId},"nombre":${esc(e.nombre)},"valor":${e.valor},` +
      `"tendencia":${e.tendencia ? esc(e.tendencia) : 'null'},` +
      `"aviso":${e.aviso ? esc(e.aviso) : 'null'},` +
      `"nivel":${esc(nivelFromAviso(e.aviso))},` +
      `"alerta":${e.alerta ?? 'null'},"evacuacion":${e.evacuacion ?? 'null'},` +
      `"fechaFormat":${e.fechaFormat ? esc(e.fechaFormat) : 'null'},` +
      `"actualizadoEn":${esc(e.actualizadoEn)},` +
      `"seccionesUrl":${e.seccionesUrl ? esc(e.seccionesUrl) : 'null'}` +
      `${serieJson}}}`
    );
  });
  return `[${feats.join(',')}]`;
}

/** Solo mapa por seriesId (evita duplicar el payload en `pronosticosPorNombre`). */
export function serializePronosticoSeriesFragment(rows: ParsedPronoRow[]): string {
  const parts: string[] = [];
  for (const p of rows) {
    const ts = compactPronoTimeseries(p.timeseriesJson);
    parts.push(
      `${JSON.stringify(String(p.seriesId))}:{"seriesId":${p.seriesId},` +
        `"estacionNombre":${esc(p.estacionNombre)},` +
        `"fechaEmision":${p.fechaEmision ? esc(p.fechaEmision) : 'null'},` +
        `"tendencia":${p.tendencia ? esc(p.tendencia) : 'null'},` +
        `"timeseriesJson":${esc(ts)},` +
        `"ultimoValor":${p.ultimoValor ?? 'null'}}`,
    );
  }
  return `{${parts.join(',')}}`;
}

/** @deprecated use serializePronosticoSeriesFragment */
export function serializePronosticoMaps(rows: ParsedPronoRow[]): { bySeries: string; byNombre: string } {
  const bySeries = serializePronosticoSeriesFragment(rows);
  return { bySeries, byNombre: '{}' };
}