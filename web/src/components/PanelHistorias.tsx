"use client";

import { useEffect, useState } from "react";
import { useBloquearScroll } from "@/lib/bloquearScroll";
import type { HistoriaVisor } from "./VisorHistorias";

// Ventana flotante con todas las historias de una cuenta en un día, una al lado de la otra,
// para verlas de un vistazo (o sacar una captura) y reproducir la que quieras.
export default function PanelHistorias({
  titulo,
  foto,
  cuadros,
  onCerrar,
  onAnterior,
  onSiguiente,
  onAmpliar,
}: {
  titulo: string;
  foto: string | null;
  cuadros: HistoriaVisor[];
  onCerrar: () => void;
  onAnterior: (() => void) | null;
  onSiguiente: (() => void) | null;
  onAmpliar: (i: number) => void;
}) {
  useBloquearScroll(true);
  // Los videos se muestran como foto con ▶ (limpio para una captura) hasta que tocás uno.
  const [sonando, setSonando] = useState<Set<string>>(new Set());
  useEffect(() => setSonando(new Set()), [cuadros]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
      if (e.key === "ArrowRight" && onSiguiente) onSiguiente();
      if (e.key === "ArrowLeft" && onAnterior) onAnterior();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [onCerrar, onAnterior, onSiguiente]);

  // Que entren todas a la vista: hasta 8 en una fila; si son más, en dos o más filas.
  const n = cuadros.length;
  const porFila = n <= 8 ? n : Math.ceil(n / Math.ceil(n / 8));
  const filas = Math.ceil(n / porFila);
  const ancho = `min(calc((94vw - ${(porFila - 1) * 8}px) / ${porFila}), calc((${filas > 1 ? 80 : 74}svh / ${filas}) * 9 / 16 - 4px), 340px)`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label={titulo}>
      <button type="button" aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 cursor-default" tabIndex={-1} />
      <div className="relative flex flex-wrap items-center gap-2 px-4 pt-4 text-sm text-white sm:px-6">
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt="" className="size-7 rounded-full object-cover" />
        )}
        <span className="font-medium">{titulo}</span>
        <span className="text-xs text-white/60">
          {n} {n === 1 ? "historia" : "historias"}
        </span>
        <span className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onAnterior ?? undefined}
            disabled={!onAnterior}
            className="rounded-lg bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20 disabled:opacity-30"
          >
            ‹ Cuenta anterior
          </button>
          <button
            type="button"
            onClick={onSiguiente ?? undefined}
            disabled={!onSiguiente}
            className="rounded-lg bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20 disabled:opacity-30"
          >
            Cuenta siguiente ›
          </button>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="grid size-9 place-items-center rounded-full bg-white/10 text-xl hover:bg-white/20">
            ×
          </button>
        </span>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4 sm:px-6">
        <ol className="pointer-events-none flex flex-wrap justify-center gap-2" aria-label="Historias">
          {cuadros.map((c, i) => (
            <li key={c.id} className="pointer-events-auto flex flex-col gap-1" style={{ width: ancho }}>
              <div className="relative overflow-hidden rounded-lg bg-black">
                {c.borrada || (!c.imagen && !c.video) ? (
                  <div className="grid aspect-[9/16] w-full place-items-center px-2 text-center text-[11px] text-white/50">Descargada y borrada de la nube</div>
                ) : c.video && sonando.has(c.id) ? (
                  <video src={c.video} poster={c.imagen ?? undefined} controls autoPlay playsInline className="aspect-[9/16] w-full bg-black object-cover" />
                ) : c.video ? (
                  <button
                    type="button"
                    onClick={() => setSonando((v) => new Set(v).add(c.id))}
                    aria-label={`Reproducir historia ${i + 1}`}
                    className="group relative block w-full"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.imagen ?? ""} alt={`Historia ${i + 1}`} className="aspect-[9/16] w-full object-cover" />
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="grid size-11 place-items-center rounded-full bg-black/55 text-lg text-white transition group-hover:bg-black/75">▶</span>
                    </span>
                  </button>
                ) : (
                  <button type="button" onClick={() => onAmpliar(i)} aria-label={`Ver historia ${i + 1} en grande`} className="block w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.imagen ?? ""} alt={`Historia ${i + 1}`} className="aspect-[9/16] w-full object-cover" />
                  </button>
                )}
                <span className="pointer-events-none absolute left-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-black/70 text-[10px] font-semibold text-white">{i + 1}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-white/60">
                <span>
                  {c.hora} · {c.video ? "video" : "imagen"}
                </span>
                {!c.borrada && (
                  <button type="button" onClick={() => onAmpliar(i)} className="hover:text-white">
                    Ampliar
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
