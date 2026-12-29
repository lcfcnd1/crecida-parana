import { useCallback, useEffect, useState } from 'react';
import type { EstacionFeature, MetaResponse, Noticia } from './api';
import {
  fetchClima,
  fetchEstacionDetalle,
  fetchEstaciones,
  fetchMeta,
  fetchNoticias,
  fetchRepresas,
  type PronosticoIna,
} from './api';
import { IconInfo, IconLayers, IconMap, IconNews } from './components/Icons';
import { MapView } from './components/MapView';
import { NewsList } from './components/NewsList';
import { StationDetail } from './components/StationDetail';

type Tab = 'mapa' | 'noticias' | 'info';

export function App() {
  const [tab, setTab] = useState<Tab>('mapa');
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [estaciones, setEstaciones] = useState<EstacionFeature[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [noticias, setNoticias] = useState<Noticia[]>([]);
  const [clima, setClima] = useState<unknown[]>([]);
  const [represas, setRepresas] = useState<unknown[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [newsLoading, setNewsLoading] = useState(false);
  const [satelliteOn, setSatelliteOn] = useState(false);
  const [pronostico, setPronostico] = useState<PronosticoIna | null>(null);

  const onSelect = useCallback((id: number) => {
    setSelectedId(id);
    setSheetExpanded(true);
    setTab('mapa');
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [m, e] = await Promise.all([fetchMeta(), fetchEstaciones()]);
        setMeta(m);
        setEstaciones(e.features ?? []);
        const corr = e.features?.find((f) => f.properties.nombre === 'Corrientes');
        if (corr) setSelectedId(corr.properties.seriesId);
      } catch {
        setLoadError('No se pudieron cargar los datos del servidor.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (tab !== 'noticias' && tab !== 'info') return;
    (async () => {
      setNewsLoading(true);
      try {
        const [n, c, r] = await Promise.all([fetchNoticias(), fetchClima(), fetchRepresas()]);
        setNoticias(n.noticias);
        setClima((c as { ciudades: unknown[] }).ciudades ?? []);
        setRepresas((r as { represas: unknown[] }).represas ?? []);
        setNewsError(null);
      } catch {
        setNewsError('Error de red');
      } finally {
        setNewsLoading(false);
      }
    })();
  }, [tab]);

  const selected = estaciones.find((e) => e.properties.seriesId === selectedId) ?? null;

  useEffect(() => {
    if (selectedId == null) {
      setPronostico(null);
      return;
    }
    fetchEstacionDetalle(selectedId)
      .then((d) => setPronostico(d.pronostico))
      .catch(() => setPronostico(null));
  }, [selectedId]);

  const panelContent = () => {
    if (tab === 'noticias') return <NewsList noticias={noticias} loading={newsLoading} error={newsError} />;
    if (tab === 'info') return <InfoPanel meta={meta} clima={clima} represas={represas} loading={newsLoading} />;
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
          {meta && (
            <span className="meta" title={meta.aviso}>
              No oficial · INA/PNA
            </span>
          )}
        </header>
        {loading ? (
          <div className="state-box">Cargando mapa y estaciones…</div>
        ) : loadError ? (
          <div className="state-box">{loadError}</div>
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

function InfoPanel({
  meta,
  clima,
  represas,
  loading,
}: {
  meta: MetaResponse | null;
  clima: unknown[];
  represas: unknown[];
  loading: boolean;
}) {
  return (
    <div>
      <article className="card">
        <h2>Aviso importante</h2>
        <p className="disclaimer" style={{ margin: 0 }}>
          {meta?.aviso ??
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
            <p className="meta">Open-Meteo · uso no comercial · sin publicidad en este sitio</p>
            {(clima as { nombre: string; dias: { fecha: string; lluviaMm: number; probMax: number }[] }[]).map((c) => (
              <p key={c.nombre}>
                <strong>{c.nombre}:</strong>{' '}
                {c.dias?.map((d) => `${d.fecha.slice(5)} ${d.lluviaMm}mm (${d.probMax}%)`).join(' · ')}
              </p>
            ))}
          </article>
          <article className="card">
            <h2>Represas</h2>
            {(represas as { nombre: string; titulo?: string; resumen?: string; url?: string; fuente: string; actualizado_en: string }[]).map(
              (r) => (
                <div key={r.nombre} style={{ marginBottom: 12 }}>
                  <strong>{r.nombre}</strong> <span className="meta">({r.fuente})</span>
                  <p>{r.titulo ?? r.resumen}</p>
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noopener noreferrer">
                      Fuente original
                    </a>
                  )}
                  <p className="meta">Actualizado: {r.actualizado_en}</p>
                </div>
              ),
            )}
          </article>
          <article className="card">
            <h2>Última actualización por fuente</h2>
            {meta?.fuentes?.map((f) => (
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