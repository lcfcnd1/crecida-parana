import type { EstacionFeature, PronosticoIna } from '../api';

function parseSeries(json?: string, serie?: number[]): number[] {
  if (serie?.length) return serie;
  if (!json) return [];
  try {
    const arr = JSON.parse(json) as [string, string][];
    return arr.map(([, v]) => Number(v)).filter((n) => Number.isFinite(n));
  } catch {
    return [];
  }
}

function tendenciaLabel(t?: string): string {
  if (!t) return '—';
  if (t === 'crece') return 'En ascenso';
  if (t === 'baja') return 'En descenso';
  return t;
}

function parsePronoBands(json?: string): { fecha: string; inferior: number; medio: number; superior: number }[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0 && Array.isArray(parsed[0]) && parsed[0].length === 4) {
      return (parsed as [string, number, number, number][]).map(([fecha, inferior, medio, superior]) => ({
        fecha,
        inferior,
        medio,
        superior,
      }));
    }
    const raw = parsed as [string, string, string][];
    const byDate = new Map<string, { inferior?: number; medio?: number; superior?: number }>();
    for (const [fecha, valor, banda] of raw) {
      const day = fecha.slice(0, 10);
      const entry = byDate.get(day) ?? {};
      const v = Number(valor);
      if (banda === 'inferior') entry.inferior = v;
      if (banda === 'medio') entry.medio = v;
      if (banda === 'superior') entry.superior = v;
      byDate.set(day, entry);
    }
    return [...byDate.entries()]
      .map(([fecha, b]) => ({
        fecha,
        inferior: b.inferior ?? 0,
        medio: b.medio ?? 0,
        superior: b.superior ?? 0,
      }))
      .filter((b) => b.medio > 0)
      .slice(-4);
  } catch {
    return [];
  }
}

export function StationDetail({
  estacion,
  pronostico,
}: {
  estacion: EstacionFeature | null;
  pronostico?: PronosticoIna | null;
}) {
  if (!estacion) {
    return (
      <div className="state-box">
        <p>Elegí un puerto en el mapa para ver altura, niveles de alerta y serie reciente.</p>
        <p className="meta">Fuente: INA · alerta.ina.gob.ar</p>
      </div>
    );
  }
  const p = estacion.properties;
  const serie = parseSeries(p.timeseriesJson, p.serie);
  const min = Math.min(...serie, p.valor ?? 0);
  const max = Math.max(...serie, p.valor ?? 0);
  const span = Math.max(max - min, 0.15);

  return (
    <article className="card">
      <h2>{p.nombre}</h2>
      <div className="chip-row">
        <span className={`chip ${p.nivel}`}>
          {p.nivel === 'evacuacion'
            ? 'Evacuación'
            : p.nivel === 'alerta'
              ? 'Alerta'
              : p.nivel === 'normal'
                ? 'Normal'
                : 'Sin clasificación'}
        </span>
        <span className="chip">{tendenciaLabel(p.tendencia)}</span>
      </div>
      <p className="water-level">
        {Number.isFinite(p.valor) ? p.valor.toFixed(2) : '—'} <span>m</span>
      </p>
      <p className="meta">Lectura INA · {p.fechaFormat ?? 'Fecha no disponible'}</p>
      <p className="meta">
        Alerta: {p.alerta ?? '—'} m · Evacuación: {p.evacuacion ?? '—'} m
      </p>
      {serie.length > 0 && (
        <>
          <p className="meta">Últimos 7 días (INA)</p>
          <div
            className="chart-bars"
            role="img"
            aria-label={`Alturas recientes en metros, de la más antigua a la más reciente: ${serie.join(', ')}`}
          >
            {serie.map((v, i) => (
              <span key={i} style={{ height: `${((v - min) / span) * 100}%` }} title={`${v} m`} />
            ))}
          </div>
        </>
      )}
      <p className="meta">Actualizado: {p.actualizadoEn ?? 'sin datos'}</p>
      {pronostico && (
        <>
          <h3
            style={{
              margin: '12px 0 4px',
              font: 'var(--md-sys-typescale-title-medium)',
            }}
          >
            Pronóstico semanal (INA)
          </h3>
          <p className="meta">
            Emisión: {(pronostico.fecha_emision ?? undefined)?.slice(0, 10) ?? '—'} · bandas inferior / media / superior
            (m)
          </p>
          <ul style={{ paddingLeft: 18, margin: 0 }}>
            {parsePronoBands(pronostico.timeseries_json ?? undefined).map((b) => (
              <li key={b.fecha}>
                {b.fecha}: {b.inferior.toFixed(2)} – {b.medio.toFixed(2)} – {b.superior.toFixed(2)}
              </li>
            ))}
          </ul>
        </>
      )}
      {p.seccionesUrl && (
        <p>
          <a href={p.seccionesUrl} target="_blank" rel="noopener noreferrer">
            Ver en el portal del INA
          </a>
        </p>
      )}
    </article>
  );
}
