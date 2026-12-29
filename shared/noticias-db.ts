/** Días de retención: cubre ~3 semanas de crecida sin conservar años de filas. */
export const NOTICIAS_RETENTION_DAYS = 21;

/** Tope de filas: la UI pide como máximo 80; 450 deja margen sin scans grandes. */
export const NOTICIAS_MAX_ROWS = 450;

/** ISO 8601 lexicográfico para ORDER BY con índice. */
export function noticiaOrdenEn(publicadoEn: string | null | undefined, fallbackIso: string): string {
  if (publicadoEn) {
    const ms = Date.parse(publicadoEn);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  return fallbackIso;
}

export function noticiasCutoffIso(now: Date, retentionDays = NOTICIAS_RETENTION_DAYS): string {
  const cutoff = new Date(now);
  cutoff.setUTCDate(cutoff.getUTCDate() - retentionDays);
  return cutoff.toISOString();
}