import type { Noticia } from '../api';

export function NewsList({ noticias, loading, error }: { noticias: Noticia[]; loading: boolean; error: string | null }) {
  if (loading) return <div className="state-box">Cargando noticias…</div>;
  if (error) return <div className="state-box">No se pudieron cargar las noticias. {error}</div>;
  if (!noticias.length) return <div className="state-box">Todavía no hay notas filtradas sobre la crecida. Se actualizan cada ~20 minutos.</div>;

  return (
    <div>
      <p className="meta" style={{ padding: '0 0 8px' }}>
        Solo titular y bajada corta. Fuente: RSS y sitemaps de medios locales.
      </p>
      {noticias.map((n) => (
        <a key={n.id} className="list-item" href={n.url} target="_blank" rel="noopener noreferrer">
          <h3>{n.titulo}</h3>
          {n.bajada && <p>{n.bajada}</p>}
          <p className="meta">
            {n.medio}
            {n.publicado_en ? ` · ${n.publicado_en}` : ''}
          </p>
        </a>
      ))}
    </div>
  );
}