const AR_TZ = 'America/Argentina/Buenos_Aires';

/** Fecha calendario YYYY-MM-DD en Argentina (UTC-3, sin DST). */
export function argentinaDateYmd(instant: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: AR_TZ }).format(instant);
}

export function inaReporteDiarioPdfUrl(instant: Date = new Date()): string {
  const fecha = argentinaDateYmd(instant);
  return `https://alerta.ina.gob.ar/a5/diario/pdf/reporte_diario_${fecha}.pdf`;
}