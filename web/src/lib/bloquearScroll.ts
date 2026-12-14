"use client";

import { useEffect } from "react";

// Bloquea el scroll de la página mientras haya alguna ventana flotante abierta.
// Lleva la cuenta para que, con dos abiertas a la vez, no se destrabe antes de tiempo.
let abiertas = 0;

export function useBloquearScroll(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    abiertas++;
    document.body.style.overflow = "hidden";
    return () => {
      abiertas = Math.max(abiertas - 1, 0);
      if (abiertas === 0) document.body.style.overflow = "";
    };
  }, [activo]);
}
