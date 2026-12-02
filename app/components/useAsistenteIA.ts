"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { CLAVE_IA, bloquearIA, borrarConfigIA, guardarConfigIA, leerConfigIA, type ConfigIA } from "@/lib/asistente-ia";
import { CLAVE_CIERRE } from "@/lib/limpieza-navegador";
import { puedeUsarIA } from "@/lib/roles";

// La clave vive en localStorage: se lee como un almacén externo. Los cambios de otras pestañas llegan por el evento
// `storage`; los de esta, por un aviso propio.
const AVISO_PROPIO = "locamad-asistente-ia";
const avisar = () => window.dispatchEvent(new Event(AVISO_PROPIO));

function suscribir(alCambiar: () => void) {
  const alAlmacen = (evento: StorageEvent) => {
    if (evento.key === null || evento.key === CLAVE_IA || evento.key === CLAVE_CIERRE) alCambiar();
  };
  window.addEventListener("storage", alAlmacen);
  window.addEventListener(AVISO_PROPIO, alCambiar);
  return () => {
    window.removeEventListener("storage", alAlmacen);
    window.removeEventListener(AVISO_PROPIO, alCambiar);
  };
}

const instantanea = () => {
  try {
    return window.localStorage.getItem(CLAVE_IA);
  } catch {
    return null;
  }
};

/**
 * Estado del Asistente IA. Solo Producción y Administración fuera de la vista de cliente: en cualquier otro caso no
 * hay interfaz, no se hacen llamadas y la clave que hubiera en este navegador se borra.
 */
export function useAsistenteIA({ rol, vistaCliente }: { rol?: string | null; vistaCliente: boolean }) {
  const permitido = puedeUsarIA(rol) && !vistaCliente;
  const guardada = useSyncExternalStore(suscribir, instantanea, () => null);
  // El texto guardado se interpreta con el mismo validador que usan las llamadas.
  const config = useMemo(() => (permitido && guardada !== null ? leerConfigIA() : null), [permitido, guardada]);

  useEffect(() => {
    bloquearIA(!permitido);
    if (!permitido) borrarConfigIA();
  }, [permitido]);

  const guardar = useCallback(
    (nueva: ConfigIA) => {
      if (!permitido || !guardarConfigIA(nueva)) return false;
      avisar();
      return true;
    },
    [permitido],
  );

  const borrar = useCallback(() => {
    borrarConfigIA();
    avisar();
  }, []);

  return { permitido, config, guardar, borrar };
}
