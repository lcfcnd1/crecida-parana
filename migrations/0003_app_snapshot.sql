CREATE TABLE IF NOT EXISTS app_snapshot (
  id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  actualizado_en TEXT NOT NULL,
  bytes INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO app_snapshot (id, payload_json, actualizado_en, bytes)
VALUES ('public', '{"version":1,"generatedAt":"1970-01-01T00:00:00.000Z","meta":{"noOficial":true,"aviso":"","enlacesOficiales":{},"fuentes":[]},"estaciones":[],"pronosticosPorSeriesId":{},"pronosticosPorNombre":{},"prefectura":[],"clima":[],"represas":[],"noticias":[]}', '1970-01-01T00:00:00.000Z', 0);