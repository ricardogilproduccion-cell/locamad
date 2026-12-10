"use client";

import { useEffect, useState } from "react";
import { sesionPerdida, sesionVencida } from "@/lib/sesion-local";
import { EVENTO_SESION_RECHAZADA, anotarCaducidad, caducidadAnotada, consultarSesion } from "./sesionLocal";

const MINIMO_MS = 5000;
const MAXIMO_MS = 2 ** 31 - 1;

/**
 * Vigila la sesión mientras la app está abierta: a la hora de caducar, al volver a la pestaña, al recuperar la red y
 * cuando el servidor rechaza una petición. Devuelve true cuando ya no hay derecho a ver la copia local.
 * `caducaServidor` es null cuando no hay sesión (nada que vigilar).
 */
export function useCaducidadSesion(caducaServidor: number | null): boolean {
  const [perdida, setPerdida] = useState(false);

  useEffect(() => {
    if (caducaServidor === null) return;
    let vigente = true;
    let temporizador: number | undefined;
    // Una copia antigua de la página trae una hora anterior a la ya anotada: vale la más reciente.
    void anotarCaducidad(Math.max(caducaServidor, caducidadAnotada() ?? 0));

    const programar = () => {
      window.clearTimeout(temporizador);
      const falta = (caducidadAnotada() ?? caducaServidor) - Date.now();
      temporizador = window.setTimeout(() => void comprobar(false), Math.min(MAXIMO_MS, Math.max(MINIMO_MS, falta)));
    };
    const comprobar = async (rechazada: boolean) => {
      const vencida = sesionVencida(caducidadAnotada() ?? caducaServidor, Date.now());
      if (!vencida && !rechazada) return programar();
      const estado = await consultarSesion();
      if (!vigente) return;
      if (sesionPerdida(estado, vencida)) setPerdida(true);
      else programar();
    };

    const alVolver = () => {
      if (!document.hidden) void comprobar(false);
    };
    const alRechazar = () => void comprobar(true);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    window.addEventListener("online", alVolver);
    window.addEventListener(EVENTO_SESION_RECHAZADA, alRechazar);
    void comprobar(false);

    return () => {
      vigente = false;
      window.clearTimeout(temporizador);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
      window.removeEventListener("online", alVolver);
      window.removeEventListener(EVENTO_SESION_RECHAZADA, alRechazar);
    };
  }, [caducaServidor]);

  return perdida;
}
