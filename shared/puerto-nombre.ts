/** Clave estable para cruzar alturas INA (seriesId) con pronóstico (otro seriesId). */
export function normalizePuertoNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();
}