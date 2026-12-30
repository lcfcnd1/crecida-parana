export interface OpenMeteoDaily {
  time: string[];
  precipitation_sum: number[];
  precipitation_probability_max: number[];
}

export interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  daily: OpenMeteoDaily;
}

export function parseOpenMeteoForecast(json: OpenMeteoResponse) {
  const { daily } = json;
  return daily.time.map((date, i) => ({
    fecha: date,
    lluviaMm: daily.precipitation_sum[i] ?? 0,
    probMax: daily.precipitation_probability_max[i] ?? 0,
  }));
}

export function buildOpenMeteoUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: 'precipitation_sum,precipitation_probability_max',
    timezone: 'America/Argentina/Buenos_Aires',
    forecast_days: '3',
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

export function buildOpenMeteoMultiUrl(points: { lat: number; lon: number }[]): string {
  const params = new URLSearchParams({
    latitude: points.map((p) => String(p.lat)).join(','),
    longitude: points.map((p) => String(p.lon)).join(','),
    daily: 'precipitation_sum,precipitation_probability_max',
    timezone: 'America/Argentina/Buenos_Aires',
    forecast_days: '3',
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

export function parseOpenMeteoMulti(
  json: OpenMeteoResponse[],
  ciudades: { id: string; nombre: string }[],
) {
  return json.map((entry, i) => ({
    ciudadId: ciudades[i]?.id ?? `c${i}`,
    nombre: ciudades[i]?.nombre ?? `Ciudad ${i}`,
    dias: parseOpenMeteoForecast(entry),
  }));
}