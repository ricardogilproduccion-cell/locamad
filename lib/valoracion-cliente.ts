// Valoración del cliente / dirección sobre cada localización propuesta: «Favorita», «Posible» o «Descartada» y una nota breve.
// Vive en locations.extra.clienteFeedback. La escribe SOLO el servidor (app/api/valoracion, con lib/valoracion-registro.ts):
// la presentación de cliente nunca recibe las valoraciones de otras personas.
// Este módulo llega al navegador del cliente: no importa nada del resto de la app.

export const VALORES_CLIENTE = [
  { id: "favorita", etiqueta: "Favorita / Encaja", corta: "Favorita" },
  { id: "posible", etiqueta: "Posible", corta: "Posible" },
  { id: "descartada", etiqueta: "Descartada", corta: "Descartada" },
] as const;

export type ValorCliente = (typeof VALORES_CLIENTE)[number]["id"];

export interface ValoracionCliente {
  /** Proyecto cuyo enlace (o invitación) se usó. */
  proyecto: string;
  /** Identificador aleatorio del navegador que valora: cada uno tiene una sola valoración por proyecto. */
  revisor: string;
  nombre?: string;
  valor: ValorCliente;
  nota?: string;
  t: string;
}

export const MAX_VALORACIONES = 20;
export const MAX_NOTA_CLIENTE = 280;
export const MAX_NOMBRE_REVISOR = 40;

const ID_PROYECTO = /^[A-Za-z0-9_-]{1,100}$/;
const ID_LOCALIZACION = /^[A-Za-z0-9_-]{1,64}$/;
const ID_REVISOR = /^[A-Za-z0-9-]{8,40}$/;
const VALORES = new Set<string>(VALORES_CLIENTE.map((v) => v.id));

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);
const objeto = (valor: unknown): Record<string, unknown> => (esObjeto(valor) ? valor : {});

/** Texto escrito por una persona ajena: sin caracteres de control, sin espacios repetidos y recortado. */
const limpiar = (valor: unknown, max: number) =>
  typeof valor === "string"
    ? valor
        .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";

export const esValorCliente = (valor: unknown): valor is ValorCliente => typeof valor === "string" && VALORES.has(valor);
export const etiquetaValorCliente = (valor: unknown) => VALORES_CLIENTE.find((v) => v.id === valor)?.etiqueta ?? "";

/** Normaliza lo guardado: solo entradas completas, de la más antigua a la más reciente. */
export function leerValoraciones(valor: unknown): ValoracionCliente[] {
  if (!Array.isArray(valor)) return [];
  const salida: ValoracionCliente[] = [];
  for (const bruta of valor) {
    if (!esObjeto(bruta) || !esValorCliente(bruta.valor)) continue;
    if (typeof bruta.proyecto !== "string" || !ID_PROYECTO.test(bruta.proyecto)) continue;
    if (typeof bruta.revisor !== "string" || !ID_REVISOR.test(bruta.revisor)) continue;
    if (typeof bruta.t !== "string" || Number.isNaN(Date.parse(bruta.t))) continue;
    const entrada: ValoracionCliente = { proyecto: bruta.proyecto, revisor: bruta.revisor, valor: bruta.valor, t: bruta.t };
    const nombre = limpiar(bruta.nombre, MAX_NOMBRE_REVISOR);
    if (nombre) entrada.nombre = nombre;
    const nota = limpiar(bruta.nota, MAX_NOTA_CLIENTE);
    if (nota) entrada.nota = nota;
    salida.push(entrada);
  }
  return salida.sort((a, b) => Date.parse(a.t) - Date.parse(b.t)).slice(-MAX_VALORACIONES);
}

/** Una valoración por navegador y proyecto: la nueva sustituye a la anterior. */
export function conValoracion(actual: unknown, nueva: ValoracionCliente): ValoracionCliente[] {
  const resto = leerValoraciones(actual).filter((v) => !(v.proyecto === nueva.proyecto && v.revisor === nueva.revisor));
  return leerValoraciones([...resto, nueva]);
}

export interface ResumenValoraciones {
  total: number;
  favorita: number;
  posible: number;
  descartada: number;
  /** La más reciente; null si nadie ha valorado. */
  ultima: ValoracionCliente | null;
}

export function resumenValoraciones(valor: unknown): ResumenValoraciones {
  const lista = leerValoraciones(valor);
  const contar = (id: ValorCliente) => lista.filter((v) => v.valor === id).length;
  return { total: lista.length, favorita: contar("favorita"), posible: contar("posible"), descartada: contar("descartada"), ultima: lista.at(-1) ?? null };
}

export interface PeticionValoracion {
  proyecto: string;
  localizacion: string;
  revisor: string;
  nombre: string;
  valor: ValorCliente;
  nota: string;
}

/** Valida lo que envía un navegador sin sesión: identificadores, valor conocido y textos recortados. Lo demás se ignora. */
export function validarValoracion(bruto: unknown): PeticionValoracion | null {
  const p = objeto(bruto);
  if (typeof p.proyecto !== "string" || !ID_PROYECTO.test(p.proyecto)) return null;
  if (typeof p.localizacion !== "string" || !ID_LOCALIZACION.test(p.localizacion)) return null;
  if (typeof p.revisor !== "string" || !ID_REVISOR.test(p.revisor)) return null;
  if (!esValorCliente(p.valor)) return null;
  return { proyecto: p.proyecto, localizacion: p.localizacion, revisor: p.revisor, valor: p.valor, nombre: limpiar(p.nombre, MAX_NOMBRE_REVISOR), nota: limpiar(p.nota, MAX_NOTA_CLIENTE) };
}

// ---------- Filas que solo existen para guardar la valoración ----------

/**
 * Una localización que solo está en la base principal no tiene fila en Supabase: se crea una «portadora» que guarda la
 * valoración. No aporta datos de ficha: la presentación la ignora y el equipo solo toma de ella la valoración.
 */
export const esFilaPortadora = (fila: { extra?: unknown }) => objeto(fila.extra).soloFeedback === true;
