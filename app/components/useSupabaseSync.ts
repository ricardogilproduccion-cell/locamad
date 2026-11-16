"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorSubida, getSupabase, subirFotoDataUrl, supabaseConfigurado, TABLA_LOCALIZACIONES } from "@/lib/supabase";
import { esFotoDataUrl, filaDesdeSupabase, firmaFila, type FilaLocation } from "@/lib/supabase-mapeo";

/**
 * Estado de la sincronización:
 *  - desactivado: Supabase no está configurado (la app funciona solo con localStorage).
 *  - conectando:  leyendo el catálogo remoto y abriendo el canal de tiempo real.
 *  - conectado:   sincronizado.
 *  - sin-conexion: no hay red o Supabase no responde; los cambios quedan en el navegador y se reenvían solos.
 *  - solo-lectura: se recibe el catálogo en tiempo real, pero no se pueden enviar cambios (sin sesión, sin
 *                  permiso o sin clave de servicio en el servidor).
 */
export type EstadoSync = "desactivado" | "conectando" | "conectado" | "sin-conexion" | "solo-lectura";

export interface RegistroSync {
  id: string;
  fila: FilaLocation;
}

interface Opciones {
  /** El almacén local ya se ha cargado (para no mezclar datos antes de tiempo). */
  activo: boolean;
  puedeEscribir: boolean;
  /** Localizaciones con cambios o altas locales, ya convertidas a fila. */
  registros: RegistroSync[];
  /** Filas recibidas de Supabase (lectura inicial o tiempo real). */
  alRecibir: (filas: FilaLocation[]) => void;
  alEliminar: (id: string) => void;
  /** Sustituye en el estado local las fotos base64 por sus URLs de Storage. */
  alSubirFotos: (id: string, fotos: string[]) => void;
  avisar: (mensaje: string, tipo?: "exito" | "error" | "aviso" | "info") => void;
}

export const CLAVE_FIRMAS_SUPABASE = "locamad-supabase-firmas-v1";
const RETARDO_ENVIO_MS = 1200;
const REINTENTO_MS = 30000;

const leerFirmas = (): Map<string, string> => {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(CLAVE_FIRMAS_SUPABASE) ?? "{}") as Record<string, unknown>;
    return new Map(Object.entries(bruto).filter((par): par is [string, string] => typeof par[1] === "string"));
  } catch {
    return new Map();
  }
};

export function useSupabaseSync(opciones: Opciones) {
  const [estado, setEstado] = useState<EstadoSync>(supabaseConfigurado ? "conectando" : "desactivado");
  const [subiendo, setSubiendo] = useState(false);
  const [intento, setIntento] = useState(0);

  const soloLectura = estado === "solo-lectura";
  const ultimas = useRef(opciones);
  const firmas = useRef<Map<string, string> | null>(null);
  const enCurso = useRef(false);
  const estadoPrevio = useRef<EstadoSync>(estado);
  const cacheFotos = useRef(new Map<string, string>());
  // Filas recién aplicadas desde Supabase: cuando el estado local las refleje, se da por sincronizada su vista local.
  const recienAplicadas = useRef(new Set<string>());
  // Avisos de conexión: como mucho uno cada 5 minutos, y el de "recuperada" solo tras haber avisado del corte.
  const ultimoAvisoCorte = useRef(0);
  const avisadoCorte = useRef(false);

  useEffect(() => {
    ultimas.current = opciones;
  });

  const firmasActuales = useCallback(() => {
    if (!firmas.current) firmas.current = leerFirmas();
    return firmas.current;
  }, []);

  const guardarFirmas = useCallback(() => {
    try {
      window.localStorage.setItem(CLAVE_FIRMAS_SUPABASE, JSON.stringify(Object.fromEntries(firmasActuales())));
    } catch {
      // Sin almacenamiento: solo se perderá la memoria de qué está sincronizado.
    }
  }, [firmasActuales]);

  /** Un registro local tiene cambios sin enviar si su huella difiere de la última confirmada. */
  const pendiente = useCallback(
    (id: string) => {
      const registro = ultimas.current.registros.find((r) => r.id === id);
      return Boolean(registro) && firmasActuales().get(id) !== firmaFila(registro!.fila);
    },
    [firmasActuales],
  );

  // Aviso único al perder o recuperar la conexión.
  useEffect(() => {
    const previo = estadoPrevio.current;
    estadoPrevio.current = estado;
    if (previo === estado) return;
    if (estado === "sin-conexion" && previo !== "desactivado") {
      if (Date.now() - ultimoAvisoCorte.current > 300000) {
        ultimoAvisoCorte.current = Date.now();
        avisadoCorte.current = true;
        ultimas.current.avisar("Sin conexión con Supabase: los cambios se guardan en este navegador y se enviarán al recuperarla.", "aviso");
      }
    } else if (estado === "conectado" && avisadoCorte.current) {
      avisadoCorte.current = false;
      ultimas.current.avisar("Conexión recuperada: cambios sincronizados.", "exito");
    }
  }, [estado]);

  // ---------- Lectura inicial + tiempo real ----------
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !opciones.activo) return;
    let vigente = true;

    const aplicar = (filas: FilaLocation[]) => {
      // Lo que llega de Supabase es la verdad, salvo en las localizaciones con cambios locales aún sin enviar.
      const aceptadas = filas.filter((fila) => {
        if (pendiente(fila.id)) return false;
        // Eco de nuestro propio envío (o dato ya conocido): no hace falta volver a aplicarlo.
        const local = ultimas.current.registros.find((r) => r.id === fila.id);
        const firma = firmaFila(fila);
        return !(local && firmasActuales().get(fila.id) === firma && firmaFila(local.fila) === firma);
      });
      for (const fila of filas) if (!pendiente(fila.id)) firmasActuales().set(fila.id, firmaFila(fila));
      guardarFirmas();
      if (aceptadas.length > 0) {
        for (const fila of aceptadas) recienAplicadas.current.add(fila.id);
        ultimas.current.alRecibir(aceptadas);
      }
    };

    supabase
      .from(TABLA_LOCALIZACIONES)
      .select("*")
      .then(({ data, error }) => {
        if (!vigente) return;
        if (error) {
          setEstado("sin-conexion");
          return;
        }
        aplicar((data ?? []).map(filaDesdeSupabase).filter((fila): fila is FilaLocation => fila !== null));
        setEstado((actual) => (actual === "solo-lectura" ? actual : "conectado"));
      });

    const canal = supabase
      .channel("locamad-locations")
      .on("postgres_changes", { event: "*", schema: "public", table: TABLA_LOCALIZACIONES }, (cambio) => {
        if (!vigente) return;
        if (cambio.eventType === "DELETE") {
          const id = (cambio.old as { id?: string } | null)?.id;
          if (id) {
            firmasActuales().delete(id);
            guardarFirmas();
            ultimas.current.alEliminar(id);
          }
          return;
        }
        const fila = filaDesdeSupabase(cambio.new);
        if (fila) aplicar([fila]);
      })
      .subscribe((estadoCanal) => {
        if (!vigente) return;
        if (estadoCanal === "SUBSCRIBED") setEstado((actual) => (actual === "solo-lectura" ? actual : "conectado"));
        else if (estadoCanal === "CHANNEL_ERROR" || estadoCanal === "TIMED_OUT" || estadoCanal === "CLOSED") setEstado("sin-conexion");
      });

    return () => {
      vigente = false;
      void supabase.removeChannel(canal);
    };
  }, [opciones.activo, intento, firmasActuales, guardarFirmas, pendiente]);

  // Tras aplicar una fila remota, la ficha local puede incluir valores por defecto que la fila no traía: se toma
  // esa vista local como la versión sincronizada, para no reenviarla como si fuera un cambio del usuario.
  useEffect(() => {
    if (recienAplicadas.current.size === 0) return;
    let cambiado = false;
    for (const id of [...recienAplicadas.current]) {
      const registro = opciones.registros.find((r) => r.id === id);
      if (!registro) continue;
      firmasActuales().set(id, firmaFila(registro.fila));
      recienAplicadas.current.delete(id);
      cambiado = true;
    }
    if (cambiado) guardarFirmas();
  }, [opciones.registros, firmasActuales, guardarFirmas]);

  // ---------- Envío de cambios locales (con subida de fotos a Storage) ----------
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !opciones.activo || !opciones.puedeEscribir || soloLectura) return;

    const pendientes = opciones.registros.filter((r) => firmasActuales().get(r.id) !== firmaFila(r.fila));
    if (pendientes.length === 0) return;

    const temporizador = window.setTimeout(async () => {
      if (enCurso.current) return;
      enCurso.current = true;
      setSubiendo(true);
      try {
        const filas: FilaLocation[] = [];
        for (const { id, fila } of ultimas.current.registros.filter((r) => firmasActuales().get(r.id) !== firmaFila(r.fila))) {
          let photos = fila.photos;
          if (photos.some(esFotoDataUrl)) {
            photos = await Promise.all(
              photos.map(async (foto) => {
                if (!esFotoDataUrl(foto)) return foto;
                const subida = cacheFotos.current.get(foto) ?? (await subirFotoDataUrl(foto));
                cacheFotos.current.set(foto, subida);
                return subida;
              }),
            );
            ultimas.current.alSubirFotos(id, photos);
            ultimas.current.avisar("Foto subida a Supabase Storage.", "exito");
          }
          filas.push({ ...fila, photos });
        }

        const respuesta = await fetch("/api/supabase/localizaciones", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filas: filas.slice(0, 25) }),
        });
        if (respuesta.status === 401 || respuesta.status === 403 || respuesta.status === 503) {
          setEstado("solo-lectura");
          return;
        }
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);

        for (const fila of filas.slice(0, 25)) firmasActuales().set(fila.id, firmaFila(fila));
        guardarFirmas();
        setEstado("conectado");
        // Si había más de 25 pendientes, el resto se envía en la siguiente vuelta.
        if (filas.length > 25) setIntento((n) => n + 1);
      } catch (error) {
        setEstado(error instanceof ErrorSubida && [401, 403, 503].includes(error.status) ? "solo-lectura" : "sin-conexion");
      } finally {
        enCurso.current = false;
        setSubiendo(false);
      }
    }, RETARDO_ENVIO_MS);

    return () => window.clearTimeout(temporizador);
  }, [opciones.activo, opciones.puedeEscribir, opciones.registros, soloLectura, intento, firmasActuales, guardarFirmas]);

  // ---------- Reintentos al volver la red o cada 30 s mientras no haya conexión ----------
  useEffect(() => {
    if (!supabaseConfigurado || estado !== "sin-conexion") return;
    const reintentar = () => setIntento((n) => n + 1);
    window.addEventListener("online", reintentar);
    const intervalo = window.setInterval(reintentar, REINTENTO_MS);
    return () => {
      window.removeEventListener("online", reintentar);
      window.clearInterval(intervalo);
    };
  }, [estado]);

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);

  return { estado, subiendo, reintentar };
}
