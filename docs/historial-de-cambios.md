# Historial de cambios

Lo que se fue haciendo en Radar de contenido, por fecha. El detalle de cada cambio está en el
historial de commits del repositorio.

## 26/11/2026: primera versión
- Análisis de Ghosty (Content GPS) como referencia.
- Base de datos en Supabase y web con login: feed viral, reels por formato, carruseles, historias y referentes.
- Panel de referentes, ficha estilo Instagram, transcripción de reels, banco de ideas y exportar a Excel.
- Sección Métricas (cuentas propias y de clientes) y primera integración con ManyChat.

## 27/11/2026: sincronización y negocios
- Negocios (hasta 5) y trazabilidad de clientes con ManyChat.
- Elegir qué sincronizar: feed o historias, período, máximo por cuenta y cuentas.
- Sincronización automática con elección de cuentas para historias y feed.
- Contenido unificado en una pantalla: perfil + Todos / Reels / Carruseles / Historias.
- Pruebas con Sort Feed y Google Drive; después se simplificó para que todo vaya por Apify.

## 28/11/2026: archivos, reproductor y velocidad
- Imágenes y videos de historias guardados en Cloudflare R2, achicados al guardar.
- Selección de historias para descargarlas en .zip y borrarlas de la nube.
- Visor vertical de historias y barra de progreso de la sincronización.
- Contenido de a 40 publicaciones con "Ver más".
- Reproductor de reels propio con velocidad de 1x a 2x y descarga del .mp4.
- Web procesada en São Paulo, junto a la base de datos.
- Multiplicadores precalculados, sincronización por período, alertas de virales 5x+ dentro de la app,
  carpetas por rubro y banco de hooks a pedido con "Mi lista".
- Reels con la música guardada aparte: el audio se reproduce sincronizado con el video.
- Descarga de reels que siempre abre: conversión con ffmpeg (H.264 + AAC) y barra de progreso.
- Barra de carga al navegar y grillas más livianas; arreglado el bloqueo al abrir un reel con 400 cargados.

## 30/11/2026: historial e investigación
- Historial de la sincronización automática en Referentes: qué trajo cada mañana y de qué cuentas.
- Tarjetas de historias con "N historias" y rayitas como en Instagram.
- Investigación de referentes de Brasil y EE. UU. (`docs/investigacion/`).

## 08/12/2026: secuencias y pestaña Reels
- Vista "Secuencia completa" de historias: todas las de cada cuenta en fila, por día.
- Los reels se traen de la pestaña Reels de cada perfil (también los que no van al feed) y el feed
  queda solo para carruseles e imágenes.

## 13/12/2026: formatos
- Nuevos formatos: IA, Carrusel, Ranked, Versus y Shapping.

## 14/12/2026: historias sin perder el lugar
- Al tocar una cuenta se abre una ventana flotante con todas sus historias del día juntas; los videos
  se reproducen en el lugar y se pueden ampliar a pantalla completa.
- Al cerrar se vuelve al mismo lugar de la lista y con todas las cuentas, sin recargar ni filtrar.
