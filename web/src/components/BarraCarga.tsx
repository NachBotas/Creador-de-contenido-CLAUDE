"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

// Barrita arriba de todo que aparece apenas tocás un link o un filtro, y se va cuando llega la pantalla nueva.
// Así la app nunca parece "tildada" mientras espera al servidor.
export default function BarraCarga() {
  const ruta = usePathname();
  const params = useSearchParams();
  const [activa, setActiva] = useState(false);
  const [pct, setPct] = useState(0);
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null);
  const tope = useRef<ReturnType<typeof setTimeout> | null>(null);

  const terminar = () => {
    if (reloj.current) clearInterval(reloj.current);
    if (tope.current) clearTimeout(tope.current);
    setPct(100);
    setTimeout(() => {
      setActiva(false);
      setPct(0);
    }, 250);
  };

  // Llegó la pantalla nueva.
  useEffect(() => {
    terminar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruta, params]);

  useEffect(() => {
    const empezar = () => {
      if (reloj.current) clearInterval(reloj.current);
      if (tope.current) clearTimeout(tope.current);
      setActiva(true);
      setPct(8);
      // Avanza rápido al principio y cada vez más lento (nunca llega solo al 100%).
      reloj.current = setInterval(() => setPct((p) => (p < 90 ? p + (90 - p) * 0.08 : p)), 200);
      tope.current = setTimeout(terminar, 20_000);
    };
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const destino = new URL(a.href, location.href);
      if (destino.origin !== location.origin || destino.pathname.startsWith("/api/")) return;
      if (destino.pathname === location.pathname && destino.search === location.search) return;
      empezar();
    };
    // Formularios de filtros (los que cambian la dirección de la página).
    const alEnviar = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      const accion = f.getAttribute("action") ?? "";
      if ((f.method || "get").toLowerCase() === "get" && (accion === "" || accion.startsWith("/"))) empezar();
    };
    document.addEventListener("click", alClic, true);
    document.addEventListener("submit", alEnviar, true);
    return () => {
      document.removeEventListener("click", alClic, true);
      document.removeEventListener("submit", alEnviar, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!activa) return null;
  return (
    <div role="progressbar" aria-label="Cargando" aria-valuenow={Math.round(pct)} className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5">
      <div className="h-full bg-acento shadow-[0_0_8px_var(--color-acento)] transition-[width] duration-200 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}
