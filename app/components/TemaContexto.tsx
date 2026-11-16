"use client";

import { useCallback, useSyncExternalStore } from "react";

export const CLAVE_TEMA = "locamad-tema";

// El atributo data-theme en <html> es la fuente de verdad: un script en el <head> lo fija antes
// del primer pintado (para evitar el parpadeo) y este módulo lo mantiene y lo persiste.
const oyentes = new Set<() => void>();
const suscribir = (aviso: () => void) => {
  oyentes.add(aviso);
  return () => {
    oyentes.delete(aviso);
  };
};
const esOscuroAhora = () => document.documentElement.getAttribute("data-theme") === "dark";
const esOscuroServidor = () => false;

export function useTemaOscuro() {
  const oscuro = useSyncExternalStore(suscribir, esOscuroAhora, esOscuroServidor);

  const fijarOscuro = useCallback((activar: boolean) => {
    if (activar) document.documentElement.setAttribute("data-theme", "dark");
    else document.documentElement.removeAttribute("data-theme");
    try {
      window.localStorage.setItem(CLAVE_TEMA, activar ? "dark" : "light");
    } catch {
      // Sin almacenamiento: el tema solo dura mientras la pestaña esté abierta.
    }
    oyentes.forEach((aviso) => aviso());
  }, []);

  return { oscuro, fijarOscuro };
}
