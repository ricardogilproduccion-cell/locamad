"use client";

import { useCallback, useSyncExternalStore } from "react";

export type VistaPantalla = "dividida" | "tablero" | "galeria" | "comparador" | "jornada" | "mapa";

export const CLAVE_VISTA = "locamad-vista";
const VISTAS: readonly VistaPantalla[] = ["dividida", "tablero", "galeria", "comparador", "jornada", "mapa"];

// La vista elegida vive en localStorage; el servidor y la hidratación usan siempre "dividida".
const oyentes = new Set<() => void>();
const suscribir = (aviso: () => void) => {
  oyentes.add(aviso);
  window.addEventListener("storage", aviso);
  return () => {
    oyentes.delete(aviso);
    window.removeEventListener("storage", aviso);
  };
};

let elegidaEnSesion: VistaPantalla | null = null;

const leerVista = (): VistaPantalla => {
  if (elegidaEnSesion) return elegidaEnSesion;
  try {
    const guardada = window.localStorage.getItem(CLAVE_VISTA);
    return VISTAS.find((vista) => vista === guardada) ?? "dividida";
  } catch {
    return "dividida";
  }
};
const vistaServidor = (): VistaPantalla => "dividida";

/** Modo de visualización de escritorio/tablet: listado + mapa, galería a pantalla completa o solo mapa. */
export function useVistaPantalla() {
  const vista = useSyncExternalStore(suscribir, leerVista, vistaServidor);

  const fijarVista = useCallback((nueva: VistaPantalla) => {
    elegidaEnSesion = nueva;
    try {
      window.localStorage.setItem(CLAVE_VISTA, nueva);
    } catch {
      // Sin almacenamiento: la vista solo se conserva durante la sesión.
    }
    oyentes.forEach((aviso) => aviso());
  }, []);

  return { vista, fijarVista };
}
