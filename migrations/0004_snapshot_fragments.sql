CREATE TABLE IF NOT EXISTS snapshot_fragments (
  fragment_key TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
);

INSERT OR IGNORE INTO snapshot_fragments (fragment_key, payload, actualizado_en) VALUES
  ('estaciones', '[]', '1970-01-01T00:00:00.000Z'),
  ('pronosticos_series', '{}', '1970-01-01T00:00:00.000Z'),
  ('pronosticos_nombre', '{}', '1970-01-01T00:00:00.000Z'),
  ('clima', '[]', '1970-01-01T00:00:00.000Z'),
  ('represas', '[]', '1970-01-01T00:00:00.000Z'),
  ('noticias', '[]', '1970-01-01T00:00:00.000Z'),
  ('meta_fuentes', '[]', '1970-01-01T00:00:00.000Z');