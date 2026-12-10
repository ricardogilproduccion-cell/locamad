"use client";

import { useEffect } from "react";
import { sesionPerdida, sesionVencida } from "@/lib/sesion-local";
import { purgarCopiaSensible } from "../components/RegistroServiceWorker";
import { caducidadAnotada, consultarSesion } from "../components/sesionLocal";

/**
 * Llegar al acceso sin sesión (caducada, revocada…) borra la copia local recuperable. Se confirma con el servidor: esta
 * página puede salir de la caché sin conexión con la sesión aún vigente.
 */
export default function LimpiezaSinSesion() {
  useEffect(() => {
    void consultarSesion().then((estado) => {
      if (sesionPerdida(estado, sesionVencida(caducidadAnotada(), Date.now()))) void purgarCopiaSensible();
    });
  }, []);
  return null;
}
