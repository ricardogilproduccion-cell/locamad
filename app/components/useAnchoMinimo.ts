"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Si la ventana mide al menos `px` de ancho. En el servidor (y al hidratar) responde que no: manda el móvil. */
export function useAnchoMinimo(px: number): boolean {
  const consulta = `(min-width: ${px}px)`;
  const suscribir = useCallback(
    (avisar: () => void) => {
      const lista = window.matchMedia(consulta);
      lista.addEventListener("change", avisar);
      return () => lista.removeEventListener("change", avisar);
    },
    [consulta],
  );
  return useSyncExternalStore(suscribir, () => window.matchMedia(consulta).matches, () => false);
}
