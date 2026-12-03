"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { debeRefrescarCampo, urlsParaCampo, type EstadoCampo } from "@/lib/cache-campo";
import { guardarProyectoParaCampo, hayCacheDelNavegador, leerCampoGuardado } from "./cacheCampo";

interface Opciones {
  /** Sesión iniciada y datos cargados. */
  activo: boolean;
  enLinea: boolean;
  proyectoId: string;
  /** Fotos de cada ficha del proyecto activo, en su orden (la primera es la portada). */
  fotosPorFicha: ReadonlyArray<readonly string[]>;
  jornadas: number;
  /** Aviso discreto al terminar un guardado manual. */
  alTerminar: (texto: string) => void;
}

/**
 * Caché de campo del proyecto activo: guarda las fotos para verlas sin red, recuerda cuándo se hizo y, si ya se había
 * guardado ese proyecto, lo refresca solo en segundo plano (como mucho una vez cada pocas horas y nunca con «ahorro de datos»).
 */
export function useCampo({ activo, enLinea, proyectoId, fotosPorFicha, jornadas, alTerminar }: Opciones) {
  const [guardado, setGuardado] = useState<EstadoCampo | null>(null);
  const [progreso, setProgreso] = useState<{ hechas: number; total: number } | null>(null);
  const ocupado = useRef(false);
  // Lo último que ven los temporizadores, sin reiniciarlos con cada cambio.
  const ultimo = useRef({ fotosPorFicha, jornadas, proyectoId, enLinea, alTerminar });
  useEffect(() => {
    ultimo.current = { fotosPorFicha, jornadas, proyectoId, enLinea, alTerminar };
  });

  useEffect(() => {
    const id = window.setTimeout(() => setGuardado(leerCampoGuardado()), 0);
    return () => window.clearTimeout(id);
  }, [activo]);

  const ejecutar = useCallback(async (silencioso: boolean) => {
    const { fotosPorFicha: fichas, jornadas: nJornadas, proyectoId: id, enLinea: conexion, alTerminar: avisar } = ultimo.current;
    if (ocupado.current || !conexion || id === "todos" || !hayCacheDelNavegador()) return;
    ocupado.current = true;
    try {
      const urls = urlsParaCampo(fichas, window.location.origin);
      if (!silencioso) setProgreso({ hechas: 0, total: urls.length });
      const resultado = await guardarProyectoParaCampo({
        proyectoId: id,
        urls,
        fichas: fichas.length,
        jornadas: nJornadas,
        alProgreso: silencioso ? undefined : (hechas, total) => setProgreso({ hechas, total }),
      });
      setGuardado(leerCampoGuardado());
      if (!silencioso) avisar(resultado.fallidas > 0 ? `Proyecto guardado para campo. ${resultado.fallidas} fotos no se pudieron guardar.` : "Proyecto guardado para trabajar sin conexión.");
    } catch (error) {
      if (!silencioso) avisar(error instanceof Error ? error.message : "No se pudo guardar el proyecto para trabajar sin conexión.");
    } finally {
      ocupado.current = false;
      setProgreso(null);
    }
  }, []);

  // Refresco automático: solo de un proyecto ya guardado, pasado el plazo, con conexión y sin «ahorro de datos».
  useEffect(() => {
    if (!activo || !enLinea || !debeRefrescarCampo(guardado, proyectoId, new Date())) return;
    const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conexion?.saveData) return;
    const id = window.setTimeout(() => void ejecutar(true), 4000);
    return () => window.clearTimeout(id);
  }, [activo, enLinea, proyectoId, guardado, ejecutar]);

  return {
    /** Lo guardado para el proyecto activo (null si no se ha guardado o es de otro proyecto). */
    guardado: guardado && guardado.proyectoId === proyectoId ? guardado : null,
    algoGuardado: guardado,
    progreso,
    guardar: () => ejecutar(false),
  };
}
