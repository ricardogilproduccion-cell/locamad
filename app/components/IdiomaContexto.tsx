"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { CLAVE_IDIOMA, crearTraductor, leerIdiomaGuardado, localeDe, type Idioma, type Traductor } from "@/lib/i18n";

interface ValorIdioma {
  idioma: Idioma;
  locale: string;
  t: Traductor;
  setIdioma: (idioma: Idioma) => void;
}

const IdiomaContext = createContext<ValorIdioma>({
  idioma: "es",
  locale: "es-ES",
  t: crearTraductor("es"),
  setIdioma: () => undefined,
});

// El idioma vive en localStorage; useSyncExternalStore evita desajustes de hidratación
// (el servidor siempre pinta en español y el cliente se actualiza tras montar).
const oyentes = new Set<() => void>();
const suscribir = (aviso: () => void) => {
  oyentes.add(aviso);
  window.addEventListener("storage", aviso);
  return () => {
    oyentes.delete(aviso);
    window.removeEventListener("storage", aviso);
  };
};
const instantaneaServidor = (): Idioma => "es";
// Respaldo en memoria por si el almacenamiento del navegador no está disponible.
let elegidoEnSesion: Idioma | null = null;
const instantaneaCliente = (): Idioma => elegidoEnSesion ?? leerIdiomaGuardado();

export function IdiomaProvider({ children }: { children: ReactNode }) {
  const idioma = useSyncExternalStore(suscribir, instantaneaCliente, instantaneaServidor);

  useEffect(() => {
    document.documentElement.lang = idioma;
  }, [idioma]);

  const setIdioma = useCallback((nuevo: Idioma) => {
    elegidoEnSesion = nuevo;
    try {
      window.localStorage.setItem(CLAVE_IDIOMA, nuevo);
    } catch {
      // Sin almacenamiento disponible: el cambio no se conserva entre visitas.
    }
    oyentes.forEach((aviso) => aviso());
  }, []);

  const valor = useMemo(
    () => ({ idioma, locale: localeDe(idioma), t: crearTraductor(idioma), setIdioma }),
    [idioma, setIdioma],
  );

  return <IdiomaContext.Provider value={valor}>{children}</IdiomaContext.Provider>;
}

export const useIdioma = () => useContext(IdiomaContext);

/** Idioma elegido en este navegador, también en pantallas que se pintan fuera de IdiomaProvider (el login). */
export const useIdiomaGuardado = () => useSyncExternalStore(suscribir, instantaneaCliente, instantaneaServidor);
