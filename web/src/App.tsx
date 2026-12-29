import { useCallback, useEffect, useState } from 'react';
import type { AppSnapshotPayload } from '../../shared/snapshot';
import { pronosticoForEstacion } from './api';
import { IconInfo, IconLayers, IconMap, IconNews } from './components/Icons';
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
  const [satelliteOn, setSatelliteOn] = useState(false);

  const estaciones = snapshot?.estaciones ?? [];

  useEffect(() => {
    if (selectedId == null && estaciones.length) {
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
      <nav className="nav-rail" aria-label="Navegación principal">
        <NavBtn label="Mapa" current={tab === 'mapa'} onClick={() => setTab('mapa')}>
          <IconMap />
        </NavBtn>
        <NavBtn label="Noticias" current={tab === 'noticias'} onClick={() => setTab('noticias')}>
          <IconNews />
        </NavBtn>
        <NavBtn label="Info" current={tab === 'info'} onClick={() => setTab('info')}>
          <IconInfo />
        </NavBtn>
      </nav>

      <div className="map-region">
        <header className="top-app-bar">
          <h1>Crecida del Paraná</h1>
          {snapshot && (
            <span className="meta" title={snapshot.meta.aviso}>
              No oficial · INA/PNA
            </span>
          )}
        </header>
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
          <MapView estaciones={estaciones} selectedId={selectedId} onSelect={onSelect} satelliteOn={satelliteOn} />
        )}
        <div className="fab-layer">
          <button
            type="button"
            className="btn-filled"
            aria-pressed={satelliteOn}
            onClick={() => setSatelliteOn((v) => !v)}
          >
            <IconLayers /> {satelliteOn ? 'Ocultar satélite' : 'VIIRS NASA'}
          </button>
        </div>
        <div className="bottom-sheet" data-expanded={sheetExpanded || tab !== 'mapa'}>
          <button
            type="button"
            className="sheet-handle"
            aria-label={sheetExpanded ? 'Contraer panel' : 'Expandir panel'}
            onClick={() => setSheetExpanded((v) => !v)}
          />
          <div className="sheet-content">{panelContent()}</div>
        </div>
      </div>

      <aside className="side-panel" aria-label="Detalle">
        <div style={{ padding: 16, overflowY: 'auto', flex: 1 }}>{panelContent()}</div>
      </aside>

      <nav className="nav-bar" aria-label="Navegación inferior">
        <NavBtn label="Mapa" current={tab === 'mapa'} onClick={() => setTab('mapa')}>
          <IconMap />
        </NavBtn>
        <NavBtn label="Noticias" current={tab === 'noticias'} onClick={() => setTab('noticias')}>
          <IconNews />
        </NavBtn>
        <NavBtn label="Info" current={tab === 'info'} onClick={() => setTab('info')}>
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
      {children}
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