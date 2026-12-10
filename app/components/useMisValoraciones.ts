"use client";

// Almacén y envío de las valoraciones propias. Vive fuera de los componentes para que un envío pendiente no se pierda al
// cerrar el Lookbook o la ficha. Sin canal de envío (servidor sin clave de servicio o enlace sin firma) todo queda en
// este navegador y se enviará la próxima vez que se abra con un canal válido.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  CLAVE_MIS_VALORACIONES as CLAVE,
  CLAVE_NOMBRE_REVISOR as CLAVE_NOMBRE,
  CLAVE_REVISOR,
  conCambio,
  estaPendiente,
  leerMisValoraciones,
  miValoracion,
  pendientesDe,
  trasEnvio,
  type CambioValoracion,
  type MisValoraciones,
} from "@/lib/mis-valoraciones";

export interface CanalValoracion {
  proyecto: string;
  /** El servidor puede recibirlas. */
  envio: boolean;
  /** Firma del enlace de cliente; con sesión no hace falta. */
  firma?: string;
}

const CAMBIO = "locamad-sala:cambio";
/** Pausa tras el último cambio antes de enviar: escribir una nota no manda una petición por letra. */
const ESPERA_ENVIO_MS = 1800;

export type EstadoEnvio = "vacia" | "local" | "pendiente" | "enviando" | "enviada" | "error";

const temporizadores = new Map<string, number>();
const enCurso = new Set<string>();
const errores = new Map<string, string>();
/** Si el navegador no deja guardar, las valoraciones duran lo que la página abierta. */
let enMemoria: string | null = null;

const leer = (clave: string): string => {
  try {
    return window.localStorage.getItem(clave) ?? "";
  } catch {
    return "";
  }
};
const guardar = (clave: string, valor: string) => {
  try {
    window.localStorage.setItem(clave, valor);
    return true;
  } catch {
    return false;
  }
};

const leerBruto = () => enMemoria ?? leer(CLAVE);
const analizar = (texto: string): MisValoraciones => {
  try {
    return leerMisValoraciones(JSON.parse(texto || "{}"));
  } catch {
    return {};
  }
};
const avisar = () => window.dispatchEvent(new Event(CAMBIO));
function escribir(todas: MisValoraciones) {
  const texto = JSON.stringify(todas);
  enMemoria = guardar(CLAVE, texto) ? null : texto;
  avisar();
}

function idRevisor(): string {
  const previo = leer(CLAVE_REVISOR);
  if (/^[A-Za-z0-9-]{8,40}$/.test(previo)) return previo;
  const nuevo = typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  guardar(CLAVE_REVISOR, nuevo);
  return nuevo;
}

async function enviar(canal: CanalValoracion, id: string, firmante: string) {
  const clave = `${canal.proyecto}|${id}`;
  if (!canal.envio || enCurso.has(clave)) return;
  const entrada = miValoracion(analizar(leerBruto()), canal.proyecto, id);
  if (!estaPendiente(entrada)) return;
  enCurso.add(clave);
  errores.delete(clave);
  avisar();
  try {
    const respuesta = await fetch("/api/valoracion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        proyecto: canal.proyecto,
        localizacion: id,
        revisor: idRevisor(),
        nombre: (leer(CLAVE_NOMBRE) || firmante).trim(),
        valor: entrada.valor,
        nota: entrada.nota.trim(),
        reacciones: entrada.reacciones,
        firma: canal.firma ?? "",
      }),
    });
    const cuerpo = (await respuesta.json().catch(() => ({}))) as { error?: string };
    if (respuesta.ok) escribir(trasEnvio(analizar(leerBruto()), canal.proyecto, id, entrada.rev));
    else errores.set(clave, cuerpo.error ?? "No se pudo guardar la valoración. Inténtalo de nuevo.");
  } catch {
    errores.set(clave, "Sin conexión: no se pudo enviar. Inténtalo de nuevo.");
  } finally {
    enCurso.delete(clave);
    avisar();
    // Cambiada mientras viajaba: se manda la última versión.
    const ahora = miValoracion(analizar(leerBruto()), canal.proyecto, id);
    if (!errores.has(clave) && ahora.rev > entrada.rev) programar(canal, id, firmante);
  }
}

function programar(canal: CanalValoracion, id: string, firmante: string, espera = ESPERA_ENVIO_MS) {
  if (!canal.envio) return;
  const clave = `${canal.proyecto}|${id}`;
  window.clearTimeout(temporizadores.get(clave));
  temporizadores.set(clave, window.setTimeout(() => void enviar(canal, id, firmante), espera));
}

export function cambiarValoracion(canal: CanalValoracion, id: string, cambio: CambioValoracion, firmante = "") {
  escribir(conCambio(analizar(leerBruto()), canal.proyecto, id, cambio));
  errores.delete(`${canal.proyecto}|${id}`);
  programar(canal, id, firmante);
}

export const fijarNombreRevisor = (nombre: string) => {
  guardar(CLAVE_NOMBRE, nombre.slice(0, 40));
  avisar();
};

const suscribir = (alCambiar: () => void) => {
  window.addEventListener(CAMBIO, alCambiar);
  window.addEventListener("storage", alCambiar);
  return () => {
    window.removeEventListener(CAMBIO, alCambiar);
    window.removeEventListener("storage", alCambiar);
  };
};

/** Todas las valoraciones propias, al día en cualquier componente. */
export function useMisValoraciones(): MisValoraciones {
  const texto = useSyncExternalStore(suscribir, leerBruto, () => "");
  return useMemo(() => analizar(texto), [texto]);
}

export const useNombreRevisor = () => useSyncExternalStore(suscribir, () => leer(CLAVE_NOMBRE), () => "");

/** Estado del envío de una localización, y cómo reintentarlo. */
export function useEnvioValoracion(canal: CanalValoracion, id: string, firmante = "") {
  const todas = useMisValoraciones();
  const clave = `${canal.proyecto}|${id}`;
  const enVuelo = useSyncExternalStore(suscribir, () => enCurso.has(clave), () => false);
  const error = useSyncExternalStore(suscribir, () => errores.get(clave) ?? "", () => "");
  const entrada = miValoracion(todas, canal.proyecto, id);
  const estado: EstadoEnvio = enVuelo ? "enviando" : error ? "error" : entrada.rev === 0 ? "vacia" : !canal.envio ? "local" : estaPendiente(entrada) ? "pendiente" : "enviada";
  const reintentar = useCallback(() => {
    errores.delete(clave);
    avisar();
    programar(canal, id, firmante, 0);
  }, [canal, clave, id, firmante]);
  return { entrada, estado, error, reintentar };
}

/** Al montar (y al recuperar la conexión) se envía lo que quedó pendiente en este navegador. */
export function useVaciarPendientes(canales: readonly CanalValoracion[], firmante = "") {
  const firma = canales.map((c) => `${c.proyecto}:${c.envio}:${c.firma ?? ""}`).join(",");
  useEffect(() => {
    const vaciar = () => {
      for (const canal of canales) for (const id of pendientesDe(analizar(leerBruto()), canal.proyecto)) programar(canal, id, firmante, 300);
    };
    vaciar();
    window.addEventListener("online", vaciar);
    return () => window.removeEventListener("online", vaciar);
    // `firma` resume los canales: la lista se recrea en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, firmante]);
}
