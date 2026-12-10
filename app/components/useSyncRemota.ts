"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { primerLote } from "@/lib/lotes-sync";
import { avisarSesionRechazada } from "./sesionLocal";

export interface ElementoSync {
  clave: string;
  payload: unknown;
}

interface Opciones {
  /** Supabase configurado, rol de gestión y datos locales ya cargados. */
  activo: boolean;
  items: readonly ElementoSync[];
  endpoint: string;
  /** Clave de localStorage donde se recuerdan las firmas ya enviadas (evita reenviar lo que no ha cambiado). */
  claveFirmas: string;
  /** Se llama (una vez por intento) si el servidor indica que falta una tabla o columna. */
  alFallarEsquema?: () => void;
}

const RETARDO_MS = 1500;
const LOTE = 20;

const leerFirmas = (clave: string): Map<string, string> => {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(clave) ?? "{}") as Record<string, unknown>;
    return new Map(Object.entries(bruto).filter((par): par is [string, string] => typeof par[1] === "string"));
  } catch {
    return new Map();
  }
};

/**
 * Envía a una ruta de /api/supabase/* los elementos nuevos o modificados (proyectos, jornadas…), con retardo y sin
 * bloquear la interfaz. Si no hay red, sesión o tabla, los datos siguen en localStorage y se reintentan al cambiar algo.
 */
export function useSyncRemota({ activo, items, endpoint, claveFirmas, alFallarEsquema }: Opciones) {
  const firmas = useRef<Map<string, string> | null>(null);
  const alFallarRef = useRef(alFallarEsquema);
  const [intento, setIntento] = useState(0);
  const [fallo, setFallo] = useState(false);
  const ultimos = useRef(items);
  useEffect(() => {
    alFallarRef.current = alFallarEsquema;
    ultimos.current = items;
  });

  const firmasActuales = useCallback(() => {
    if (!firmas.current) firmas.current = leerFirmas(claveFirmas);
    return firmas.current;
  }, [claveFirmas]);

  const guardarFirmas = useCallback(() => {
    try {
      window.localStorage.setItem(claveFirmas, JSON.stringify(Object.fromEntries(firmas.current ?? [])));
    } catch {
      // Sin almacenamiento: se reenviará en la próxima sesión.
    }
  }, [claveFirmas]);

  /** Envía los elementos indicados y devuelve cuántos se guardaron en Supabase. */
  const enviar = useCallback(
    async (lista: readonly ElementoSync[]): Promise<number> => {
      let enviados = 0;
      for (let i = 0; i < lista.length; ) {
        const lote = primerLote(lista.slice(i), (elemento) => elemento.payload, LOTE);
        i += lote.length;
        try {
          const respuesta = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: lote.map((elemento) => elemento.payload) }),
          });
          if (respuesta.status === 401) avisarSesionRechazada();
          const resultado = (await respuesta.json().catch(() => ({}))) as { ok?: boolean; motivo?: string };
          if (respuesta.ok && resultado.ok) {
            for (const elemento of lote) firmasActuales().set(elemento.clave, JSON.stringify(elemento.payload));
            enviados += lote.length;
          } else {
            if (resultado.motivo === "sin-tabla" || resultado.motivo === "sin-columna") alFallarRef.current?.();
            break;
          }
        } catch {
          break; // sin conexión: se reintenta con el siguiente cambio
        }
      }
      guardarFirmas();
      setFallo(enviados < lista.length);
      // Algo cambiado mientras el envío estaba en curso podría darse ya por enviado: se vuelve a comparar.
      const cambiadoEnVuelo = lista.some((elemento) => {
        const actual = ultimos.current.find((otro) => otro.clave === elemento.clave);
        return actual && JSON.stringify(actual.payload) !== JSON.stringify(elemento.payload);
      });
      if (enviados > 0 && cambiadoEnVuelo) setIntento((n) => n + 1);
      return enviados;
    },
    [endpoint, firmasActuales, guardarFirmas],
  );

  useEffect(() => {
    if (!activo) return;
    const pendientes = items.filter((elemento) => firmasActuales().get(elemento.clave) !== JSON.stringify(elemento.payload));
    if (pendientes.length === 0) return;
    const temporizador = window.setTimeout(() => void enviar(pendientes), RETARDO_MS);
    return () => window.clearTimeout(temporizador);
  }, [activo, items, enviar, firmasActuales, intento]);

  /** Fuerza el envío de todo (migración en un clic). */
  const enviarTodo = useCallback(() => enviar(items), [enviar, items]);

  /** Olvida un elemento (p. ej. al borrar el proyecto) para que no quede su firma. */
  const olvidar = useCallback(
    (clave: string) => {
      firmasActuales().delete(clave);
      guardarFirmas();
    },
    [firmasActuales, guardarFirmas],
  );

  const reintentar = useCallback(() => setIntento((n) => n + 1), []);

  return { enviarTodo, olvidar, reintentar, fallo };
}
