# Crecida del Paraná

Sitio **público y mobile-first** (español de Argentina) para seguir la crecida del río Paraná. **No es una fuente oficial**: replica datos públicos del [INA](https://alerta.ina.gob.ar/pub/mapa), [Prefectura Naval](https://contenidosweb.prefecturanaval.gob.ar/alturas/) y agrega noticias locales vía RSS/sitemaps.

## Qué incluye el MVP

- Mapa MapLibre GL con estilo [OpenFreeMap](https://openfreemap.org/) (sin tiles directos de OSM).
- Puertos del Paraná (INA): altura, tendencia, alerta/evacuación, serie 7 días.
- Pronóstico semanal INA (bandas inferior/media/superior).
- Clima ribereño ([Open-Meteo](https://open-meteo.com/en/terms), uso no comercial).
- Represas: RSS Yacyretá + enlace al PDF diario del INA (fecha **Argentina**, no UTC).
- Overlay opcional VIIRS (NASA GIBS).
- Feed de noticias filtrado y deduplicado (sin texto completo ni fotos).

## Arquitectura

```
Fuentes externas → GitHub Actions (scripts/ingest) → POST /__ingest → D1 (`app_snapshot` + filas en `historial_alturas`)
Usuario → Static Assets (Vite/React) + GET /api/snapshot (JSON crudo, sin re-parse en el Worker)
```

El **Worker** solo sirve el frontend, devuelve el snapshot y acepta la ingesta autenticada. **No hay Cron Triggers** en Cloudflare: el parseo pesado (WFS, RSS, HTML) corre en **GitHub Actions** cada **15 minutos** (`.github/workflows/ingest.yml`). El snapshot v2 compacto apunta a **≤ ~40 KB**.

### Noticias

La Action hace `GET /api/snapshot`, fusiona noticias nuevas con el historial, deduplica, poda (**21 días** / **450** ítems en memoria) y envía hasta **40** titulares en el snapshot.

### Rutas internas del Worker

| Ruta | Uso |
| --- | --- |
| `GET /api/snapshot` | Lectura pública del snapshot (CPU bajo) |
| `GET /api/historial?estacion=<seriesId>&dias=<n>` | Historial INA (máx. 30 días; cache 10 min) |
| `POST /__ingest` | Solo GitHub Actions (`Authorization: Bearer INGEST_TOKEN`) |
| `/__cron`, `/__scheduled` | **404** (eliminados; respaldo manual = *workflow_dispatch*) |

## Fuentes y términos

| Fuente | Uso | Términos |
|--------|-----|----------|
| INA WFS/API | Alturas, pronóstico | Datos públicos |
| Open-Meteo | Lluvia 3 días | Gratis solo **sin publicidad** en el sitio |
| Yacyretá RSS | Resumen diario | RSS público |
| Medios (RSS/sitemap) | Titular + bajada + link | Sindicación; no republicar nota completa |
| OpenFreeMap / NASA GIBS | Mapa e imagen satélite | Atribución; tiles según sus políticas |

No se usa Google News RSS ni X.

## Desarrollo local

```bash
npm ci
npm run db:migrate:local
npm run build
npm run worker:dev
```

UI (opcional):

```bash
npm run dev
```

Ingesta local (requiere secrets en el entorno):

```bash
export WORKER_URL=http://127.0.0.1:8787
export INGEST_TOKEN=…   # mismo valor que en .dev.vars para el Worker local
npm run ingest:dry        # solo arma snapshot, no POST
npm run ingest
```

## Configuración después del deploy

### 1. Secret en Cloudflare Worker

```bash
npx wrangler secret put INGEST_TOKEN
```

Valor: string largo aleatorio (mismo que en GitHub).

### 2. Secrets en GitHub (Settings → Secrets and variables → Actions)

| Secret | Valor |
| --- | --- |
| `INGEST_TOKEN` | Igual que en Cloudflare |
| `WORKER_URL` | `https://crecida-parana.lcfcndw.workers.dev` (sin barra final) |

### 3. Disparar la ingesta a mano

En GitHub: **Actions → Ingest snapshot → Run workflow** (input `sources`: `all` o lista coma-separada: `ina-alturas`, `ina-pronostico`, `clima`, `yacyreta`, `represas-pdf`, `noticias`).

### 4. GitHub Actions: limitaciones del schedule

- El cron `*/15 * * * *` puede **atrasarse** varios minutos (carga en GitHub).
- En repos **públicos** sin actividad, GitHub **desactiva workflows programados tras ~60 días**; reactivás con un push, un merge o un *workflow_dispatch* manual ([documentación](https://docs.github.com/en/actions/using-workflows/disabling-and-enabling-a-workflow)).
- Los minutos del plan Free suelen alcanzar para ~96 corridas/día de este job (varios minutos máx. si las APIs van lentas).

### Prefectura Naval

Los datos tabulares de [Prefectura](https://contenidosweb.prefecturanaval.gob.ar/alturas/) **no se ingestan** por ahora: el servidor bloquea IPs de Cloudflare y del runner de GitHub (timeout TCP en el puerto 443). En el sitio queda el **enlace oficial** en el aviso no oficial; reincorporar datos cuando haya una vía de acceso no bloqueada.

### Historial de alturas INA

Migración `0005_historial_alturas.sql`. La Action envía `{ "snapshot": "<json>", "alturas": [...] }` (array chico con `seriesId`, `nombre`, `altura`, `fechaMedicion` del WFS) para que el Worker **no** parsee el snapshot completo: guarda el JSON crudo en `app_snapshot` e inserta lecturas en batch con `INSERT OR IGNORE` (`UNIQUE(series_id, fecha_medicion)`). Corridas repetidas con la misma medición INA no duplican filas.

## Migraciones y deploy

1. Crear base D1 (una vez) y copiar `database_id` en `wrangler.jsonc` (no commitear IDs ajenos al entorno).
2. `npm run db:migrate:remote`
3. `npm run deploy`
4. Configurar secrets (arriba) y ejecutar el workflow de ingesta una vez.

Medir tamaño local del snapshot armado: `npm run ingest:dry` (imprime bytes).  
Benchmark síncrono de parseo (fixtures): `npm run bench:cron-cpu`.

## Límites del free tier

| Límite | Uso estimado |
| --- | --- |
| **Worker requests** 100k/día | ~**96** `POST /__ingest`/día + **1** `GET /api/snapshot` por visita activa (~cada 10 min) |
| **CPU Worker** 10 ms/invocación | Ingesta: validación barata + 1× `INSERT` (~**&lt;3 ms** medido en `/api/snapshot` **~1–4 ms** post v2). Sin crons en el Worker. |
| **D1 escrituras** | 1 fila `app_snapshot` por ingesta + hasta ~10 filas `historial_alturas` con `INSERT OR IGNORE` (solo lecturas nuevas por `fecha_medicion`; típico ≪1000/día frente al límite **100k**) |
| **D1 almacenamiento historial** | ~10 estaciones × ~4 lecturas/día reales ≈ 1200 filas/mes → del orden de **1 MB/mes** |
| **GitHub Actions** | Público: **2000 min/mes**; job ~2–8 min según APIs → ~96×/día suele entrar con holgura |
| **Cron Triggers CF** | **0** (ingesta en GitHub) |

### APIs externas (desde GitHub Actions, ~96 corridas/día si schedule al pie)

| API | Llamadas/día (aprox.) |
| --- | ---: |
| INA WFS alturas | 96 |
| INA WFS pronóstico | 96 |
| Open-Meteo multi (6 ciudades) | 96 |
| Yacyretá RSS | 96 |
| Medios (12 fuentes) | 96 × 12 = **1152** |
| Worker `GET /api/snapshot` (merge noticias) | 96 |

## Tests y calidad

```bash
npm run typecheck
npm test
npm run build
```

Fixtures en `tests/fixtures/`. Tests de `/__ingest`, armado de snapshot, merge de noticias y fecha del PDF en zona Argentina.

## Licencia

Código del repositorio según el dueño del repo. Los datos pertenecen a sus respectivos organismos y medios; este proyecto solo los enlaza y resume.