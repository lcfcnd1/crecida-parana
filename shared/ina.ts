export interface InaAlturaFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    series_id: number;
    nombre: string;
    rio: string;
    valor: number;
    tendencia?: string;
    alerta?: number;
    evacuacion?: number;
    aviso?: string;
    status_text?: string;
    fecha?: string;
    fecha_format?: string;
    timeseries?: string;
    secciones_url?: string;
  };
}

export interface InaAlturasGeoJson {
  type: 'FeatureCollection';
  features: InaAlturaFeature[];
}

export interface InaPronoFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] } | null;
  properties: {
    series_id: number;
    estacion_nombre: string;
    fecha_emision?: string;
    tendencia?: string;
    timeseries?: string;
    ultimo_valor?: string;
    nivel_de_alerta?: number;
    nivel_de_evacuacion?: number;
  };
}

export interface InaPronoGeoJson {
  type: 'FeatureCollection';
  features: InaPronoFeature[];
}

export function parseInaAlturas(json: InaAlturasGeoJson) {
  return json.features
    .filter((f) => f.properties.rio === 'Paraná' || f.properties.rio === 'Parana')
    .map((f) => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      return {
        seriesId: p.series_id,
        nombre: p.nombre,
        rio: p.rio,
        lon,
        lat,
        valor: p.valor,
        tendencia: p.tendencia ?? null,
        alerta: p.alerta ?? null,
        evacuacion: p.evacuacion ?? null,
        aviso: p.aviso ?? null,
        statusText: p.status_text ?? null,
        fecha: p.fecha ?? null,
        fechaFormat: p.fecha_format ?? null,
        timeseriesJson: p.timeseries ?? '[]',
        seccionesUrl: p.secciones_url ?? null,
      };
    });
}

export interface ParsedInaPronostico {
  seriesId: number;
  estacionNombre: string;
  lon: number | null;
  lat: number | null;
  fechaEmision: string | null;
  tendencia: string | null;
  timeseriesJson: string;
  ultimoValor: number | null;
  alerta: number | null;
  evacuacion: number | null;
}

export function parseInaPronosticos(
  json: InaPronoGeoJson,
  opts?: { allowedNombres?: ReadonlySet<string> },
): ParsedInaPronostico[] {
  const out: ParsedInaPronostico[] = [];
  for (const f of json.features) {
    const p = f.properties;
    if (!p?.series_id || !p.estacion_nombre) continue;
    if (opts?.allowedNombres && !opts.allowedNombres.has(p.estacion_nombre)) continue;
    const coords = f.geometry?.coordinates;
    const lon = coords && Number.isFinite(coords[0]) ? coords[0] : null;
    const lat = coords && Number.isFinite(coords[1]) ? coords[1] : null;
    out.push({
      seriesId: p.series_id,
      estacionNombre: p.estacion_nombre,
      lon,
      lat,
      fechaEmision: p.fecha_emision ?? null,
      tendencia: p.tendencia ?? null,
      timeseriesJson: p.timeseries ?? '[]',
      ultimoValor: p.ultimo_valor ? Number(p.ultimo_valor) : null,
      alerta: p.nivel_de_alerta ?? null,
      evacuacion: p.nivel_de_evacuacion ?? null,
    });
  }
  return out;
}

export type AvisoNivel = 'normal' | 'alerta' | 'evacuacion' | 'desconocido';

export function nivelFromAviso(aviso?: string | null): AvisoNivel {
  if (!aviso) return 'desconocido';
  const n = aviso.toLowerCase();
  if (n.includes('evacu')) return 'evacuacion';
  if (n.includes('alerta')) return 'alerta';
  if (n.includes('normal')) return 'normal';
  return 'desconocido';
}