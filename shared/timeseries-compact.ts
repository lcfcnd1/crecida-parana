/** Serie de altura INA: solo valores numéricos (típicamente 7 días). */
export function compactAlturaSerie(timeseriesJson: string): number[] {
  try {
    const raw = JSON.parse(timeseriesJson) as [string, string][];
    if (!Array.isArray(raw)) return [];
    return raw.map(([, v]) => Number(v)).filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
}

/** Banda diaria pronóstico: [fecha ISO día, inferior, medio, superior] */
export type PronoBandCompact = [string, number, number, number];

/**
 * Reduce el timeseries crudo del INA (triplets fecha/valor/banda, a veces enorme)
 * a ~7 filas que usa la UI.
 */
export function compactPronoTimeseries(timeseriesJson: string, maxDays = 8): string {
  if (!timeseriesJson || timeseriesJson === '[]') return '[]';
  if (isCompactPronoTimeseries(timeseriesJson)) return timeseriesJson;
  try {
    const raw = JSON.parse(timeseriesJson) as [string, string, string][];
    if (!Array.isArray(raw) || raw.length === 0) return '[]';
    const byDate = new Map<string, { inferior?: number; medio?: number; superior?: number }>();
    for (const [fecha, valor, banda] of raw) {
      if (!fecha || !banda) continue;
      const day = fecha.slice(0, 10);
      const v = Number(valor);
      if (!Number.isFinite(v)) continue;
      const entry = byDate.get(day) ?? {};
      if (banda === 'inferior') entry.inferior = v;
      else if (banda === 'medio') entry.medio = v;
      else if (banda === 'superior') entry.superior = v;
      byDate.set(day, entry);
    }
    const bands: PronoBandCompact[] = [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(0, maxDays)
      .map(([day, e]) => {
        const inf = e.inferior ?? e.medio ?? e.superior ?? 0;
        const med = e.medio ?? e.inferior ?? e.superior ?? inf;
        const sup = e.superior ?? e.medio ?? e.inferior ?? med;
        return [day, inf, med, sup];
      });
    return JSON.stringify(bands);
  } catch {
    return '[]';
  }
}

/** ¿El string ya está en formato compacto de bandas? */
export function isCompactPronoTimeseries(json: string): boolean {
  try {
    const raw = JSON.parse(json);
    return (
      Array.isArray(raw) &&
      raw.length > 0 &&
      Array.isArray(raw[0]) &&
      raw[0].length === 4 &&
      typeof raw[0][0] === 'string'
    );
  } catch {
    return false;
  }
}