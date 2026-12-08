import type { CorridaAutomatica } from "@/lib/apify";

const fmtDia = (iso: string) => {
  const d = new Date(iso);
  const clave = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  const hora = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });
  if (clave(d) === clave(new Date())) return `Hoy · ${hora}`;
  if (clave(d) === clave(new Date(Date.now() - 86_400_000))) return `Ayer · ${hora}`;
  const semana = d.toLocaleDateString("es-AR", { weekday: "long", timeZone: "America/Argentina/Buenos_Aires" });
  const fecha = d.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${fecha} · ${hora}`;
};

// Qué trajo la sincronización automática cada mañana, y la próxima.
export default function HistorialAutomatico({ corridas, frecuencia, historias }: { corridas: CorridaAutomatica[]; frecuencia: string; historias: boolean }) {
  const ahoraAR = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Argentina/Buenos_Aires" }));
  const yaCorrioHoy = ahoraAR.getHours() * 60 + ahoraAR.getMinutes() >= 6 * 60 + 15;
  const faltanLunes = (8 - ahoraAR.getDay()) % 7 || (yaCorrioHoy ? 7 : 0);
  const proximoLunes = faltanLunes === 0 ? "hoy" : faltanLunes === 1 ? "mañana" : `el lunes ${new Date(Date.now() + faltanLunes * 86_400_000).toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Buenos_Aires" })}`;
  const proximas = [
    historias && `historias ${yaCorrioHoy ? "mañana" : "hoy"} ~6:15`,
    frecuencia === "semanal" && `reels y carruseles ${proximoLunes}`,
    frecuencia === "diaria" && `reels y carruseles ${yaCorrioHoy ? "mañana" : "hoy"}`,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-2 border-t border-borde pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium">Últimas veces que corrió</h3>
        {proximas.length > 0 && <span className="text-xs text-tenue">Próxima: {proximas.join(" · ")}</span>}
      </div>
      {corridas.length === 0 ? (
        <p className="text-sm text-suave">Todavía no hay registro de corridas automáticas.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {corridas.map((c, i) => (
            <li key={c.dia} className={`rounded-lg border px-3 py-2.5 text-sm ${i === 0 ? "border-acento/30 bg-acento/5" : "border-borde"}`}>
              <p className="font-medium">
                {fmtDia(c.dia)}
                {i === 0 && <span className="ml-2 text-xs font-normal text-acento">última</span>}
              </p>
              {c.historias && (
                <p className="mt-1 text-suave">
                  {c.historias.estado === "error" ? (
                    <span className="text-peligro">Historias: falló</span>
                  ) : c.historias.estado !== "listo" ? (
                    "Historias: en curso…"
                  ) : (
                    <>
                      <span className="text-texto">Historias: {c.historias.nuevas ?? 0} nuevas</span>
                      {c.historias.porCuenta.length > 0 && <> · {c.historias.porCuenta.map((x) => `@${x.usuario} ${x.n}`).join(", ")}</>}
                      {c.historias.sinNuevas.length > 0 && (
                        <span className="block text-xs text-tenue">Sin historias nuevas: {c.historias.sinNuevas.map((u) => `@${u}`).join(", ")}</span>
                      )}
                    </>
                  )}
                </p>
              )}
              {[
                c.feed && { ...c.feed, nombre: c.feed.etiqueta.startsWith("Reels y carruseles") ? "Reels y carruseles" : "Carruseles e imágenes" },
                c.reels && { ...c.reels, nombre: "Reels" },
              ]
                .filter((x): x is NonNullable<typeof x> => Boolean(x))
                .map((x) => (
                  <p key={x.nombre} className="mt-1 text-suave">
                    {x.estado === "error" ? (
                      <span className="text-peligro">{x.nombre}: falló</span>
                    ) : (
                      <span className="text-texto">
                        {x.nombre}: {x.estado === "listo" ? `${x.guardados ?? 0} actualizados` : "en curso…"}
                      </span>
                    )}
                    <span className="text-xs text-tenue"> ({x.etiqueta.replace(/^(Reels y carruseles|Carruseles e imágenes|Reels) de /, "")})</span>
                  </p>
                ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
