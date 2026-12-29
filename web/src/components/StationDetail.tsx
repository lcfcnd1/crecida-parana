import type { EstacionFeature } from '../api';

function parseSeries(json?: string): number[] {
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

export function StationDetail({ estacion }: { estacion: EstacionFeature | null }) {
  if (!estacion) {
    return (
      <div className="state-box">
        <p>Elegí un puerto en el mapa para ver altura, niveles de alerta y serie reciente.</p>
        <p className="meta">Fuente: INA · alerta.ina.gob.ar</p>
      </div>
    );
  }
  const p = estacion.properties;
  const serie = parseSeries(p.timeseriesJson);
  const min = Math.min(...serie, p.valor ?? 0);
  const max = Math.max(...serie, p.valor ?? 0);
  const span = Math.max(max - min, 0.15);

  return (
    <article className="card">
      <h2>{p.nombre}</h2>
      <div className="chip-row">
        <span className={`chip ${p.nivel}`}>{p.nivel === 'evacuacion' ? 'Evacuación' : p.nivel === 'alerta' ? 'Alerta' : 'Estado'}</span>
        <span className="chip">{tendenciaLabel(p.tendencia)}</span>
      </div>
      <p>
        <strong>{p.valor?.toFixed(2)} m</strong> — lectura INA {p.fechaFormat ?? ''}
      </p>
      <p className="meta">
        Alerta: {p.alerta ?? '—'} m · Evacuación: {p.evacuacion ?? '—'} m
      </p>
      {serie.length > 0 && (
        <>
          <p className="meta">Últimos 7 días (INA)</p>
          <div className="chart-bars" aria-hidden>
            {serie.map((v, i) => (
              <span key={i} style={{ height: `${((v - min) / span) * 100}%` }} title={`${v} m`} />
            ))}
          </div>
        </>
      )}
      <p className="meta">Actualizado: {p.actualizadoEn ?? 'sin datos'}</p>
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