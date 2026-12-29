-- Estaciones y lecturas INA (WFS ultimas_alturas_reporte)
CREATE TABLE IF NOT EXISTS estaciones_ina (
  series_id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  rio TEXT NOT NULL,
  lon REAL NOT NULL,
  lat REAL NOT NULL,
  alerta REAL,
  evacuacion REAL,
  secciones_url TEXT,
  actualizado_en TEXT
);

CREATE TABLE IF NOT EXISTS lecturas_ina (
  series_id INTEGER PRIMARY KEY,
  valor REAL NOT NULL,
  tendencia TEXT,
  aviso TEXT,
  status_text TEXT,
  fecha TEXT,
  fecha_format TEXT,
  timeseries_json TEXT,
  raw_json TEXT,
  actualizado_en TEXT NOT NULL,
  FOREIGN KEY (series_id) REFERENCES estaciones_ina(series_id)
);

CREATE INDEX IF NOT EXISTS idx_estaciones_ina_rio ON estaciones_ina(rio);

-- Pronóstico semanal INA
CREATE TABLE IF NOT EXISTS pronosticos_ina (
  series_id INTEGER PRIMARY KEY,
  estacion_nombre TEXT NOT NULL,
  lon REAL NOT NULL,
  lat REAL NOT NULL,
  fecha_emision TEXT,
  tendencia TEXT,
  timeseries_json TEXT,
  ultimo_valor REAL,
  alerta REAL,
  evacuacion REAL,
  actualizado_en TEXT NOT NULL
);

-- Prefectura (complemento)
CREATE TABLE IF NOT EXISTS estaciones_prefectura (
  id_externo TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  rio TEXT,
  lon REAL,
  lat REAL,
  actualizado_en TEXT
);

CREATE TABLE IF NOT EXISTS lecturas_prefectura (
  id_externo TEXT PRIMARY KEY,
  ultimo REAL,
  variacion TEXT,
  estado TEXT,
  alerta REAL,
  evacuacion REAL,
  fecha_lectura TEXT,
  actualizado_en TEXT NOT NULL
);

-- Clima ribereño (Open-Meteo)
CREATE TABLE IF NOT EXISTS clima_ciudad (
  ciudad_id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  payload_json TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

-- Represas / resúmenes
CREATE TABLE IF NOT EXISTS represas (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  fuente TEXT NOT NULL,
  titulo TEXT,
  resumen TEXT,
  url TEXT,
  datos_json TEXT,
  actualizado_en TEXT NOT NULL
);

-- Metadatos por fuente
CREATE TABLE IF NOT EXISTS fuente_meta (
  fuente TEXT PRIMARY KEY,
  estado TEXT NOT NULL DEFAULT 'ok',
  mensaje TEXT,
  actualizado_en TEXT NOT NULL
);

-- Noticias
CREATE TABLE IF NOT EXISTS noticias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT UNIQUE,
  titulo TEXT NOT NULL,
  titulo_norm TEXT NOT NULL,
  bajada TEXT,
  medio TEXT NOT NULL,
  publicado_en TEXT,
  localidad TEXT,
  creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_noticias_fecha ON noticias(publicado_en DESC);

-- Rotación de feeds (KV alternativa liviana en D1)
CREATE TABLE IF NOT EXISTS cron_state (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

INSERT OR IGNORE INTO cron_state (clave, valor) VALUES ('feed_batch', '0');