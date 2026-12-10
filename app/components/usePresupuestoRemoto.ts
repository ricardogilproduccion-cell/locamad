"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { CLAVE_PRESUPUESTOS_PENDIENTES, leerJson } from "@/lib/limpieza-navegador";
import { avisarSesionRechazada } from "./sesionLocal";

const RETARDO_MS = 800;

/** Anota qué presupuestos siguen sin confirmar: la limpieza por sesión caducada no los borra. */
function marcarPendiente(id: string, pendiente: boolean) {
  const previo = leerJson(CLAVE_PRESUPUESTOS_PENDIENTES);
  const ids = new Set(Array.isArray(previo) ? previo.map(String) : []);
  if (pendiente) ids.add(id);
  else ids.delete(id);
  try {
    window.localStorage.setItem(CLAVE_PRESUPUESTOS_PENDIENTES, JSON.stringify([...ids]));
  } catch {
    // Sin almacenamiento no queda nada que proteger.
  }
}

const direccion = (proyectoId: string) => `/api/proyectos/${encodeURIComponent(proyectoId)}/presupuesto`;

/**
 * Mantiene el presupuesto objetivo guardado en el proyecto (base de datos principal). Los proyectos creados solo en
 * este navegador, o sin conexión, siguen usando el almacenamiento local.
 */
export function usePresupuestoRemoto({
  proyectoId,
  activo,
  proyectosServidor,
  valores,
  fijarValores,
  alFallar,
}: {
  proyectoId: string;
  /** Sesión con rol de gestión y datos locales ya cargados. */
  activo: boolean;
  proyectosServidor: readonly string[];
  valores: Record<string, number>;
  fijarValores: Dispatch<SetStateAction<Record<string, number>>>;
  alFallar: () => void;
}) {
  const [enProyecto, setEnProyecto] = useState<string | null>(null);
  const pendientes = useRef(new Map<string, number>());
  const valoresRef = useRef(valores);
  const alFallarRef = useRef(alFallar);
  useEffect(() => {
    valoresRef.current = valores;
    alFallarRef.current = alFallar;
  });
  const enServidor = activo && proyectosServidor.includes(proyectoId);

  const enviar = useCallback((id: string, maximo: number | null) => {
    window.clearTimeout(pendientes.current.get(id));
    marcarPendiente(id, true);
    // El panel guarda con cada pulsación: se envía cuando se deja de escribir.
    pendientes.current.set(
      id,
      window.setTimeout(async () => {
        try {
          const respuesta = await fetch(direccion(id), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ maximo }) });
          if (respuesta.status === 401) avisarSesionRechazada();
          if (!respuesta.ok) throw new Error(String(respuesta.status));
          marcarPendiente(id, false);
          setEnProyecto(id);
        } catch {
          setEnProyecto(null);
          alFallarRef.current();
        } finally {
          pendientes.current.delete(id);
        }
      }, RETARDO_MS),
    );
  }, []);

  useEffect(() => {
    if (!enServidor) return;
    let vigente = true;
    const traer = async () => {
      try {
        const respuesta = await fetch(direccion(proyectoId), { cache: "no-store" });
        if (!respuesta.ok) return;
        const { registrado, maximo } = (await respuesta.json()) as { registrado?: boolean; maximo?: number | null };
        // Un cambio recién hecho aquí manda sobre lo leído.
        if (!vigente || pendientes.current.has(proyectoId)) return;
        if (!registrado) {
          // Primera vez: se sube el que ya se hubiera fijado en este navegador.
          const local = valoresRef.current[proyectoId];
          if (local !== undefined) enviar(proyectoId, local);
          return;
        }
        setEnProyecto(proyectoId);
        fijarValores((actuales) => {
          const nuevo = typeof maximo === "number" ? maximo : undefined;
          if (actuales[proyectoId] === nuevo) return actuales;
          const copia = { ...actuales };
          if (nuevo === undefined) delete copia[proyectoId];
          else copia[proyectoId] = nuevo;
          return copia;
        });
      } catch {
        // Sin conexión: se muestra el valor guardado en este navegador.
      }
    };
    void traer();
    window.addEventListener("focus", traer);
    return () => {
      vigente = false;
      window.removeEventListener("focus", traer);
    };
  }, [enServidor, proyectoId, fijarValores, enviar]);

  const fijar = useCallback(
    (id: string, maximo: number | null) => {
      fijarValores((actuales) => {
        const copia = { ...actuales };
        if (maximo === null) delete copia[id];
        else copia[id] = maximo;
        return copia;
      });
      if (activo && proyectosServidor.includes(id)) enviar(id, maximo);
    },
    [activo, proyectosServidor, enviar, fijarValores],
  );

  return { fijar, guardadoEnProyecto: enServidor && enProyecto === proyectoId };
}
