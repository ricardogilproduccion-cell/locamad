"use client";

import { useEffect } from "react";
import { CACHE_PAGINAS } from "@/lib/cache-campo";
import { limpiarResiduos } from "@/lib/limpieza-navegador";
import { sesionPerdida, sesionVencida } from "@/lib/sesion-local";
import { limpiarCampo } from "./cacheCampo";
import { borrarCachesSensibles, caducidadAnotada, consultarSesion } from "./sesionLocal";

/** Borra las páginas y las fotos guardadas para uso sin conexión (se llama al cerrar sesión, para no dejar datos en el dispositivo). */
export async function limpiarPaginasOffline() {
  limpiarCampo();
  try {
    if (typeof caches !== "undefined") await caches.delete(CACHE_PAGINAS);
  } catch {
    // Sin Cache API: no hay nada que borrar.
  }
}

/**
 * La sesión ha caducado o ya no autoriza: se borra todo lo que el servidor puede volver a dar (fichas, páginas y fotos).
 * Lo que solo existe aquí, sin sincronizar, se conserva (ver lib/limpieza-navegador.ts).
 */
export async function purgarCopiaSensible() {
  limpiarResiduos({ caducada: true });
  await Promise.allSettled([limpiarPaginasOffline(), borrarCachesSensibles()]);
}

/**
 * Registra el service worker (solo en producción) y aplica sus actualizaciones solas ("autoUpdate"):
 * cuando una versión nueva toma el control se recarga la página, sin interrumpir un diálogo abierto.
 */
export default function RegistroServiceWorker() {
  // Al abrir cualquier página con una sesión ya caducada (la app estaba cerrada cuando venció) se suelta la copia local.
  useEffect(() => {
    if (!sesionVencida(caducidadAnotada(), Date.now())) return;
    void consultarSesion().then((estado) => {
      if (sesionPerdida(estado, true)) void purgarCopiaSensible();
    });
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;

    const teniaControlador = Boolean(navigator.serviceWorker.controller);
    let recargando = false;
    let temporizador: number | undefined;

    const recargarSiEsSeguro = () => {
      if (document.querySelector('[role="dialog"]')) {
        temporizador = window.setTimeout(recargarSiEsSeguro, 5000);
        return;
      }
      window.location.reload();
    };

    const alCambiarControlador = () => {
      // La primera instalación también cambia de controlador: solo recargamos si ya había uno (es una actualización).
      if (!teniaControlador || recargando) return;
      recargando = true;
      recargarSiEsSeguro();
    };
    navigator.serviceWorker.addEventListener("controllerchange", alCambiarControlador);

    let registro: ServiceWorkerRegistration | undefined;
    const buscarActualizacion = () => {
      if (document.visibilityState === "visible") void registro?.update().catch(() => undefined);
    };

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(async (reg) => {
        registro = reg;
        document.addEventListener("visibilitychange", buscarActualizacion);
        // En la primera visita la página se cargó antes de que el service worker tomara el control:
        // se guarda ahora una copia para que la app abra también sin conexión.
        if (!teniaControlador) {
          await navigator.serviceWorker.ready;
          try {
            const respuesta = await fetch(window.location.href, { credentials: "same-origin" });
            if (respuesta.ok && !respuesta.redirected) {
              await (await caches.open(CACHE_PAGINAS)).put(window.location.href, respuesta);
            }
          } catch {
            // Sin conexión justo ahora: se guardará en la próxima visita.
          }
        }
      })
      .catch(() => undefined);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", alCambiarControlador);
      document.removeEventListener("visibilitychange", buscarActualizacion);
      if (temporizador) window.clearTimeout(temporizador);
    };
  }, []);

  return null;
}
