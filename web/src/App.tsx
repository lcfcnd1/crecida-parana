import { useCallback, useEffect, useState } from 'react';
import type { AppSnapshotPayload } from '../../shared/snapshot';
import { pronosticoForEstacion } from './api';
import { IconInfo, IconMap, IconNews } from './components/Icons';
import { MapView } from './components/MapView';
import { NewsList } from './components/NewsList';
import { StationDetail } from './components/StationDetail';
import { useAppSnapshot } from './useAppSnapshot';

type Tab = 'mapa' | 'noticias' | 'info';

export function App() {
  const { loading, snapshot, banner, stale, kind } = useAppSnapshot();
  const [tab, setTab] = useState<Tab>('mapa');
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const estaciones = snapshot?.estaciones ?? [];

  useEffect(() => {
    if (estaciones.length && !estaciones.some((e) => e.properties.seriesId === selectedId)) {
      const corr = estaciones.find((f) => f.properties.nombre === 'Corrientes');
      setSelectedId(corr?.properties.seriesId ?? estaciones[0].properties.seriesId);
    }
  }, [estaciones, selectedId]);

  const onSelect = useCallback((id: number) => {
    setSelectedId(id);
    setSheetExpanded(true);
    setTab('mapa');
  }, []);

  const selected = estaciones.find((e) => e.properties.seriesId === selectedId) ?? null;
  const pronostico =
    snapshot && selected
      ? pronosticoForEstacion(
          snapshot.pronosticosPorSeriesId,
          snapshot.pronosticosPorNombre,
          selected.properties.seriesId,
          selected.properties.nombre,
        )
      : null;

  const navigate = (next: Tab) => {
    setTab(next);
    setSheetExpanded(next !== 'mapa');
  };

  const showMap = !loading || estaciones.length > 0;
  const fatal = !loading && !snapshot && (kind === 'quota' || kind === 'offline' || kind === 'error');

  const panelContent = () => {
    if (!snapshot && fatal) {
      return (
        <article className="card">
          <h2>Servicio limitado</h2>
          <p>{banner ?? 'No hay datos disponibles en este momento.'}</p>
          <p className="meta">
            Consultá el{' '}
            <a href="https://alerta.ina.gob.ar/pub/mapa" target="_blank" rel="noopener noreferrer">
              mapa oficial del INA
            </a>
            .
          </p>
        </article>
      );
    }
    if (tab === 'noticias') {
      return <NewsList noticias={snapshot?.noticias ?? []} loading={loading && !snapshot} error={null} />;
    }
    if (tab === 'info') return <InfoPanel snapshot={snapshot} loading={loading && !snapshot} />;
    return <StationDetail estacion={selected} pronostico={pronostico} />;
  };

  return (
    <div className="app-shell">
      <header className="top-app-bar">
        <div>
          <p className="eyebrow">MONITOREO DEL RÍO</p>
          <h1>Crecida del Paraná</h1>
        </div>
        <span className="source-badge">Datos INA</span>
      </header>
      <div className="workspace">
        <nav className="nav-rail" aria-label="Navegación principal">
          <NavBtn label="Mapa" current={tab === 'mapa'} onClick={() => navigate('mapa')}>
            <IconMap />
          </NavBtn>
          <NavBtn label="Noticias" current={tab === 'noticias'} onClick={() => navigate('noticias')}>
            <IconNews />
          </NavBtn>
          <NavBtn label="Info" current={tab === 'info'} onClick={() => navigate('info')}>
            <IconInfo />
          </NavBtn>
        </nav>

        <main className="map-region" aria-label="Mapa de estaciones">
          {banner && (
            <div className="quota-banner" role="status">
              {banner}
              {stale ? ' Los datos pueden estar desactualizados.' : ''}
            </div>
          )}
          {!showMap ? (
            <div className="state-box">Cargando mapa y estaciones…</div>
          ) : fatal && !estaciones.length ? (
            <div className="state-box">{banner}</div>
          ) : (
            <MapView estaciones={estaciones} selectedId={selectedId} onSelect={onSelect} />
          )}
          <div className="map-legend" aria-label="Niveles de las estaciones">
            <span className="legend-normal">Normal</span>
            <span className="legend-alerta">Alerta</span>
            <span className="legend-evacuacion">Evacuación</span>
            <span>Sin clasificación</span>
          </div>
        </main>
        <aside className="detail-panel" data-expanded={sheetExpanded} aria-label="Consulta de datos">
          <button
            type="button"
            className="sheet-handle"
            aria-expanded={sheetExpanded}
            aria-controls="panel-content"
            onClick={() => setSheetExpanded((v) => !v)}
          >
            <span className="drag-indicator" />
            {sheetExpanded
              ? 'Contraer'
              : tab === 'mapa'
                ? (selected?.properties.nombre ?? 'Ver estaciones')
                : tab === 'noticias'
                  ? 'Ver noticias'
                  : 'Ver información'}
            <span aria-hidden="true">{sheetExpanded ? '⌄' : '⌃'}</span>
          </button>
          <div id="panel-content" className="panel-content">
            {tab === 'mapa' && (
              <div className="station-picker">
                <label htmlFor="station-select">Consultar estación</label>
                <select
                  id="station-select"
                  value={selectedId ?? ''}
                  disabled={!estaciones.length}
                  onChange={(event) => onSelect(Number(event.target.value))}
                >
                  {!estaciones.length && (
                    <option value="">{loading ? 'Cargando estaciones…' : 'Sin estaciones disponibles'}</option>
                  )}
                  {[...estaciones]
                    .sort((a, b) => a.properties.nombre.localeCompare(b.properties.nombre, 'es'))
                    .map((e) => (
                      <option key={e.properties.seriesId} value={e.properties.seriesId}>
                        {e.properties.nombre}
                      </option>
                    ))}
                </select>
                <p className="meta">{estaciones.length} estaciones · Actualización cada 10 min</p>
              </div>
            )}
            {loading && !snapshot ? (
              <div className="state-box" role="status">
                Cargando datos del río…
              </div>
            ) : (
              panelContent()
            )}
          </div>
        </aside>
      </div>
      <footer className="official-notice">
        <span>
          <strong>Sitio no oficial.</strong> Antes de tomar decisiones, consultá las fuentes oficiales:
        </span>
        <div className="official-links">
          <a href="https://alerta.ina.gob.ar/pub/mapa" target="_blank" rel="noopener noreferrer">
            INA
          </a>
          <a href="https://contenidosweb.prefecturanaval.gob.ar/alturas/" target="_blank" rel="noopener noreferrer">
            Prefectura
          </a>
          <a href="https://www.argentina.gob.ar/interior/defensa-civil" target="_blank" rel="noopener noreferrer">
            Defensa Civil
          </a>
        </div>
      </footer>

      <nav className="nav-bar" aria-label="Navegación inferior">
        <NavBtn label="Mapa" current={tab === 'mapa'} onClick={() => navigate('mapa')}>
          <IconMap />
        </NavBtn>
        <NavBtn label="Noticias" current={tab === 'noticias'} onClick={() => navigate('noticias')}>
          <IconNews />
        </NavBtn>
        <NavBtn label="Info" current={tab === 'info'} onClick={() => navigate('info')}>
          <IconInfo />
        </NavBtn>
      </nav>
    </div>
  );
}

function NavBtn({
  children,
  label,
  current,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  current: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="nav-destination" aria-current={current ? 'page' : undefined} onClick={onClick}>
      <span className="nav-icon">{children}</span>
      {label}
    </button>
  );
}

function InfoPanel({ snapshot, loading }: { snapshot: AppSnapshotPayload | null; loading: boolean }) {
  return (
    <div>
      <article className="card">
        <h2>Aviso importante</h2>
        <p className="disclaimer" style={{ margin: 0 }}>
          {snapshot?.meta.aviso ??
            'Sitio no oficial. Consultá siempre las alertas del INA, Prefectura Naval y Defensa Civil antes de tomar decisiones.'}
        </p>
        <ul style={{ paddingLeft: 18, marginTop: 12 }}>
          <li>
            <a href="https://alerta.ina.gob.ar/pub/mapa" target="_blank" rel="noopener noreferrer">
              INA — mapa de alerta
            </a>
          </li>
          <li>
            <a href="https://contenidosweb.prefecturanaval.gob.ar/alturas/" target="_blank" rel="noopener noreferrer">
              Prefectura — alturas
            </a>
          </li>
          <li>
            <a href="https://www.argentina.gob.ar/interior/defensa-civil" target="_blank" rel="noopener noreferrer">
              Defensa Civil
            </a>
          </li>
        </ul>
      </article>
      {loading ? (
        <div className="state-box">Cargando…</div>
      ) : (
        <>
          <article className="card">
            <h2>Clima ribereño</h2>
            <p className="meta">Open-Meteo · uso no comercial · snapshot {snapshot?.generatedAt?.slice(0, 16)}</p>
            {snapshot?.clima.map((c) => (
              <p key={c.ciudadId}>
                <strong>{c.nombre}:</strong>{' '}
                {c.dias?.map((d) => `${d.fecha.slice(5)} ${d.lluviaMm}mm (${d.probMax}%)`).join(' · ')}
              </p>
            ))}
          </article>
          <article className="card">
            <h2>Represas</h2>
            {snapshot?.represas.map((r) => (
              <div key={r.id} style={{ marginBottom: 12 }}>
                <strong>{r.nombre}</strong> <span className="meta">({r.fuente})</span>
                <p>{r.titulo ?? r.resumen}</p>
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer">
                    Fuente original
                  </a>
                )}
                <p className="meta">Actualizado: {r.actualizadoEn}</p>
              </div>
            ))}
          </article>
          <article className="card">
            <h2>Última actualización por fuente</h2>
            {snapshot?.meta.fuentes.map((f) => (
              <p key={f.fuente} className="meta">
                {f.fuente}: {f.estado} — {f.actualizado_en}
                {f.mensaje ? ` (${f.mensaje})` : ''}
              </p>
            ))}
          </article>
        </>
      )}
    </div>
  );
}
