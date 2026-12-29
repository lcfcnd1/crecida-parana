/** Versión del contrato JSON para invalidar caché del navegador si cambia el shape. */
export const SNAPSHOT_VERSION = 1 as const;
export const SNAPSHOT_ROW_ID = 'public';
/** Noticias incluidas en el snapshot (la UI muestra ~30–40). */
export const SNAPSHOT_NOTICIAS_LIMIT = 40;

export interface SnapshotEstacionFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    seriesId: number;
    nombre: string;
    valor: number;
    tendencia?: string;
    aviso?: string;
    nivel: string;
    alerta?: number;
    evacuacion?: number;
    fechaFormat?: string;
    timeseriesJson?: string;
    actualizadoEn?: string;
    seccionesUrl?: string;
  };
}

export interface SnapshotNoticia {
  id: number;
  titulo: string;
  bajada?: string;
  medio: string;
  publicado_en?: string;
  url: string;
}

export interface SnapshotPronostico {
  seriesId: number;
  estacionNombre: string;
  fechaEmision?: string | null;
  tendencia?: string | null;
  timeseriesJson?: string | null;
  ultimoValor?: number | null;
}

export interface SnapshotPrefecturaRow {
  idExterno: string;
  nombre: string;
  ultimo: number | null;
  variacion: string | null;
  estado: string | null;
  actualizadoEn?: string | null;
}

export interface SnapshotClimaCiudad {
  ciudadId: string;
  nombre: string;
  dias: { fecha: string; lluviaMm: number; probMax: number }[];
}

export interface SnapshotRepresa {
  id: string;
  nombre: string;
  fuente: string;
  titulo?: string | null;
  resumen?: string | null;
  url?: string | null;
  actualizadoEn?: string | null;
}

export interface AppSnapshotPayload {
  version: typeof SNAPSHOT_VERSION;
  generatedAt: string;
  meta: {
    noOficial: boolean;
    aviso: string;
    enlacesOficiales: Record<string, string>;
    fuentes: { fuente: string; estado: string; mensaje?: string; actualizado_en: string }[];
  };
  estaciones: SnapshotEstacionFeature[];
  pronosticosPorSeriesId: Record<string, SnapshotPronostico>;
  pronosticosPorNombre: Record<string, SnapshotPronostico>;
  prefectura: SnapshotPrefecturaRow[];
  clima: SnapshotClimaCiudad[];
  represas: SnapshotRepresa[];
  noticias: SnapshotNoticia[];
}