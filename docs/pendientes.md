# Pendientes

## Métricas de Instagram (cuentas propias y de clientes)
- **Estado:** el código ya está publicado (sección Métricas). Falta la configuración en Meta.
- **Qué falta:** crear la app en developers.facebook.com, configurar el login de Instagram,
  invitar las cuentas como evaluadores y cargar `INSTAGRAM_APP_ID` / `INSTAGRAM_APP_SECRET` en Vercel.
- **Guía:** `docs/guia-metricas-instagram.md`.
- **Idea extra:** cuando esté conectado, contar comentarios con la palabra clave por post (no requiere ManyChat).
  Necesita además el permiso `instagram_business_manage_comments`.

## Trazabilidad de clientes con ManyChat
- **Estado:** primera versión publicada (secciones **Negocios** y **Clientes**). Falta probarla con un token real.
- **Detalle:** `docs/pendiente-manychat-trazabilidad.md`.
- **A futuro:** conectar la app de alumnos del socio (otro Vercel) para marcar los cierres solos,
  cruzando por @ de Instagram, email o teléfono.

## Pestaña Reels de @tino.mossu
- **Estado:** en pausa, falta confirmar qué se quiere ver ahí.

## Plataforma para alumnos (multiusuario)
- **Estado:** en pausa, falta decidir si se arranca.
- **Idea:** la herramienta gratis para alumnos, con invitación por link. Cada alumno conecta su propio
  Supabase (la app crea el proyecto, las tablas y el almacenamiento con OAuth de Supabase) y su token
  de Apify, así no comparte el espacio ni gasta los créditos del dueño. Panel de administrador para ver
  a los alumnos y actualizaciones centralizadas.
- **Primer paso pendiente:** registrar la app OAuth en Supabase (nombre "Radar de contenido", callback
  `/api/supabase/callback`, permisos de organizaciones, proyectos, base de datos, secretos y storage) y
  cargar `SUPABASE_OAUTH_CLIENT_ID` y `SUPABASE_OAUTH_CLIENT_SECRET` en Vercel.

## Investigación de referentes
- Dropshipping y ebooks de Brasil: faltan cuentas buenas confirmadas (ver `docs/investigacion/`).

## Descartado por ahora (código guardado, sin usar)
- **Google Drive para historias** (`web/src/lib/drive.ts`, `docs/guia-google-drive.md`): se sacó de la pantalla.
  Las historias (fotos y videos) se guardan en Cloudflare R2.
- **Sort Feed** (`web/src/lib/sortfeed.ts`, `scripts/importar_sortfeed.py`): se sacó el panel de importar.
  Feed, historias y transcripciones van todos por Apify.
