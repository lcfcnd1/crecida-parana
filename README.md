# Crecida del Paraná

Sitio **público y mobile-first** (español de Argentina) para seguir la crecida del río Paraná. **No es una fuente oficial**: replica datos públicos del [INA](https://alerta.ina.gob.ar/pub/mapa), [Prefectura Naval](https://contenidosweb.prefecturanaval.gob.ar/alturas/) y agrega noticias locales vía RSS/sitemaps.

## Qué incluye el MVP

- Mapa MapLibre GL con estilo [OpenFreeMap](https://openfreemap.org/) (sin tiles directos de OSM).
- Puertos del Paraná (INA): altura, tendencia, alerta/evacuación, serie 7 días.
- Pronóstico semanal INA (bandas inferior/media/superior) cacheado en D1.
- Complemento Prefectura (~90 estaciones cuando responde).
- Clima ribereño ([Open-Meteo](https://open-meteo.com/en/terms), uso no comercial).
- Represas: RSS Yacyretá + enlace al PDF diario del INA.
- Overlay opcional VIIRS (NASA GIBS).
- Feed de noticias filtrado y deduplicado (sin texto completo ni fotos).

## Arquitectura

```
Fuentes externas → Cron Triggers (Worker) → D1
Usuario → Static Assets (Vite/React) + **un** `GET /api/snapshot` (Hono, 1 fila D1)
```

Un solo Worker (`crecida-parana`) sirve el frontend compilado. Los **Cron Triggers** ingestan fuentes y reconstruyen un **snapshot JSON** en D1 (`app_snapshot`). En `*.workers.dev` no hay caché de borde del Worker: el navegador usa `Cache-Control` (10 min) y `localStorage` como respaldo.

### Retención de noticias en D1

El cron de noticias poda filas con más de **21 días** y mantiene como máximo **450** notas. El snapshot incluye hasta **40** titulares recientes.

### Crons configurados (`wrangler.jsonc`)

| Expresión        | Tarea |
|-----------------|--------|
| `0 * * * *`     | INA (alturas + pronóstico), Open-Meteo, Yacyretá, enlace PDF INA |
| `15,45 * * * *` | Prefectura (HTML) |
| `5,25,45 * * * *` | Noticias (3 medios por corrida, rotación) |
| `10 6 * * *`    | Refresco diario INA |

Respetá el límite de **10 ms de CPU** por invocación: pocas fuentes por corrida, parseo liviano, escritura en D1.

## Fuentes y términos

| Fuente | Uso | Términos |
|--------|-----|----------|
| INA WFS/API | Alturas, pronóstico | Datos públicos |
| Prefectura | Tabla HTML | Sitio público; scraping complementario |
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

### Primera carga de datos tras el deploy (sin endpoint público)

En producción los crons corren solos (`0 * * * *` INA/clima, `5,25,45` noticias, etc.). Opciones si no querés esperar al próximo disparo:

1. **Dashboard de Cloudflare** → Workers → `crecida-parana` → *Triggers* → ejecutar el cron deseado (“Test trigger” / ejecución manual según la UI actual).
2. **Desde tu máquina contra la base remota** (sin exponer un HTTP público): `npx wrangler dev --remote` con `.dev.vars`, y los mismos `curl` de arriba a `127.0.0.1` (solo afecta tu sesión de dev remota, no abre `/__scheduled` en `*.workers.dev`).
3. **Esperar** al siguiente minuto configurado en `wrangler.jsonc` (máx. ~1 h para INA).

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

4. Aplicar migraciones remotas (`0002`, `0003_app_snapshot`) con `npm run db:migrate:remote`.

Medir tamaño del snapshot local: `node scripts/measure-snapshot-size.mjs`.

## Límites del free tier

Cifras de referencia ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)). **Static assets no cuentan** como requests del Worker.

| Límite Cloudflare (Free) | Uso estimado de este sitio | Margen / visitas |
| --- | --- | --- |
| **Worker requests** 100 000/día | ~**145** invocaciones de cron/día (`24+48+72+1`) + **1** `/api/snapshot` por visita activa (≈ cada 10 min con pestaña visible) | **~99 850** visitas/día si cada una hace 1 request API (sin contar assets) |
| **CPU** 10 ms por request/cron | Cron horario: parse INA+clima ~**5–8 ms** CPU (medido/estimado: stringify snapshot ~0,05 ms, parse INA ~1–2 ms); crons livianos noticias/prefectura ~**2–4 ms** + rebuild snapshot | Holgura si no se agrupan más fuentes por corrida |
| **Subrequests** 50/invocación | Cron horario: ~**9** fetch (2 INA + 6 Open-Meteo + 1 Yacyretá); noticias: **3** RSS/sitemap | OK |
| **Cron Triggers** 5/cuenta | **4** configurados | 1 libre |
| **D1 filas leídas** 5 M/día | Visita: **1** fila (`app_snapshot`); crons rebuild ~**~180** filas × **~145** rebuilds ≈ **26 000**/día | **≫** margen |
| **D1 filas escritas** 100 000/día | Crons + upserts + 1 snapshot write/cron | Bajo cientos–miles/día |
| **D1 almacenamiento** 5 GB total | Snapshot **~25–35 KB** + tablas auxiliares \< 5 MB | Despreciable |

**Por visita típica (SPA cargada):** 0 requests Worker por JS/CSS (assets gratis); **1** request Worker al snapshot; **1** fila D1 leída. Mapa: tiles OpenFreeMap y NASA GIBS van **directo del navegador** al proveedor (no pasan por nuestro Worker).

### APIs externas (llamadas desde crons, no desde el usuario)

| API | Términos | Llamadas/día estimadas |
| --- | --- | --- |
| INA WFS (alturas + pronóstico) | Público | **50** (24/h + 1 diario) |
| Prefectura HTML | Sitio público | **48** (cada 30 min) |
| Open-Meteo | [No comercial](https://open-meteo.com/en/terms), sin ads en el sitio | **144** (6 ciudades × 24/h) — bajar ciudades si hiciera falta |
| Yacyretá RSS | RSS público | **24** |
| Medios RSS/sitemap (12 fuentes) | Sindicación | **~216** fetches (3 medios × 72 corridas/día), ~18 por medio |
| OpenFreeMap | [ToS](https://openfreemap.org/tos/) | **0** desde Worker; tiles desde cliente |
| NASA GIBS | Atribución NASA | **0** desde Worker; tiles opcionales desde cliente |

## Tests y calidad

```bash
npm run typecheck
npm test
npm run build
```

Los parsers tienen fixtures en `tests/fixtures/` capturados de fuentes reales.

## Licencia

Código del repositorio según el dueño del repo. Los datos pertenecen a sus respectivos organismos y medios; este proyecto solo los enlaza y resume.