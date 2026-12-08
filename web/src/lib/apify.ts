import "server-only";
import { db } from "./supabase";
import { copiarImagen, copiarVideo, esPropia } from "./almacen";
import { detectarCta, detectarPalabraClave } from "./cta";

// Scrapers de Apify que usamos (probados).
export const ACTOR_POSTS = "apify~instagram-scraper";
// La pestaña Reels de cada perfil: trae también los reels que no se comparten en el feed.
export const ACTOR_REELS = "apify~instagram-reel-scraper";
export const ACTOR_HISTORIAS = "goat255~instagram-stories-highlights-scraper";

// "feed" = carruseles e imágenes del feed; "reels" = pestaña Reels; "posts" = publicaciones sueltas (portadas).
export type TipoCorrida = "detalles" | "posts" | "feed" | "reels" | "historias" | "transcripciones";

function tokenApify(): string {
  const t = process.env.APIFY_TOKEN;
  if (!t) throw new Error("Falta APIFY_TOKEN en la configuración");
  return t;
}

export function urlPublica(): string | null {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return null;
}

async function apify(path: string, init?: RequestInit) {
  const res = await fetch(`https://api.apify.com/v2${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${tokenApify()}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Apify respondió ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// Arranca una corrida en Apify. Cuando termina, Apify avisa a /api/apify/webhook y ahí guardamos los datos.
async function arrancar(actor: string, input: unknown, tipo: TipoCorrida, etiqueta: string, esperado: number | null = null, origen: "auto" | "manual" = "manual") {
  const base = urlPublica();
  if (!base) throw new Error("La sincronización necesita la web publicada (falta APP_URL)");
  const destino = `${base}/api/apify/webhook?tipo=${tipo}&token=${encodeURIComponent(process.env.CRON_SECRET ?? "")}`;
  const webhook = [
    { eventTypes: ["ACTOR.RUN.SUCCEEDED"], requestUrl: destino },
    { eventTypes: ["ACTOR.RUN.FAILED", "ACTOR.RUN.TIMED_OUT", "ACTOR.RUN.ABORTED"], requestUrl: `${destino}&fallo=1` },
  ];
  const webhooks = Buffer.from(JSON.stringify(webhook)).toString("base64");
  const r = (await apify(`/acts/${actor}/runs?webhooks=${encodeURIComponent(webhooks)}`, { method: "POST", body: JSON.stringify(input) })) as {
    data?: { id: string; defaultDatasetId?: string };
  };
  if (r.data?.id) {
    await db()
      .from("sincronizaciones")
      .insert({ run_id: r.data.id, dataset_id: r.data.defaultDatasetId ?? null, tipo, etiqueta, esperado, origen })
      .then(() => undefined, () => undefined);
  }
}

// Estado de las sincronizaciones recientes, para la barra de progreso.
export type EstadoSync = {
  id: string;
  tipo: string;
  etiqueta: string;
  estado: string;
  traidos: number | null;
  esperado: number | null;
  guardados: number | null;
  mensaje: string | null;
  created_at: string;
  terminado_at: string | null;
};

export async function estadoSincronizaciones(): Promise<EstadoSync[]> {
  const { data } = await db()
    .from("sincronizaciones")
    .select("*")
    .neq("tipo", "detalles")
    .gte("created_at", new Date(Date.now() - 30 * 60_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(10);
  const filas = (data ?? []) as (EstadoSync & { run_id: string; dataset_id: string | null })[];
  return Promise.all(
    filas.map(async (f) => {
      let traidos: number | null = f.guardados;
      if (f.estado === "corriendo" && f.dataset_id) {
        const d = (await apify(`/datasets/${f.dataset_id}`).catch(() => null)) as { data?: { itemCount?: number } } | null;
        traidos = d?.data?.itemCount ?? 0;
        // Si Apify ya terminó pero el aviso no llegó, lo marcamos (después de 3 minutos).
        if (Date.now() - new Date(f.created_at).getTime() > 3 * 60_000) {
          const run = (await apify(`/actor-runs/${f.run_id}`).catch(() => null)) as { data?: { status?: string } } | null;
          const st = run?.data?.status;
          if (st && ["FAILED", "TIMED-OUT", "ABORTED"].includes(st)) {
            await db().from("sincronizaciones").update({ estado: "error", mensaje: `Apify: ${st}`, terminado_at: new Date().toISOString() }).eq("id", f.id);
            f.estado = "error";
          }
        }
      }
      return {
        id: f.id,
        tipo: f.tipo,
        etiqueta: f.etiqueta,
        estado: f.estado,
        traidos,
        esperado: f.esperado,
        guardados: f.guardados,
        mensaje: f.mensaje,
        created_at: f.created_at,
        terminado_at: f.terminado_at,
      };
    }),
  );
}

export type OpcionesSync = {
  referenteIds?: string[]; // vacío = todas las cuentas (según sus interruptores)
  feed: boolean; // reels y carruseles
  historias: boolean;
  dias: number; // cuánto hacia atrás en el feed (0 = sin límite)
  maximo: number; // tope técnico por cuenta (la app trae todo el período)
  frecuencia?: "nunca" | "semanal" | "diaria"; // solo para la automática: reels y carruseles
  origen?: "auto" | "manual"; // "auto" = la corrió el cron diario
};

export const SIN_TOPE = 500;
export const SYNC_DIARIA_DEFECTO: Omit<OpcionesSync, "referenteIds"> = { feed: false, historias: true, dias: 7, maximo: SIN_TOPE, frecuencia: "semanal" };
export const SYNC_PRIMERA_VEZ: Omit<OpcionesSync, "referenteIds"> = { feed: true, historias: true, dias: 30, maximo: SIN_TOPE };

// Qué corre hoy la sincronización automática: historias todos los días; feed según la frecuencia elegida.
export function opcionesDeHoy(cfg: Omit<OpcionesSync, "referenteIds">): Omit<OpcionesSync, "referenteIds"> {
  const frecuencia = cfg.frecuencia ?? (cfg.feed ? "diaria" : "nunca");
  const dia = new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: "America/Argentina/Buenos_Aires" });
  const feedHoy = frecuencia === "diaria" || (frecuencia === "semanal" && dia === "Mon");
  return { ...cfg, feed: feedHoy, dias: frecuencia === "semanal" ? 7 : 2, maximo: SIN_TOPE };
}

export async function leerSyncDiaria(): Promise<Omit<OpcionesSync, "referenteIds">> {
  const { data } = await db().from("ajustes").select("valor").eq("clave", "sync_diaria").maybeSingle();
  return { ...SYNC_DIARIA_DEFECTO, ...((data?.valor as object) ?? {}) };
}

export async function guardarSyncDiaria(o: Omit<OpcionesSync, "referenteIds">) {
  const { error } = await db().from("ajustes").upsert({ clave: "sync_diaria", valor: o, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

export async function iniciarSincronizacion(o: OpcionesSync): Promise<string> {
  if (!o.feed && !o.historias) return "Elegí al menos feed o historias.";
  let q = db().from("referentes").select("id, ig_username, contenido_activo, historias_activo");
  if (o.referenteIds?.length) q = q.in("id", o.referenteIds);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const refs = (data ?? []) as { ig_username: string; contenido_activo: boolean; historias_activo: boolean }[];
  if (!refs.length) return "No hay referentes para sincronizar.";

  // Con cuentas elegidas a mano, se respeta lo pedido aunque tengan el interruptor apagado.
  const una = Boolean(o.referenteIds?.length);
  const conFeed = o.feed ? refs.filter((r) => una || r.contenido_activo) : [];
  const conHistorias = o.historias ? refs.filter((r) => una || r.historias_activo) : [];
  const url = (u: string) => `https://www.instagram.com/${u}/`;
  const maximo = Math.min(Math.max(Math.round(o.maximo) || SIN_TOPE, 1), SIN_TOPE);
  const periodo = o.dias > 0 ? `últimos ${o.dias} días` : "sin límite de fecha";
  const nombres = (l: { ig_username: string }[]) => (l.length <= 3 ? l.map((r) => `@${r.ig_username}`).join(", ") : `${l.length} cuentas`);

  const tareas: Promise<unknown>[] = [];
  if (conFeed.length) {
    tareas.push(arrancar(ACTOR_POSTS, { directUrls: conFeed.map((r) => url(r.ig_username)), resultsType: "details", resultsLimit: 1 }, "detalles", "Perfiles", null, o.origen));
    const desde = o.dias > 0 ? { onlyPostsNewerThan: `${Math.round(o.dias)} days` } : {};
    // Feed: solo carruseles e imágenes (los videos del feed se descartan al guardar; los trae la pestaña Reels).
    tareas.push(
      arrancar(
        ACTOR_POSTS,
        { directUrls: conFeed.map((r) => url(r.ig_username)), resultsType: "posts", resultsLimit: maximo, addParentData: false, ...desde },
        "feed",
        `Carruseles e imágenes de ${nombres(conFeed)} · ${periodo}`,
        conFeed.length * maximo,
        o.origen,
      ),
    );
    // Pestaña Reels: todos los reels, aunque la cuenta no los suba al feed.
    tareas.push(
      arrancar(
        ACTOR_REELS,
        { username: conFeed.map((r) => r.ig_username), resultsLimit: maximo, ...desde },
        "reels",
        `Reels de ${nombres(conFeed)} · ${periodo}`,
        conFeed.length * maximo,
        o.origen,
      ),
    );
  }
  if (conHistorias.length) {
    tareas.push(
      arrancar(
        ACTOR_HISTORIAS,
        { usernames: conHistorias.map((r) => r.ig_username), includeStories: true, includeHighlights: false },
        "historias",
        `Historias de ${nombres(conHistorias)}`,
        null,
        o.origen,
      ),
    );
  }
  if (!tareas.length) return "Ninguna cuenta tiene activado lo que elegiste.";
  await Promise.all(tareas);

  const partes = [
    conFeed.length && `reels y carruseles de ${conFeed.length} ${conFeed.length === 1 ? "cuenta" : "cuentas"} (${o.dias > 0 ? `últimos ${o.dias} días` : "todo"})`,
    conHistorias.length && `historias de ${conHistorias.length} ${conHistorias.length === 1 ? "cuenta" : "cuentas"}`,
  ].filter(Boolean);
  return `Sincronizando ${partes.join(" y ")}. Tarda entre 1 y 5 minutos.`;
}

// Las publicaciones importadas desde Sort Feed llegan sin portada ni texto.
// Esto los completa con Apify, solo para los ganadores (2x o más), que es lo que vale la pena mirar.
export async function pendientesDePortada(): Promise<{ id: string; url: string }[]> {
  const { data, error } = await db()
    .from("publicaciones_con_score")
    .select("id, url, ig_id, tipo")
    .is("miniatura_url", null)
    .eq("es_ganador", true)
    .order("outlier", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return ((data ?? []) as { id: string; url: string | null; ig_id: string; tipo: string }[]).map((p) => ({
    id: p.id,
    url: p.url ?? `https://www.instagram.com/${p.tipo === "reel" ? "reel" : "p"}/${p.ig_id}/`,
  }));
}

export async function completarPortadas(maximo = 40): Promise<string> {
  const pendientes = (await pendientesDePortada()).slice(0, maximo);
  if (!pendientes.length) return "No hay ganadores sin portada.";
  await arrancar(
    ACTOR_POSTS,
    { directUrls: pendientes.map((p) => p.url), resultsType: "posts", resultsLimit: 1, addParentData: false },
    "posts",
    `Portadas de ${pendientes.length} ganadores`,
    pendientes.length,
  );
  return `Completando portada y texto de ${pendientes.length} ganadores (~US$ ${(pendientes.length * 0.0027).toFixed(2)}). Tarda unos minutos.`;
}

export async function itemsDelDataset(datasetId: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`https://api.apify.com/v2/datasets/${datasetId}/items?clean=true&format=json`, {
    headers: { Authorization: `Bearer ${tokenApify()}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`No se pudo leer el dataset (${res.status})`);
  return res.json();
}

async function enLotes<T>(items: T[], tamano: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += tamano) await Promise.all(items.slice(i, i + tamano).map(fn));
}

async function mapaReferentes(): Promise<Map<string, string>> {
  const { data } = await db().from("referentes").select("id, ig_username");
  return new Map(((data ?? []) as { id: string; ig_username: string }[]).map((r) => [r.ig_username.toLowerCase(), r.id]));
}

const n = (v: unknown) => (typeof v === "number" && v >= 0 ? Math.round(v) : null);

// ---------- Procesar resultados ----------

export async function procesarDetalles(items: Record<string, unknown>[]) {
  const refs = await mapaReferentes();
  await enLotes(items, 4, async (it) => {
    const usuario = String(it.username ?? "").toLowerCase();
    const id = refs.get(usuario);
    if (!id) return;
    const foto = await copiarImagen((it.profilePicUrlHD ?? it.profilePicUrl) as string, `avatares/${usuario}.jpg`);
    await db()
      .from("referentes")
      .update({
        ig_user_id: it.id ? String(it.id) : null,
        nombre: (it.fullName as string) || null,
        seguidores: n(it.followersCount),
        ...(foto ? { foto_url: `${foto}?v=${Date.now()}` } : {}),
      })
      .eq("id", id);
  });
}

export async function procesarPosts(items: Record<string, unknown>[], sinVideos = false) {
  const refs = await mapaReferentes();
  const validos = items.filter(
    (it) => it.shortCode && refs.has(String(it.ownerUsername ?? "").toLowerCase()) && !(sinVideos && it.type === "Video"),
  );
  if (!validos.length) return 0;

  // No volvemos a bajar miniaturas que ya tenemos guardadas.
  const { data: existentes } = await db()
    .from("publicaciones")
    .select("ig_id, miniatura_url")
    .in("ig_id", validos.map((it) => String(it.shortCode)));
  const yaGuardadas = new Map(((existentes ?? []) as { ig_id: string; miniatura_url: string | null }[]).map((e) => [e.ig_id, e.miniatura_url]));

  const filas: Record<string, unknown>[] = [];
  await enLotes(validos, 6, async (it) => {
    const codigo = String(it.shortCode);
    const tipo = it.type === "Sidecar" ? "carrusel" : it.type === "Video" ? "reel" : "imagen";
    const caption = (it.caption as string) ?? null;
    const hijos = Array.isArray(it.childPosts) ? (it.childPosts as Record<string, unknown>[]) : [];
    const imagenes = hijos.length ? hijos.map((c) => c.displayUrl as string) : ((it.images as string[]) ?? []);
    const miniatura = esPropia(yaGuardadas.get(codigo)) ? yaGuardadas.get(codigo) : await copiarImagen(it.displayUrl as string, `publicaciones/${codigo}.jpg`);
    filas.push({
      referente_id: refs.get(String(it.ownerUsername).toLowerCase()),
      ig_id: codigo,
      tipo,
      url: it.url ?? `https://www.instagram.com/p/${codigo}/`,
      caption,
      fecha_publicacion: it.timestamp ?? null,
      vistas: n(it.videoPlayCount) ?? n(it.videoViewCount),
      likes: n(it.likesCount),
      comentarios: n(it.commentsCount),
      duracion_seg: typeof it.videoDuration === "number" ? Math.round(it.videoDuration) : null,
      miniatura_url: miniatura ?? (it.displayUrl as string) ?? null,
      media_url: (it.videoUrl as string) ?? null,
      audio_url: (it.audioUrl as string) ?? null,
      slides: tipo === "carrusel" ? imagenes.filter(Boolean).map((url) => ({ url })) : null,
      fijado: it.isPinned === true,
      palabra_clave: detectarPalabraClave(caption),
      cta_tipo: detectarCta(caption),
    });
  });

  const { data: guardadas, error } = await db().from("publicaciones").upsert(filas, { onConflict: "ig_id" }).select("id, ig_id");
  if (error) throw new Error(error.message);

  // Comentarios que vienen con cada post.
  const idPorCodigo = new Map(((guardadas ?? []) as { id: string; ig_id: string }[]).map((g) => [g.ig_id, g.id]));
  const comentarios = validos.flatMap((it) =>
    ((it.latestComments as Record<string, unknown>[]) ?? []).map((c) => ({
      publicacion_id: idPorCodigo.get(String(it.shortCode)),
      ig_id: String(c.id),
      usuario: (c.ownerUsername as string) ?? null,
      texto: (c.text as string) ?? null,
      likes: n(c.likesCount),
      fecha: (c.timestamp as string) ?? null,
    })),
  ).filter((c) => c.publicacion_id && c.ig_id);
  if (comentarios.length) await db().from("comentarios").upsert(comentarios, { onConflict: "ig_id" });

  const usuarios = [...new Set(validos.map((it) => refs.get(String(it.ownerUsername).toLowerCase())))];
  await db().from("referentes").update({ ultima_sync: new Date().toISOString() }).in("id", usuarios as string[]);
  return filas.length;
}

export async function procesarHistorias(items: Record<string, unknown>[]) {
  const refs = await mapaReferentes();
  const filas: Record<string, unknown>[] = [];
  for (const perfil of items) {
    const referenteId = refs.get(String(perfil.username ?? "").toLowerCase());
    if (!referenteId || !Array.isArray(perfil.stories)) continue;
    for (const s of perfil.stories as Record<string, unknown>[]) {
      filas.push({ referenteId, s });
    }
  }
  if (!filas.length) return 0;

  // Ya guardadas con su imagen en nuestro almacenamiento: no se vuelven a procesar.
  const { data: existentes } = await db()
    .from("historias")
    .select("ig_id, miniatura_url")
    .in("ig_id", filas.map((f) => String((f.s as Record<string, unknown>).id)));
  const ya = new Set(
    ((existentes ?? []) as { ig_id: string; miniatura_url: string | null }[]).filter((e) => esPropia(e.miniatura_url)).map((e) => e.ig_id),
  );
  const nuevas = filas.filter((f) => !ya.has(String((f.s as Record<string, unknown>).id)));

  const aGuardar: Record<string, unknown>[] = [];
  await enLotes(nuevas, 6, async ({ referenteId, s }) => {
    const h = s as Record<string, unknown>;
    const id = String(h.id);
    const imagen = await copiarImagen(h.imageUrl as string, `historias/${id}.jpg`);
    // Los videos de historias también se guardan completos (en Instagram el link vence a los pocos días).
    const video = h.mediaType === "video" ? await copiarVideo(h.videoUrl as string, `historias/${id}.mp4`) : null;
    aGuardar.push({
      referente_id: referenteId,
      ig_id: id,
      fecha_publicacion: new Date(Number(h.takenAt) * 1000).toISOString(),
      tipo_media: h.mediaType === "video" ? "video" : "imagen",
      miniatura_url: imagen ?? (h.imageUrl as string) ?? null,
      media_url: video ?? (h.videoUrl as string) ?? imagen ?? null,
      duracion_seg: typeof h.videoDuration === "number" ? Math.round(h.videoDuration) : null,
    });
  });
  if (aGuardar.length) {
    const { error } = await db().from("historias").upsert(aGuardar, { onConflict: "ig_id" });
    if (error) throw new Error(error.message);
  }
  return aGuardar.length;
}

// ---------- Transcripción de un reel (se cobra por reel, solo cuando la pedís) ----------

export const ACTOR_TRANSCRIPCION = "steadyfetch~instagram-reel-transcript-scraper";

export async function transcribirPublicacion(id: string) {
  const { data: p, error } = await db().from("publicaciones").select("id, ig_id, tipo, analisis").eq("id", id).single();
  if (error || !p) throw new Error("No encontré esa publicación");
  if (p.tipo !== "reel") throw new Error("Solo se pueden transcribir reels");

  const items = (await apify(`/acts/${ACTOR_TRANSCRIPCION}/run-sync-get-dataset-items?timeout=150`, {
    method: "POST",
    body: JSON.stringify({ reelUrls: [`https://www.instagram.com/reel/${p.ig_id}/`], includeOnScreenText: true }),
  })) as Record<string, unknown>[];

  const it = items.find((x) => x.status === "transcribed");
  if (!it) {
    const motivo = items.find((x) => !x._summary)?.statusReason;
    throw new Error(motivo ? `No se pudo transcribir: ${motivo}` : "No se pudo transcribir este reel");
  }
  const texto = ((it.transcript as string) || (it.onScreenText as string) || "").trim();
  const { error: e2 } = await db()
    .from("publicaciones")
    .update({
      transcripcion: texto || "(El reel no tiene voz ni texto para transcribir)",
      hook: (it.hook3s as string) || null,
      analisis: {
        ...((p.analisis as object) ?? {}),
        transcripcion: {
          idioma: (it.language as string) ?? null,
          segmentos: ((it.segments as { start: number; end: number; text: string }[]) ?? []).map((s) => ({
            start: Math.round(s.start * 10) / 10,
            end: Math.round(s.end * 10) / 10,
            text: s.text.trim(),
          })),
          texto_en_pantalla: (it.onScreenText as string) ?? null,
        },
      },
    })
    .eq("id", id);
  if (e2) throw new Error(e2.message);
}


// ---------- Banco de hooks: transcribir a pedido (US$ 0,015 por reel) ----------

export const PRECIO_TRANSCRIPCION = 0.015;

export async function pedirTranscripciones(ids: string[]): Promise<string> {
  if (!ids.length) return "No hay reels para transcribir con esos filtros.";
  const { data } = await db().from("publicaciones").select("ig_id").in("id", ids.slice(0, 300)).eq("tipo", "reel");
  const codigos = ((data ?? []) as { ig_id: string }[]).map((p) => p.ig_id);
  if (!codigos.length) return "No hay reels para transcribir con esos filtros.";
  await arrancar(
    ACTOR_TRANSCRIPCION,
    { reelUrls: codigos.map((c) => `https://www.instagram.com/reel/${c}/`), includeOnScreenText: true },
    "transcripciones",
    `Hooks de ${codigos.length} reels`,
    codigos.length,
  );
  return `Pidiendo los hooks de ${codigos.length} reels (~US$ ${(codigos.length * PRECIO_TRANSCRIPCION).toFixed(2)}). Tarda unos minutos.`;
}

export async function procesarTranscripciones(items: Record<string, unknown>[]): Promise<number> {
  let guardadas = 0;
  for (const it of items) {
    if (it._summary || it.status !== "transcribed" || !it.shortCode) continue;
    const texto = ((it.transcript as string) || (it.onScreenText as string) || "").trim();
    const { data } = await db().from("publicaciones").select("id, analisis").eq("ig_id", String(it.shortCode)).maybeSingle();
    if (!data) continue;
    await db()
      .from("publicaciones")
      .update({
        transcripcion: texto || "(El reel no tiene voz ni texto para transcribir)",
        hook: (it.hook3s as string) || texto.split(/(?<=[.!?])\s/)[0]?.slice(0, 300) || null,
        analisis: {
          ...(((data as { analisis: object | null }).analisis as object) ?? {}),
          transcripcion: {
            idioma: (it.language as string) ?? null,
            segmentos: ((it.segments as { start: number; end: number; text: string }[]) ?? []).map((s) => ({
              start: Math.round(s.start * 10) / 10,
              end: Math.round(s.end * 10) / 10,
              text: s.text.trim(),
            })),
            texto_en_pantalla: (it.onScreenText as string) ?? null,
          },
        },
      })
      .eq("id", (data as { id: string }).id);
    guardadas++;
  }
  return guardadas;
}

// Historial de la sincronización automática (para ver qué trajo cada mañana y de qué cuentas).
export type CorridaAutomatica = {
  dia: string; // fecha de la corrida (ISO)
  historias: { estado: string; nuevas: number | null; porCuenta: { usuario: string; n: number }[]; sinNuevas: string[] } | null;
  feed: { estado: string; guardados: number | null; etiqueta: string } | null; // carruseles e imágenes (o todo, en corridas viejas)
  reels: { estado: string; guardados: number | null; etiqueta: string } | null;
};

export async function historialAutomatico(dias = 7): Promise<CorridaAutomatica[]> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  const [{ data: corridas }, { data: hist }, { data: refs }] = await Promise.all([
    db()
      .from("sincronizaciones")
      .select("tipo, etiqueta, estado, guardados, created_at, terminado_at")
      .eq("origen", "auto")
      .in("tipo", ["historias", "posts", "feed", "reels"])
      .gte("created_at", desde)
      .order("created_at", { ascending: false }),
    db().from("historias").select("referente_id, created_at").gte("created_at", desde).limit(5000),
    db().from("referentes").select("id, ig_username, historias_activo"),
  ]);
  const usuario = new Map((refs ?? []).map((r) => [r.id as string, r.ig_username as string]));
  const conHistorias = (refs ?? []).filter((r) => r.historias_activo).map((r) => r.ig_username as string);
  const porDia = new Map<string, CorridaAutomatica>();
  for (const c of (corridas ?? []) as { tipo: string; etiqueta: string; estado: string; guardados: number | null; created_at: string; terminado_at: string | null }[]) {
    const clave = new Date(c.created_at).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
    const fila = porDia.get(clave) ?? { dia: c.created_at, historias: null, feed: null, reels: null };
    if (c.tipo === "historias" && !fila.historias) {
      // Las historias guardadas mientras corría esa sincronización (hasta 2 minutos después de terminar).
      const ini = new Date(c.created_at).getTime();
      const fin = (c.terminado_at ? new Date(c.terminado_at).getTime() : Date.now()) + 120_000;
      const cuenta = new Map<string, number>();
      for (const h of (hist ?? []) as { referente_id: string; created_at: string }[]) {
        const t = new Date(h.created_at).getTime();
        if (t >= ini && t <= fin) {
          const u = usuario.get(h.referente_id) ?? "?";
          cuenta.set(u, (cuenta.get(u) ?? 0) + 1);
        }
      }
      fila.historias = {
        estado: c.estado,
        nuevas: c.guardados,
        porCuenta: [...cuenta.entries()].map(([u, n]) => ({ usuario: u, n })).sort((a, b) => b.n - a.n),
        sinNuevas: c.estado === "listo" ? conHistorias.filter((u) => !cuenta.has(u)) : [],
      };
    } else if ((c.tipo === "posts" || c.tipo === "feed") && !fila.feed) {
      fila.feed = { estado: c.estado, guardados: c.guardados, etiqueta: c.etiqueta };
    } else if (c.tipo === "reels" && !fila.reels) {
      fila.reels = { estado: c.estado, guardados: c.guardados, etiqueta: c.etiqueta };
    }
    porDia.set(clave, fila);
  }
  return [...porDia.values()];
}

