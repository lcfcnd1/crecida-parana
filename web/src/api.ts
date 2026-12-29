export interface EstacionFeature {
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

export interface MetaResponse {
  noOficial: boolean;
  aviso: string;
  enlacesOficiales: Record<string, string>;
  fuentes: { fuente: string; estado: string; mensaje?: string; actualizado_en: string }[];
}

export async function fetchMeta(): Promise<MetaResponse> {
  const res = await fetch('/api/meta');
  if (!res.ok) throw new Error('meta');
  return res.json();
}

export async function fetchEstaciones(): Promise<{ features: EstacionFeature[] }> {
  const res = await fetch('/api/estaciones');
  if (!res.ok) throw new Error('estaciones');
  return res.json();
}

export interface PronosticoIna {
  series_id: number;
  fecha_emision?: string;
  timeseries_json?: string;
  ultimo_valor?: number;
  tendencia?: string;
}

export async function fetchEstacionDetalle(seriesId: number): Promise<{
  pronostico: PronosticoIna | null;
}> {
  const res = await fetch(`/api/estaciones/${seriesId}`);
  if (!res.ok) throw new Error('detalle');
  const body = (await res.json()) as { pronostico: PronosticoIna | null };
  return { pronostico: body.pronostico };
}

export async function fetchNoticias() {
  const res = await fetch('/api/noticias?limit=30');
  if (!res.ok) throw new Error('noticias');
  return res.json() as Promise<{ noticias: Noticia[] }>;
}

export async function fetchClima() {
  const res = await fetch('/api/clima');
  if (!res.ok) throw new Error('clima');
  return res.json();
}

export async function fetchRepresas() {
  const res = await fetch('/api/represas');
  if (!res.ok) throw new Error('represas');
  return res.json();
}

export interface Noticia {
  id: number;
  titulo: string;
  bajada?: string;
  medio: string;
  publicado_en?: string;
  url: string;
}

export function colorNivel(nivel: string): string {
  if (nivel === 'evacuacion') return '#c62828';
  if (nivel === 'alerta') return '#e65100';
  if (nivel === 'normal') return '#2e7d32';
  return '#546e7a';
}