"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BarraHistorias, Casilla, type ArchivoHistoria } from "./DescargaHistorias";
import PanelHistorias from "./PanelHistorias";
import VisorHistorias, { type HistoriaVisor } from "./VisorHistorias";

const CLAVE_VISTA = "radar:vista_historias";

export type TarjetaSecuencia = {
  clave: string;
  href: string;
  dia: string;
  diaTexto: string;
  usuario: string;
  foto: string | null;
  portada: string | null;
  activa: boolean;
  archivos: ArchivoHistoria[];
  cuadros: HistoriaVisor[];
};

export default function GrillaHistoriasCliente({ tarjetas }: { tarjetas: TarjetaSecuencia[] }) {
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  // "apiladas": una tarjeta por cuenta · "secuencia": todas las historias de cada cuenta en fila
  const [vista, setVista] = useState<"apiladas" | "secuencia">("apiladas");
  // Historia abierta en el visor flotante: índice de la tarjeta (cuenta y día) y de la historia.
  // No se navega a otra página, así al cerrar quedás en el mismo lugar y con los mismos filtros.
  const [abierta, setAbierta] = useState<{ k: number; i: number } | null>(null);
  // Ventana flotante con todas las historias de una cuenta a la vez (índice de la tarjeta).
  const [panel, setPanel] = useState<number | null>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(CLAVE_VISTA) === "secuencia") setVista("secuencia");
    } catch {}
  }, []);
  const cambiarVista = (v: "apiladas" | "secuencia") => {
    setVista(v);
    try {
      localStorage.setItem(CLAVE_VISTA, v);
    } catch {}
  };
  const alternarUna = (id: string) => {
    const n = new Set(elegidas);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setElegidas(n);
  };
  const todas = useMemo(() => tarjetas.flatMap((t) => t.archivos), [tarjetas]);
  const porDia = useMemo(() => {
    const m = new Map<string, TarjetaSecuencia[]>();
    for (const t of tarjetas) m.set(t.dia, [...(m.get(t.dia) ?? []), t]);
    return [...m.entries()];
  }, [tarjetas]);

  const indiceDe = useMemo(() => new Map(tarjetas.map((t, k) => [t.clave, k])), [tarjetas]);
  const abrir = (t: TarjetaSecuencia, i = 0) => setAbierta({ k: indiceDe.get(t.clave) ?? 0, i });
  const abrirPanel = (t: TarjetaSecuencia) => setPanel(indiceDe.get(t.clave) ?? 0);
  const cerrarPanel = useCallback(() => setPanel(null), []);
  const panelAnterior = useCallback(() => setPanel((k) => (k === null || k === 0 ? k : k - 1)), []);
  const panelSiguiente = useCallback(() => setPanel((k) => (k === null || k + 1 >= tarjetas.length ? k : k + 1)), [tarjetas.length]);
  const actual = abierta ? tarjetas[abierta.k] : null;
  const siguienteCuenta = useCallback(() => {
    if (!abierta || abierta.k + 1 >= tarjetas.length) return false;
    setAbierta({ k: abierta.k + 1, i: 0 });
    return true;
  }, [abierta, tarjetas.length]);
  const anteriorCuenta = useCallback(() => {
    if (!abierta || abierta.k === 0) return false;
    setAbierta({ k: abierta.k - 1, i: Math.max(tarjetas[abierta.k - 1].cuadros.length - 1, 0) });
    return true;
  }, [abierta, tarjetas]);

  const alternar = (t: TarjetaSecuencia) => {
    const ids = t.archivos.filter((a) => !a.borrada && a.url).map((a) => a.id);
    const n = new Set(elegidas);
    const todasMarcadas = ids.length > 0 && ids.every((id) => n.has(id));
    for (const id of ids) (todasMarcadas ? n.delete(id) : n.add(id));
    setElegidas(n);
  };

  return (
    <>
      <div role="tablist" aria-label="Cómo ver las historias" className="inline-flex w-fit rounded-lg bg-panel p-1 text-xs">
        {(
          [
            ["apiladas", "Apiladas"],
            ["secuencia", "Secuencia completa"],
          ] as const
        ).map(([v, t]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={vista === v}
            onClick={() => cambiarVista(v)}
            className={`rounded-md px-3 py-1.5 font-medium ${vista === v ? "bg-panel-2 text-texto" : "text-suave hover:text-texto"}`}
          >
            {t}
          </button>
        ))}
      </div>
      <BarraHistorias elegidas={todas.filter((a) => elegidas.has(a.id))} todas={todas} setElegidas={setElegidas} />
      {vista === "secuencia" &&
        porDia.map(([dia, lista]) => (
          <section key={dia} className="flex flex-col gap-4">
            <h2 className="text-sm font-medium first-letter:uppercase">
              {lista[0].diaTexto} <span className="text-xs font-normal text-tenue">· {lista.length} {lista.length === 1 ? "cuenta" : "cuentas"}</span>
            </h2>
            {lista.map((t) => {
              const ids = t.archivos.filter((a) => !a.borrada && a.url).map((a) => a.id);
              const marcada = ids.length > 0 && ids.every((id) => elegidas.has(id));
              return (
                <div key={t.clave} className="flex flex-col gap-2 rounded-xl border border-borde bg-panel p-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {t.foto && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.foto} alt="" className="size-6 rounded-full object-cover" />
                    )}
                    <span className="font-medium">@{t.usuario}</span>
                    <span className="text-xs text-tenue">
                      {t.cuadros.length} {t.cuadros.length === 1 ? "historia" : "historias"}
                    </span>
                    {t.activa && <span className="rounded-md bg-acento px-1.5 py-0.5 text-[10px] font-semibold text-black">Activa</span>}
                    <span className="ml-auto flex items-center gap-3 text-xs">
                      {ids.length > 0 && (
                        <button type="button" onClick={() => alternar(t)} className="text-suave hover:text-texto">
                          {marcada ? "Quitar selección" : "Seleccionar todas"}
                        </button>
                      )}
                      <button type="button" onClick={() => abrirPanel(t)} className="text-suave hover:text-texto">
                        Ver todas →
                      </button>
                    </span>
                  </div>
                  <ol className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label={`Historias de @${t.usuario}`}>
                    {t.cuadros.map((c, i) => (
                      <li key={c.id} className="w-36 shrink-0 sm:w-40">
                        <div className={`relative overflow-hidden rounded-lg border bg-black ${elegidas.has(c.id) ? "border-acento" : "border-borde"}`}>
                          {!c.borrada && <Casilla marcada={elegidas.has(c.id)} onChange={() => alternarUna(c.id)} etiqueta={`Seleccionar historia ${i + 1} de @${t.usuario}`} />}
                          <button type="button" onClick={() => abrir(t, i)} aria-label={`Ver historia ${i + 1} de @${t.usuario}`} className="group block w-full">
                            {c.borrada || !c.imagen ? (
                              <div className="grid aspect-[9/16] w-full place-items-center px-2 text-center text-[11px] text-tenue">Descargada y borrada de la nube</div>
                            ) : (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={c.imagen} alt="" loading="lazy" className="aspect-[9/16] w-full object-cover transition group-hover:opacity-85" />
                            )}
                            {c.video && !c.borrada && (
                              <span className="pointer-events-none absolute inset-0 grid place-items-center">
                                <span className="grid size-9 place-items-center rounded-full bg-black/60 text-sm text-white">▶</span>
                              </span>
                            )}
                          </button>
                          <span className="pointer-events-none absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-black/70 text-[10px] font-semibold text-white">{i + 1}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-tenue">
                          {c.hora} · {c.video ? "video" : "imagen"}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </section>
        ))}
      {panel !== null && tarjetas[panel] && (
        <PanelHistorias
          titulo={`@${tarjetas[panel].usuario} · ${tarjetas[panel].diaTexto}`}
          foto={tarjetas[panel].foto}
          cuadros={tarjetas[panel].cuadros}
          onCerrar={abierta ? () => {} : cerrarPanel}
          onAnterior={abierta || panel === 0 ? null : panelAnterior}
          onSiguiente={abierta || panel + 1 >= tarjetas.length ? null : panelSiguiente}
          onAmpliar={(i) => setAbierta({ k: panel, i })}
        />
      )}
      <VisorHistorias
        usuario={actual ? `${actual.usuario} · ${actual.diaTexto}` : ""}
        historias={actual?.cuadros ?? []}
        indice={abierta ? abierta.i : null}
        setIndice={(i) => setAbierta((a) => (a && i !== null ? { k: a.k, i } : null))}
        siguienteCuenta={panel === null ? siguienteCuenta : undefined}
        anteriorCuenta={panel === null ? anteriorCuenta : undefined}
      />
      {vista === "apiladas" && porDia.map(([dia, lista]) => (
        <section key={dia} className="flex flex-col gap-3">
          <h2 className="text-sm font-medium first-letter:uppercase">
            {lista[0].diaTexto} <span className="text-xs font-normal text-tenue">· {lista.length} {lista.length === 1 ? "cuenta" : "cuentas"}</span>
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
            {lista.map((t) => {
              const ids = t.archivos.filter((a) => !a.borrada && a.url).map((a) => a.id);
              const marcada = ids.length > 0 && ids.every((id) => elegidas.has(id));
              const borradas = t.archivos.filter((a) => a.borrada).length;
              return (
                <div key={t.clave} className={`group relative overflow-hidden rounded-xl border bg-panel transition ${marcada ? "border-acento" : "border-borde hover:border-suave/40"}`}>
                  {ids.length > 0 && <Casilla marcada={marcada} onChange={() => alternar(t)} etiqueta={`Seleccionar historias de @${t.usuario}`} />}
                  <button type="button" onClick={() => abrirPanel(t)} aria-label={`Ver historias de @${t.usuario}`} className="block w-full text-left">
                    <div className="relative aspect-[9/16] bg-black">
                      {t.portada ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={t.portada} alt="" loading="lazy" className="size-full object-cover transition group-hover:opacity-90" />
                      ) : (
                        <div className="grid size-full place-items-center px-2 text-center text-[11px] text-tenue">Descargadas y borradas de la nube</div>
                      )}
                      {/* Rayitas arriba como en Instagram: una por historia */}
                      {t.archivos.length > 1 && (
                        <div aria-hidden="true" className="absolute inset-x-1.5 top-1 flex gap-0.5">
                          {t.archivos.slice(0, 20).map((a) => (
                            <span key={a.id} className="h-0.5 flex-1 rounded-full bg-white/70" />
                          ))}
                        </div>
                      )}
                      <span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                        {t.archivos.length} {t.archivos.length === 1 ? "historia" : "historias"}
                        {borradas ? ` · ${borradas} borradas` : ""}
                      </span>
                      {t.activa && <span className="absolute right-2 top-2 rounded-md bg-acento px-1.5 py-0.5 text-[10px] font-semibold text-black">Activa</span>}
                    </div>
                    <div className="flex items-center gap-1.5 p-2 text-xs">
                      {t.foto && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={t.foto} alt="" className="size-4 rounded-full object-cover" />
                      )}
                      <span className="truncate">@{t.usuario}</span>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}
