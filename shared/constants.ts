export const USER_AGENT_FALLBACK =
  'crecida-parana/1.0 (https://crecida-parana.lcfcndw.workers.dev; monitoreo no comercial)';

export const INA_ALTURAS_WFS =
  'https://alerta.ina.gob.ar/geoserver/a5/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=a5:ultimas_alturas_reporte&outputFormat=application/json&cql_filter=rio%3D%27Paran%C3%A1%27%20OR%20rio%3D%27Parana%27';

export const INA_PRONO_WFS =
  'https://alerta.ina.gob.ar/geoserver/a5/ows?service=WFS&version=2.0.0&request=GetFeature&typeNames=a5:last_prono_public_by_var&outputFormat=application/json&propertyName=geom,series_id,estacion_nombre,fecha_emision,tendencia,timeseries,ultimo_valor,nivel_de_alerta,nivel_de_evacuacion&cql_filter=var_abrev%3D%27altura%27';

export const PREFECTURA_ALTURAS = 'https://contenidosweb.prefecturanaval.gob.ar/alturas/';

export const YACYRETA_RSS = 'https://eby.gov.py/feed/';

export const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

/** Ciudades ribereñas para clima (Open-Meteo) */
export const CIUDADES_CLIMA = [
  { id: 'corrientes', nombre: 'Corrientes', lat: -27.48, lon: -58.83 },
  { id: 'goya', nombre: 'Goya', lat: -29.14, lon: -59.26 },
  { id: 'reconquista', nombre: 'Reconquista', lat: -29.15, lon: -59.65 },
  { id: 'santa-fe', nombre: 'Santa Fe', lat: -31.63, lon: -60.7 },
  { id: 'parana', nombre: 'Paraná (ER)', lat: -31.73, lon: -60.53 },
  { id: 'rosario', nombre: 'Rosario', lat: -32.95, lon: -60.64 },
] as const;

export const FEED_SOURCES = [
  { medio: 'Uno Santa Fe', url: 'https://www.unosantafe.com.ar/rss/pages/home.xml', kind: 'rss' as const },
  { medio: 'Aire de Santa Fe', url: 'https://www.airedesantafe.com.ar/rss/pages/santa-fe.xml', kind: 'rss' as const },
  { medio: 'La Capital', url: 'https://www.lacapital.com.ar/rss/pages/home.xml', kind: 'rss' as const },
  { medio: 'El Litoral (SF)', url: 'https://www.ellitoral.com/sitemaps/sitemap_google_news.xml', kind: 'sitemap' as const },
  { medio: 'El Litoral (Corrientes)', url: 'https://www.ellitoral.com.ar/rss.xml', kind: 'rss' as const },
  { medio: 'Diario Época', url: 'https://www.diarioepoca.com/rss', kind: 'rss' as const },
  { medio: 'LT7', url: 'https://www.lt7noticias.com/rss', kind: 'rss' as const },
  { medio: 'Norte (Chaco)', url: 'https://www.diarionorte.com/rss', kind: 'rss' as const },
  { medio: 'Diario Chaco', url: 'https://www.diariochaco.com/rss', kind: 'rss' as const },
  { medio: 'Chaco Día por Día', url: 'https://www.chacodiapordia.com/feed/', kind: 'rss' as const },
  { medio: 'Elonce', url: 'https://www.elonce.com/sitemap-news.xml', kind: 'sitemap' as const },
  { medio: 'Análisis Digital', url: 'https://www.analisisdigital.com.ar/news-sitemap.xml', kind: 'sitemap' as const },
] as const;

export const FEED_KEYWORDS_RIO = [
  'parana',
  'paraná',
  'rio parana',
  'río paraná',
  'cuenca del parana',
];

export const FEED_KEYWORDS_EVENTO = [
  'crecida',
  'creciente',
  'inundacion',
  'inundación',
  'inundado',
  'inundados',
  'evacuados',
  'autoevacuados',
  'evacuacion',
  'evacuación',
  'altura',
  'nivel',
  'represa',
  'yacyreta',
  'yacyretá',
  'itaipu',
  'itaipú',
  'defensa civil',
];

export const OFFICIAL_LINKS = {
  ina: 'https://alerta.ina.gob.ar/pub/mapa',
  prefectura: 'https://contenidosweb.prefecturanaval.gob.ar/alturas/',
  defensaCivil: 'https://www.argentina.gob.ar/interior/defensa-civil',
};