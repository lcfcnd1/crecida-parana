# Crecida del Paraná

Sitio **público y mobile-first** (español de Argentina) para seguir la crecida del río Paraná. **No es una fuente oficial**: replica datos públicos del [INA](https://alerta.ina.gob.ar/pub/mapa), [Prefectura Naval](https://contenidosweb.prefecturanaval.gob.ar/alturas/) y agrega noticias locales vía RSS/sitemaps.

## Qué incluye el MVP

- Mapa MapLibre GL con estilo [OpenFreeMap](https://openfreemap.org/) (sin tiles directos de OSM).
- Puertos del Paraná (INA): altura, tendencia, alerta/evacuación, serie 7 días.
- Pronóstico semanal INA (bandas inferior/media/superior) cacheado en D1.
- Enlace oficial a alturas de [Prefectura Naval](https://contenidosweb.prefecturanaval.gob.ar/alturas/) (sin ingesta: el sitio devuelve 522 desde la red de Cloudflare).
- Clima ribereño ([Open-Meteo](https://open-meteo.com/en/terms), uso no comercial).
- Represas: RSS Yacyretá + enlace al PDF diario del INA.
- Overlay opcional VIIRS (NASA GIBS).
- Feed de noticias filtrado y deduplicado (sin texto completo ni fotos).

## Arquitectura

```
Fuentes externas → Cron Triggers (Worker) → D1
Usuario → Static Assets (Vite/React) + **un** `GET /api/snapshot` (Hono, 1 fila D1)
```

Un solo Worker (`crecida-parana`) sirve el frontend compilado. Los **Cron Triggers** ingestan fuentes y actualizan **fragmentos** en D1 (`snapshot_fragments`); cada corrida termina con un **ensamblado barato** del snapshot (`app_snapshot`, una fila). En `*.workers.dev` no hay caché de borde del Worker: el navegador usa `Cache-Control` (10 min) y `localStorage` como respaldo.

### Retención de noticias en D1

El cron de noticias poda filas con más de **21 días** y mantiene como máximo **450** notas (la poda corre ~1 de cada 6 corridas). El snapshot incluye hasta **40** titulares recientes.

### Crons configurados (`wrangler.jsonc`)

| Expresión        | Tarea |
|-----------------|--------|
| `0 * * * *`     | INA alturas (WFS filtrado Paraná) → fragmento `estaciones` + ensamblado snapshot |
| `15 * * * *`    | INA pronóstico + PDF diario INA → fragmentos pronóstico/represas + ensamblado |
| `30 * * * *`    | **Alterna** por hora: Open-Meteo (6 ciudades) **o** RSS Yacyretá → fragmento clima/represas + ensamblado |
| `5,25,45 * * * *` | Noticias (**2** medios por corrida, XML recortado) → fragmento `noticias` + ensamblado |

Respetá el límite de **10 ms de CPU** por invocación en producción (plan Free). El trabajo pesado se reparte entre corridas y el rebuild del snapshot ya no relee todas las tablas.

## Fuentes y términos

| Fuente | Uso | Términos |
|--------|-----|----------|
| INA WFS/API | Alturas, pronóstico | Datos públicos |
| Prefectura | Solo enlace en UI | Sitio público (sin cron) |
| Open-Meteo | Lluvia 3 días | Gratis solo **sin publicidad** en el sitio |
| Yacyretá RSS | Resumen diario | RSS público |
| Medios (RSS/sitemap) | Titular + bajada + link | Sindicación; no republicar nota completa |
| OpenFreeMap / NASA GIBS | Mapa e imagen satélite | Atribución; tiles según sus políticas |

No se usa Google News RSS ni X.

## Desarrollo local

```bash
npm ci
cp .dev.vars.example .dev.vars   # habilita /__scheduled solo en local
npm run db:migrate:local
npm run build
npm run worker:dev
```

En otra terminal (opcional, solo UI con proxy API):

```bash
npm run dev
```

Disparar crons a mano **solo con `wrangler dev` y `.dev.vars`** (en producción `/__scheduled` responde 404):

```bash
curl "http://127.0.0.1:8787/__scheduled?cron=0%20*%20*%20*%20*"
curl "http://127.0.0.1:8787/__scheduled?cron=5,25,45%20*%20*%20*%20*"
```

### Disparo manual en producción (medir CPU en Observability)

Tras cada deploy podés ejecutar **cada tarea de cron en su propia invocación** (mismo código que los Cron Triggers) sin esperar los horarios.

1. Configurá un secreto largo y aleatorio (solo una vez por entorno):

   ```bash
   npx wrangler secret put CRON_TRIGGER_TOKEN
   ```

2. Dispará las cuatro tareas en secuencia (el token va en la variable de entorno, **nunca** en la URL ni en logs):

   ```bash
   export CRON_TRIGGER_TOKEN='…'   # el mismo valor que cargaste con wrangler
   ./scripts/trigger-crons.sh https://crecida-parana.lcfcndw.workers.dev
   ```

   O una tarea suelta:

   ```bash
   curl -sS -X POST "https://…workers.dev/__cron/ina-alturas" \
     -H "Authorization: Bearer $CRON_TRIGGER_TOKEN" \
     -H "Accept: application/json"
   ```

| Ruta (`POST` solo) | Cron equivalente | Tarea |
| --- | --- | --- |
| `/__cron/ina-alturas` | `0 * * * *` | INA alturas |
| `/__cron/ina-pronostico` | `15 * * * *` | INA pronóstico + PDF |
| `/__cron/clima-represas` | `30 * * * *` | Open-Meteo + Yacyretá |
| `/__cron/noticias` | `5,25,45 * * * *` | noticias (rotación normal) |

Sin secreto configurado o con `Authorization` inválido: **404** (no revela el endpoint). `GET` con token válido: **405**. Misma tarea manual otra vez en menos de **60 s**: **429**.

En **Workers Observability** filtrá por ruta `/__cron/…` justo después del deploy; cada respuesta JSON incluye `task`, `ok` y el estado en `fuentes` (mensaje de `fuente_meta`).

Los crons automáticos siguen corriendo en los horarios de `wrangler.jsonc`.

## Migraciones y deploy

1. Crear base D1 (una vez):

   ```bash
   npx wrangler d1 create crecida-parana
   ```

   Copiá el `database_id` en `wrangler.jsonc`.

2. Aplicar migraciones:

   ```bash
   npm run db:migrate:local   # desarrollo
   npm run db:migrate:remote  # producción
   ```

3. Deploy:

   ```bash
   npm run deploy
   ```

4. Aplicar migraciones remotas (`0002`, `0003_app_snapshot`, `0004_snapshot_fragments`) con `npm run db:migrate:remote`.

Medir tamaño del snapshot local: `node scripts/measure-snapshot-size.mjs`.  
Medir CPU síncrono de cada tarea de cron (fixtures en `tests/fixtures/`): `npm run bench:cron-cpu`.

## Límites del free tier

Cifras de referencia ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)). **Static assets no cuentan** como requests del Worker.

| Límite Cloudflare (Free) | Uso estimado de este sitio | Margen / visitas |
| --- | --- | --- |
| **Worker requests** 100 000/día | ~**120** invocaciones de cron/día (`24+24+24+72`) + **1** `/api/snapshot` por visita activa (≈ cada 10 min con pestaña visible) | **~99 880** visitas/día si cada una hace 1 request API (sin contar assets) |
| **CPU** 10 ms por request/cron | **Antes (prod, todo junto):** `0 * * * *` ~**74 ms**, noticias ~**50 ms**, Prefectura ~**12 ms** (Observability). **Después (benchmark local, solo CPU síncrono sin red/D1):** INA alturas ~0,1 ms + ensamblado ~0,1 ms; pronóstico ~0,7 ms; clima+Yacyretá ~0,15 ms; noticias (2 feeds) ~3,2 ms — ver `npm run bench:cron-cpu` | Objetivo ≤ 6 ms por corrida en prod tras deploy |
| **Subrequests** 50/invocación | INA alturas: **1**; pronóstico: **1**; clima: **2** (Open-Meteo + Yacyretá); noticias: **2** RSS/sitemap | OK |
| **Cron Triggers** 5/cuenta | **4** configurados | 1 libre |
| **D1 filas leídas** 5 M/día | Visita: **1** fila (`app_snapshot`); cada cron lee fragmentos (~7 filas) + escribe datos auxiliares | **≫** margen |
| **D1 filas escritas** 100 000/día | Crons + upserts + fragmentos + 1 snapshot write/cron | Bajo cientos–miles/día |
| **D1 almacenamiento** 5 GB total | Snapshot **~25–35 KB** + tablas auxiliares \< 5 MB | Despreciable |

**Por visita típica (SPA cargada):** 0 requests Worker por JS/CSS (assets gratis); **1** request Worker al snapshot; **1** fila D1 leída. Mapa: tiles OpenFreeMap y NASA GIBS van **directo del navegador** al proveedor (no pasan por nuestro Worker).

### APIs externas (llamadas desde crons, no desde el usuario)

| API | Términos | Llamadas/día estimadas |
| --- | --- | --- |
| INA WFS alturas | Público | **24**/día |
| INA WFS pronóstico | Público | **24**/día |
| Open-Meteo | [No comercial](https://open-meteo.com/en/terms), sin ads en el sitio | **24**/día (1 request multi con 6 coordenadas) |
| Yacyretá RSS | RSS público | **24**/día |
| Medios RSS/sitemap (12 fuentes) | Sindicación | **~144** fetches (2 medios × 72 corridas/día), ~12 por medio en 6 lotes |
| OpenFreeMap | [ToS](https://openfreemap.org/tos/) | **0** desde Worker; tiles desde cliente |
| NASA GIBS | Atribución NASA | **0** desde Worker; tiles opcionales desde cliente |

## Tests y calidad

```bash
npm run typecheck
npm test
npm run bench:cron-cpu
npm run build
```

Los parsers tienen fixtures en `tests/fixtures/` capturados de fuentes reales.

## Licencia

Código del repositorio según el dueño del repo. Los datos pertenecen a sus respectivos organismos y medios; este proyecto solo los enlaza y resume.