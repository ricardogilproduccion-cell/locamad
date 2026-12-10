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

/** Reacciones visuales de un toque (Lookbook y selector); se combinan con la valoración y la nota. */
export const ETIQUETAS_RAPIDAS = ["Me encanta la luz", "Demasiado moderna", "Quiero ver más fotos", "Buscar alternativa"] as const;
export type Reaccion = (typeof ETIQUETAS_RAPIDAS)[number];

export interface ValoracionCliente {
  /** Proyecto cuyo enlace (o invitación) se usó. */
  proyecto: string;
  /** Identificador aleatorio del navegador que valora: cada uno tiene una sola valoración por proyecto. */
  revisor: string;
  nombre?: string;
  /** Vacío cuando solo se ha dejado un comentario o una reacción. */
  valor: ValorCliente | "";
  nota?: string;
  reacciones?: Reaccion[];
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

/** Solo reacciones conocidas, sin repetir y en el orden del catálogo. */
export const leerReacciones = (valor: unknown): Reaccion[] => (Array.isArray(valor) ? ETIQUETAS_RAPIDAS.filter((etiqueta) => valor.includes(etiqueta)) : []);

/** ¿No dice nada? (sin valor, nota ni reacciones): equivale a no haber valorado. */
export const valoracionVacia = (v: { valor?: unknown; nota?: unknown; reacciones?: unknown }) => !v.valor && !(typeof v.nota === "string" && v.nota.trim()) && leerReacciones(v.reacciones).length === 0;

export const esValorCliente = (valor: unknown): valor is ValorCliente => typeof valor === "string" && VALORES.has(valor);
export const etiquetaValorCliente = (valor: unknown) => VALORES_CLIENTE.find((v) => v.id === valor)?.etiqueta ?? "";

/** Normaliza lo guardado: solo entradas completas, de la más antigua a la más reciente. */
export function leerValoraciones(valor: unknown): ValoracionCliente[] {
  if (!Array.isArray(valor)) return [];
  const salida: ValoracionCliente[] = [];
  for (const bruta of valor) {
    if (!esObjeto(bruta) || !(bruta.valor === "" || esValorCliente(bruta.valor))) continue;
    if (typeof bruta.proyecto !== "string" || !ID_PROYECTO.test(bruta.proyecto)) continue;
    if (typeof bruta.revisor !== "string" || !ID_REVISOR.test(bruta.revisor)) continue;
    if (typeof bruta.t !== "string" || Number.isNaN(Date.parse(bruta.t))) continue;
    const entrada: ValoracionCliente = { proyecto: bruta.proyecto, revisor: bruta.revisor, valor: bruta.valor, t: bruta.t };
    const nombre = limpiar(bruta.nombre, MAX_NOMBRE_REVISOR);
    if (nombre) entrada.nombre = nombre;
    const nota = limpiar(bruta.nota, MAX_NOTA_CLIENTE);
    if (nota) entrada.nota = nota;
    const reacciones = leerReacciones(bruta.reacciones);
    if (reacciones.length > 0) entrada.reacciones = reacciones;
    if (!valoracionVacia(entrada)) salida.push(entrada);
  }
  return salida.sort((a, b) => Date.parse(a.t) - Date.parse(b.t)).slice(-MAX_VALORACIONES);
}

/** Una valoración por navegador y proyecto: la nueva sustituye a la anterior, y una vacía la retira. */
export function conValoracion(actual: unknown, nueva: ValoracionCliente): ValoracionCliente[] {
  const resto = leerValoraciones(actual).filter((v) => !(v.proyecto === nueva.proyecto && v.revisor === nueva.revisor));
  return leerValoraciones([...resto, nueva]);
}

export interface ResumenValoraciones {
  total: number;
  favorita: number;
  posible: number;
  descartada: number;
  /** La más reciente (con valor o solo comentario); null si nadie ha dicho nada. */
  ultima: ValoracionCliente | null;
  /** La más reciente que elige Favorita, Posible o Descartada. */
  ultimoValor: ValorCliente | null;
}

export function resumenValoraciones(valor: unknown): ResumenValoraciones {
  const lista = leerValoraciones(valor);
  const contar = (id: ValorCliente) => lista.filter((v) => v.valor === id).length;
  return { total: lista.length, favorita: contar("favorita"), posible: contar("posible"), descartada: contar("descartada"), ultima: lista.at(-1) ?? null, ultimoValor: (lista.findLast((v) => v.valor !== "")?.valor as ValorCliente | undefined) ?? null };
}

export interface PeticionValoracion {
  proyecto: string;
  localizacion: string;
  revisor: string;
  nombre: string;
  valor: ValorCliente | "";
  nota: string;
  reacciones: Reaccion[];
  /** Firma del enlace de cliente; sin ella hace falta sesión con acceso al proyecto. */
  firma: string;
}

/** Valida lo que envía un navegador sin sesión: identificadores, valor conocido y textos recortados. Lo demás se ignora. */
export function validarValoracion(bruto: unknown): PeticionValoracion | null {
  const p = objeto(bruto);
  if (typeof p.proyecto !== "string" || !ID_PROYECTO.test(p.proyecto)) return null;
  if (typeof p.localizacion !== "string" || !ID_LOCALIZACION.test(p.localizacion)) return null;
  if (typeof p.revisor !== "string" || !ID_REVISOR.test(p.revisor)) return null;
  if (!(p.valor === "" || esValorCliente(p.valor))) return null;
  return {
    proyecto: p.proyecto,
    localizacion: p.localizacion,
    revisor: p.revisor,
    valor: p.valor,
    nombre: limpiar(p.nombre, MAX_NOMBRE_REVISOR),
    nota: limpiar(p.nota, MAX_NOTA_CLIENTE),
    reacciones: leerReacciones(p.reacciones),
    firma: typeof p.firma === "string" && p.firma.length <= 64 ? p.firma : "",
  };
}

// ---------- Filas que solo existen para guardar la valoración ----------

/**
 * Una localización que solo está en la base principal no tiene fila en Supabase: se crea una «portadora» que guarda la
 * valoración. No aporta datos de ficha: la presentación la ignora y el equipo solo toma de ella la valoración.
 */
export const esFilaPortadora = (fila: { extra?: unknown }) => objeto(fila.extra).soloFeedback === true;
