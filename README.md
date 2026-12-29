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
Usuario → Static Assets (Vite/React) + /api/* (Hono, lee D1, Cache-Control)
```

Un solo Worker (`crecida-parana`) sirve el frontend compilado y la API. Los crons **nunca** exponen las fuentes al navegador del usuario.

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

4. Aplicar la migración `0002_noticias_orden_en.sql` en remoto si aún no corriste `db:migrate:remote` después de este cambio.

### Retención de noticias en D1

El cron de noticias poda filas con más de **21 días** y mantiene como máximo **450** notas (índice `orden_en DESC`). La API lista como máximo **80** por request usando ese índice.

## Tests y calidad

```bash
npm run typecheck
npm test
npm run build
```

Los parsers tienen fixtures en `tests/fixtures/` capturados de fuentes reales.

## Licencia

Código del repositorio según el dueño del repo. Los datos pertenecen a sus respectivos organismos y medios; este proyecto solo los enlaza y resume.