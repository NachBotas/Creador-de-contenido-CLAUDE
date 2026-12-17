# Radar de contenido

Web privada (con contraseña) para seguir a referentes de Instagram: guarda sus reels, carruseles e
historias, mide qué funciona mejor y arma bancos de ideas y de hooks para crear contenido propio.

## Qué hace cada sección

| Sección | Para qué sirve |
|---|---|
| **Contenido** (`/`) | Todo lo de los referentes en una pantalla: Todos, Reels, Carruseles e Historias. Filtros por cuenta, período y formato, multiplicador frente a la mediana de la cuenta y ranking de formatos. |
| **Historias** | Historias de cada día agrupadas por cuenta. Vistas *Apiladas* y *Secuencia completa*. Al tocar una cuenta se abre una ventana con todas sus historias juntas, para verlas o sacar una captura; los videos se reproducen ahí mismo y se pueden ampliar. Selección para descargar en .zip y borrar de la nube. |
| **Detalle de una publicación** | Reproductor de reels con velocidad de 1x a 2x, sonido aparte sincronizado, descarga en .mp4 convertida con ffmpeg, transcripción, comentarios y formato. |
| **Referentes** | Alta y baja de cuentas, carpetas por rubro, formatos (Talking Head, Miro, Clip, IA, Carrusel, Ranked, Versus, Shapping), sincronización manual y automática, e historial de las últimas corridas automáticas. |
| **Banco de ideas** | Publicaciones guardadas con el botón de guardar de cada tarjeta o del detalle, ordenadas en carpetas. |
| **Banco de hooks** | Hooks y transcripciones de los reels; se piden a demanda por cuenta y período, con *Mi lista* y carpetas. |
| **Métricas** | Cuentas propias y de clientes vía la API oficial de Instagram (falta la app de Meta, ver pendientes). |
| **Negocios / Clientes** | Hasta 5 negocios y trazabilidad de clientes con ManyChat (falta probar con un token real). |

## Cómo funciona

- **Web:** Next.js 15 (App Router, server actions), React 19, Tailwind 4 y TypeScript, en `web/`.
  Publicada en Vercel, región São Paulo (`gru1`), junto a la base de datos.
- **Base de datos:** Supabase (Postgres). La estructura está en `supabase/migrations/`, numerada en orden.
- **Archivos:** fotos y videos de historias, portadas y miniaturas en Cloudflare R2.
- **Scraping:** todo por Apify. Se pueden conectar dos cuentas (`APIFY_TOKEN` y `APIFY_TOKEN_2`): cada
  corrida usa la que tenga más crédito libre y, si una se agota, pasa a la otra. El crédito de cada
  una se ve en Referentes.
  - Pestaña Reels de cada perfil: `apify~instagram-reel-scraper`. Trae también los reels que no se suben al feed.
  - Feed (solo carruseles e imágenes) y datos del perfil: `apify~instagram-scraper`.
  - Historias: `goat255~instagram-stories-highlights-scraper`.
  - Transcripciones: `steadyfetch~instagram-reel-transcript-scraper`.
- **Flujo de una sincronización:** la web arranca las corridas en Apify, que avisa al terminar en
  `/api/apify/webhook`. Ahí se guardan las publicaciones (sin duplicar, por código de Instagram), se
  copian las imágenes a R2 y se recalculan los multiplicadores.
- **Sincronización automática:** cron diario de Vercel a las 09:00 UTC (06:14 en Argentina, según el
  atraso de Vercel). Historias todos los días; reels y carruseles según la frecuencia elegida en
  Referentes (semanal = los lunes).

## Estructura del repositorio

```
web/                    La aplicación (Next.js)
  src/app/(app)/        Pantallas (contenido, historias, referentes, ideas, hooks, métricas…)
  src/app/api/          Rutas: webhook de Apify, cron, descargas de reels e historias, exportar…
  src/components/       Componentes de la interfaz
  src/lib/              Lógica: apify.ts (scraping), datos.ts (consultas), almacen.ts (R2), reels.ts…
supabase/migrations/    Estructura de la base de datos, en orden
scripts/                Scripts sueltos (importar exports de Sort Feed, hoy sin usar)
docs/                   Guías, pendientes, historial de cambios e investigaciones
```

## Variables de entorno

Se cargan en Vercel (Settings → Environment Variables), nunca en el repositorio.
`web/.env.example` tiene la lista con una explicación de cada una.

## Publicar una versión nueva

```bash
cd web && npx vercel deploy --prod
```

Para la base de datos, aplicar en Supabase las migraciones nuevas de `supabase/migrations/`, en orden.

## Documentación

- `docs/historial-de-cambios.md`: todo lo que se fue haciendo, por fecha.
- `docs/pendientes.md`: lo que está en pausa y qué falta para cada cosa.
- `docs/guia-metricas-instagram.md`: cómo conectar las métricas oficiales de Instagram.
- `docs/pendiente-manychat-trazabilidad.md`: trazabilidad de clientes con ManyChat.
- `docs/investigacion/`: investigación de referentes de Brasil y EE. UU. (lista y Excel).
- `docs/referencia-ghosty.md`: análisis de Ghosty (Content GPS), la herramienta de referencia.
