ALTER TABLE noticias ADD COLUMN orden_en TEXT;

UPDATE noticias
SET orden_en = COALESCE(
  NULLIF(publicado_en, ''),
  creado_en,
  CURRENT_TIMESTAMP
)
WHERE orden_en IS NULL OR orden_en = '';

DROP INDEX IF EXISTS idx_noticias_fecha;

CREATE INDEX IF NOT EXISTS idx_noticias_orden_en ON noticias(orden_en DESC);