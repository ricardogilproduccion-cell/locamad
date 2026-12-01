// Notas sobre plano: pines colocados encima de una fotografía. Se guardan en la gestión de la localización
// (locations.extra.gestion.anotaciones), ligados a la FOTO y no a su posición, como los pies de foto.
// Por defecto son internas: solo salen hacia la vista de cliente las marcadas expresamente como visibles.
import { claveFoto } from "./pies-foto";

export const TIPOS_ANOTACION = [
  { id: "camara", etiqueta: "Cámara", color: "#1F6B4C" },
  { id: "luz", etiqueta: "Luz", color: "#C27A2C" },
  { id: "electricidad", etiqueta: "Electricidad", color: "#2F5F8F" },
  { id: "aviso", etiqueta: "Atención", color: "#A8432F" },
  { id: "nota", etiqueta: "Nota", color: "#5E5C55" },
] as const;

export type TipoAnotacion = (typeof TIPOS_ANOTACION)[number]["id"];

export const EJEMPLOS_ANOTACION = ["Posición cámara A", "Tapa de cuadro eléctrico", "Posible camión de luz", "Reflejo ventana"] as const;

export interface Anotacion {
  id: string;
  /** Posición como fracción del ancho y del alto de la foto (0–1). */
  x: number;
  y: number;
  texto: string;
  tipo: TipoAnotacion;
  interna: boolean;
}

/** Por clave de foto (ver lib/pies-foto.ts). */
export type Anotaciones = Record<string, Anotacion[]>;

export const MAX_TEXTO_ANOTACION = 60;
/** Por localización: así la ficha sincronizada se mantiene muy por debajo del límite del servidor. */
export const MAX_ANOTACIONES = 40;

const fraccion = (valor: unknown) => (typeof valor === "number" && Number.isFinite(valor) ? Math.min(1, Math.max(0, valor)) : null);

function leerUna(bruto: unknown): Anotacion | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const a = bruto as Record<string, unknown>;
  const x = fraccion(a.x);
  const y = fraccion(a.y);
  const texto = typeof a.texto === "string" ? a.texto.trim().slice(0, MAX_TEXTO_ANOTACION) : "";
  if (typeof a.id !== "string" || !a.id || a.id.length > 40 || x === null || y === null || !texto) return null;
  const tipo = TIPOS_ANOTACION.find((t) => t.id === a.tipo)?.id ?? "nota";
  // Ante la duda, interna: solo un `false` explícito la publica.
  return { id: a.id, x, y, texto, tipo, interna: a.interna !== false };
}

/** Valida lo leído del navegador, de Supabase o de una copia importada. */
export function leerAnotaciones(valor: unknown): Anotaciones {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return {};
  const salida: Anotaciones = {};
  let restantes = MAX_ANOTACIONES;
  for (const [clave, lista] of Object.entries(valor as Record<string, unknown>)) {
    if (!Array.isArray(lista) || restantes <= 0) continue;
    const validas = lista.map(leerUna).filter((a): a is Anotacion => a !== null).slice(0, restantes);
    if (validas.length === 0) continue;
    salida[clave] = validas;
    restantes -= validas.length;
  }
  return salida;
}

export const anotacionesDe = (anotaciones: Anotaciones, foto: string): Anotacion[] => anotaciones[claveFoto(foto)] ?? [];

export const totalAnotaciones = (anotaciones: Anotaciones) => Object.values(anotaciones).reduce((suma, lista) => suma + lista.length, 0);

export function conAnotaciones(anotaciones: Anotaciones, foto: string, lista: Anotacion[]): Anotaciones {
  const copia = { ...anotaciones };
  if (lista.length > 0) copia[claveFoto(foto)] = lista;
  else delete copia[claveFoto(foto)];
  return copia;
}

/** Deja solo las de las fotos indicadas (al borrar una foto, sus pines se van con ella). */
export function podarAnotaciones(anotaciones: Anotaciones, fotos: readonly string[]): Anotaciones {
  const claves = new Set(fotos.map(claveFoto));
  return Object.fromEntries(Object.entries(anotaciones).filter(([clave]) => claves.has(clave)));
}

/** Al subir una foto cambia su URL (data → bucket): los pines la acompañan. */
export function migrarAnotaciones(anotaciones: Anotaciones, antes: readonly string[], despues: readonly string[]): Anotaciones {
  const copia = { ...anotaciones };
  antes.forEach((foto, i) => {
    const nueva = despues[i];
    const lista = anotaciones[claveFoto(foto)];
    if (nueva && nueva !== foto && lista) {
      copia[claveFoto(nueva)] = lista;
      delete copia[claveFoto(foto)];
    }
  });
  return copia;
}

/** Lo que puede ver quien no gestiona: solo las visibles, con el texto pasado por el filtro que se indique. */
export function anotacionesPublicas(anotaciones: Anotaciones, depurar: (texto: string) => string = (texto) => texto): Anotaciones {
  const salida: Anotaciones = {};
  for (const [clave, lista] of Object.entries(anotaciones)) {
    const visibles = lista.flatMap((anotacion) => {
      if (anotacion.interna) return [];
      const texto = depurar(anotacion.texto).trim();
      return texto ? [{ ...anotacion, texto }] : [];
    });
    if (visibles.length > 0) salida[clave] = visibles;
  }
  return salida;
}
