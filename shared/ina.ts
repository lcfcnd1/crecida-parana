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
  geometry: { type: 'Point'; coordinates: [number, number] };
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

export function parseInaPronosticos(json: InaPronoGeoJson) {
  return json.features.map((f) => {
    const p = f.properties;
    const [lon, lat] = f.geometry.coordinates;
    return {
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
    };
  });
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