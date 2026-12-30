-- Historial de alturas INA (append-only; dedupe por estación + instante de medición).
CREATE TABLE IF NOT EXISTS historial_alturas (
  series_id INTEGER NOT NULL,
  nombre TEXT NOT NULL,
  altura REAL NOT NULL,
  fecha_medicion TEXT NOT NULL,
  recibido_en TEXT NOT NULL,
  UNIQUE (series_id, fecha_medicion)
);

CREATE INDEX IF NOT EXISTS idx_historial_alturas_series_fecha
  ON historial_alturas (series_id, fecha_medicion);