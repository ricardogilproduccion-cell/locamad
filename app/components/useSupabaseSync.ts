"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorSubida, getSupabase, subirFotoDataUrl, supabaseConfigurado } from "@/lib/supabase";
import { esFotoDataUrl, filaDesdeSupabase, firmaFila, type FilaLocation } from "@/lib/supabase-mapeo";
import { CLAVE_FIRMAS_SUPABASE, CLAVE_PENDIENTES } from "@/lib/limpieza-navegador";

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
  /** Filas recibidas de Supabase (lectura inicial o consulta periódica). */
  alRecibir: (filas: FilaLocation[]) => void;
  alEliminar: (id: string) => void;
  /** Ids que el servidor tiene anotados como eliminados: hay que descartarlos también de la copia local. */
  alEliminadasEnServidor?: (ids: string[]) => void;
  /** Sustituye en el estado local las fotos base64 por sus URLs de Storage. */
  alSubirFotos: (id: string, fotos: string[]) => void;
  avisar: (mensaje: string, tipo?: "exito" | "error" | "aviso" | "info") => void;
}

const RETARDO_ENVIO_MS = 1200;
const REINTENTO_MS = 30000;
const CONSULTA_MS = 20000;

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
  const [detalleError, setDetalleError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);

  const soloLectura = estado === "solo-lectura";
  const ultimas = useRef(opciones);
  const firmas = useRef<Map<string, string> | null>(null);
  const enCurso = useRef(false);
  const avisadoEsquema = useRef(false);
  const estadoPrevio = useRef<EstadoSync>(estado);
  const cacheFotos = useRef(new Map<string, string>());
  // Huellas de la última lectura del servidor, para detectar cambios y borrados.
  const vistas = useRef<Map<string, string> | null>(null);
  // Filas recién aplicadas desde Supabase: cuando el estado local las refleje, se da por sincronizada su vista local.
  const recienAplicadas = useRef(new Set<string>());
  // Avisos de conexión: como mucho uno cada 5 minutos, y el de "recuperada" solo tras haber avisado del corte.
  const ultimoAvisoCorte = useRef(0);
  const avisadoCorte = useRef(false);
  const detalleRef = useRef<string | null>(null);

  useEffect(() => {
    ultimas.current = opciones;
    detalleRef.current = detalleError;
  });

  // Quien solo consulta recibe filas recortadas: sus firmas viven en memoria para no estropear las de gestión.
  const firmasActuales = useCallback(() => {
    if (!firmas.current) firmas.current = ultimas.current.puedeEscribir ? leerFirmas() : new Map();
    return firmas.current;
  }, []);

  const guardarFirmas = useCallback(() => {
    if (!ultimas.current.puedeEscribir) return;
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

  // Lo que el servidor da por eliminado se descarta también de la copia local (y sus firmas).
  const avisarEliminadas = useCallback(
    (bruto: unknown) => {
      if (!Array.isArray(bruto)) return;
      const ids = bruto.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 100);
      if (ids.length === 0) return;
      for (const id of ids) firmasActuales().delete(id);
      guardarFirmas();
      ultimas.current.alEliminadasEnServidor?.(ids);
    },
    [firmasActuales, guardarFirmas],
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
        ultimas.current.avisar(
          `Sin conexión con Supabase${detalleRef.current ? ` (${detalleRef.current})` : ""}: los cambios se guardan en este navegador y se enviarán al recuperarla.`,
          "aviso",
        );
      }
    } else if (estado === "conectado" && avisadoCorte.current) {
      avisadoCorte.current = false;
      ultimas.current.avisar("Conexión recuperada: cambios sincronizados.", "exito");
    }
  }, [estado]);

  // ---------- Lectura inicial + consulta periódica al servidor ----------
  useEffect(() => {
    if (!supabaseConfigurado || !opciones.activo) return;
    let vigente = true;
    let leyendo = false;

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

    const fallo = (detalle: string) => {
      console.error("Supabase: no se pudo leer el catálogo.", detalle);
      setDetalleError(detalle);
      setEstado("sin-conexion");
    };

    const leer = async () => {
      if (leyendo || document.hidden) return;
      leyendo = true;
      try {
        const respuesta = await fetch("/api/supabase/localizaciones", { cache: "no-store" });
        const cuerpo = (await respuesta.json().catch(() => ({}))) as { filas?: unknown[]; eliminadas?: unknown; error?: string };
        if (!vigente) return;
        if (!respuesta.ok || !Array.isArray(cuerpo.filas)) {
          fallo(cuerpo.error ?? `HTTP ${respuesta.status}`);
          return;
        }
        avisarEliminadas(cuerpo.eliminadas);
        const filas = cuerpo.filas.map(filaDesdeSupabase).filter((fila): fila is FilaLocation => fila !== null);
        const actuales = new Map(filas.map((fila) => [fila.id, firmaFila(fila)]));
        const previas = vistas.current;
        vistas.current = actuales;
        // La primera vez se aplica todo; después, solo lo que ha cambiado desde la lectura anterior.
        aplicar(previas ? filas.filter((fila) => previas.get(fila.id) !== actuales.get(fila.id)) : filas);
        // Borradas en otro dispositivo (si la respuesta llegó recortada no se puede saber).
        if (previas && cuerpo.filas.length < 1000) {
          for (const id of previas.keys()) {
            if (actuales.has(id) || pendiente(id)) continue;
            firmasActuales().delete(id);
            guardarFirmas();
            ultimas.current.alEliminar(id);
          }
        }
        setDetalleError(null);
        setEstado((actual) => (actual === "solo-lectura" ? actual : "conectado"));
      } catch {
        if (vigente) fallo("sin respuesta");
      } finally {
        leyendo = false;
      }
    };

    void leer();
    const intervalo = window.setInterval(() => void leer(), CONSULTA_MS);
    const alVolver = () => void leer();
    window.addEventListener("focus", alVolver);
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      vigente = false;
      window.clearInterval(intervalo);
      window.removeEventListener("focus", alVolver);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [opciones.activo, intento, firmasActuales, guardarFirmas, pendiente, avisarEliminadas]);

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

  // Deja anotado qué fichas siguen sin subir: la limpieza del navegador no las toca (ver lib/limpieza-navegador.ts).
  useEffect(() => {
    if (!supabaseConfigurado || !opciones.activo || !opciones.puedeEscribir) return;
    const sinSubir = opciones.registros.filter((r) => firmasActuales().get(r.id) !== firmaFila(r.fila)).map((r) => r.id);
    try {
      window.localStorage.setItem(CLAVE_PENDIENTES, JSON.stringify(sinSubir));
    } catch {
      // Sin almacenamiento no queda nada que proteger.
    }
  }, [opciones.activo, opciones.puedeEscribir, opciones.registros, subiendo, estado, firmasActuales]);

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
        if (respuesta.status === 409) {
          // Faltan columnas en Supabase: no es un fallo de red. Se avisa una vez y los datos siguen a salvo en local.
          if (!avisadoEsquema.current) {
            avisadoEsquema.current = true;
            ultimas.current.avisar("Faltan columnas en Supabase: ejecuta supabase_schema_update.sql en el SQL Editor. Tus datos siguen guardados en este navegador.", "aviso");
          }
          setEstado("sin-conexion");
          return;
        }
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const resultado = (await respuesta.json().catch(() => ({}))) as { eliminadas?: unknown };
        avisarEliminadas(resultado.eliminadas);

        for (const fila of filas.slice(0, 25)) firmasActuales().set(fila.id, firmaFila(fila));
        guardarFirmas();
        setEstado("conectado");
        // Otra vuelta si quedan pendientes: más de 25, o cambios hechos mientras este envío estaba en curso (su
        // temporizador se descartó al encontrarlo ocupado y, sin esto, no se enviarían hasta el siguiente cambio).
        if (filas.length > 25 || ultimas.current.registros.some((r) => firmasActuales().get(r.id) !== firmaFila(r.fila))) {
          setIntento((n) => n + 1);
        }
      } catch (error) {
        setEstado(error instanceof ErrorSubida && [401, 403, 503].includes(error.status) ? "solo-lectura" : "sin-conexion");
      } finally {
        enCurso.current = false;
        setSubiendo(false);
      }
    }, RETARDO_ENVIO_MS);

    return () => window.clearTimeout(temporizador);
  }, [opciones.activo, opciones.puedeEscribir, opciones.registros, soloLectura, intento, firmasActuales, guardarFirmas, avisarEliminadas]);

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

  return { estado, subiendo, reintentar, detalleError };
}
