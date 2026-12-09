// Radar de Anacronismos y Viabilidad de Época de una localización: nivel de adecuación (adecuada, requiere intervención de arte,
// anacronismos marcados), época o década de referencia opcional y dos listas rápidas: elementos a favor y elementos a
// ocultar o corregir (mobiliario urbano, señalética, carpinterías, instalaciones). Se guarda en la gestión de la localización
// (extra.gestion.anacronismos, el JSONB existente) y es INTERNO: no está en la lista blanca de privacidad, así que no sale para
// invitados, vista=cliente ni el Dossier de cliente. Es independiente de la valoración pública «Ambientación de época».
import type { GestionLocalizacion, TonoSemaforo } from "./gestion-localizacion";

export type NivelAdecuacion = "adecuada" | "intervencion" | "anacronismos";

export const NIVELES_ADECUACION: ReadonlyArray<{ id: NivelAdecuacion; etiqueta: string; corta: string; tono: TonoSemaforo }> = [
  { id: "adecuada", etiqueta: "Adecuada / limpia", corta: "Época adecuada", tono: "verde" },
  { id: "intervencion", etiqueta: "Requiere intervención / arte", corta: "Requiere arte", tono: "ambar" },
  { id: "anacronismos", etiqueta: "Anacronismos marcados", corta: "Con anacronismos", tono: "rojo" },
];

export type CategoriaElemento = "mobiliario" | "senaletica" | "carpinterias" | "instalaciones" | "otro";

export const CATEGORIAS_ELEMENTO: ReadonlyArray<{ id: CategoriaElemento; etiqueta: string }> = [
  { id: "mobiliario", etiqueta: "Mobiliario urbano" },
  { id: "senaletica", etiqueta: "Señalética" },
  { id: "carpinterias", etiqueta: "Carpinterías" },
  { id: "instalaciones", etiqueta: "Instalaciones" },
  { id: "otro", etiqueta: "Otro" },
];

export type ListaRadar = "aFavor" | "corregir";

export interface ElementoEpoca {
  id: string;
  texto: string;
  categoria: CategoriaElemento;
}

export interface RadarEpoca {
  /** "" = sin evaluar. */
  nivel: NivelAdecuacion | "";
  /** Época o década de referencia ("años 70", "Madrid 1936"…). Opcional. */
  referencia: string;
  aFavor: ElementoEpoca[];
  corregir: ElementoEpoca[];
}

export const MAX_ELEMENTOS_EPOCA = 30;
export const MAX_TEXTO_ELEMENTO = 120;
export const MAX_REFERENCIA_EPOCA = 40;

export const RADAR_VACIO: RadarEpoca = { nivel: "", referencia: "", aFavor: [], corregir: [] };

const NIVELES = new Set<string>(NIVELES_ADECUACION.map((n) => n.id));
const CATEGORIAS = new Set<string>(CATEGORIAS_ELEMENTO.map((c) => c.id));

const objeto = (valor: unknown): Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};

const elementos = (valor: unknown): ElementoEpoca[] => {
  const vistos = new Set<string>();
  const lista: ElementoEpoca[] = [];
  for (const bruto of Array.isArray(valor) ? valor : []) {
    if (lista.length >= MAX_ELEMENTOS_EPOCA) break;
    const e = objeto(bruto);
    const texto = typeof e.texto === "string" ? e.texto.replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO_ELEMENTO) : "";
    if (!texto || typeof e.id !== "string" || !e.id || vistos.has(e.id)) continue;
    vistos.add(e.id);
    lista.push({ id: e.id.slice(0, 40), texto, categoria: typeof e.categoria === "string" && CATEGORIAS.has(e.categoria) ? (e.categoria as CategoriaElemento) : "otro" });
  }
  return lista;
};

/** Normaliza lo que venga de almacenamiento. Siempre devuelve un radar completo. */
export function leerRadar(valor: unknown): RadarEpoca {
  const r = objeto(valor);
  return {
    nivel: typeof r.nivel === "string" && NIVELES.has(r.nivel) ? (r.nivel as NivelAdecuacion) : "",
    referencia: typeof r.referencia === "string" ? r.referencia.replace(/\s+/g, " ").trim().slice(0, MAX_REFERENCIA_EPOCA) : "",
    aFavor: elementos(r.aFavor),
    corregir: elementos(r.corregir),
  };
}

export const radarVacio = (radar: RadarEpoca) => radar.nivel === "" && radar.referencia === "" && radar.aFavor.length === 0 && radar.corregir.length === 0;

export const nuevoIdElemento = () => `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const etiquetaNivel = (nivel: NivelAdecuacion | "") => NIVELES_ADECUACION.find((n) => n.id === nivel)?.etiqueta ?? "Sin evaluar";
export const etiquetaCategoria = (categoria: CategoriaElemento) => CATEGORIAS_ELEMENTO.find((c) => c.id === categoria)?.etiqueta ?? "Otro";

// ---------------------------------------------------------------- Edición (funciones puras)
/** Añade un elemento a una lista. Devuelve el mismo radar si el texto está vacío, repetido o la lista está llena. */
export function anadirElemento(radar: RadarEpoca, lista: ListaRadar, texto: string, categoria: CategoriaElemento = "otro"): RadarEpoca {
  const limpio = texto.replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO_ELEMENTO);
  const actual = radar[lista];
  if (!limpio || actual.length >= MAX_ELEMENTOS_EPOCA) return radar;
  if (actual.some((e) => e.categoria === categoria && e.texto.toLocaleLowerCase("es") === limpio.toLocaleLowerCase("es"))) return radar;
  return { ...radar, [lista]: [...actual, { id: nuevoIdElemento(), texto: limpio, categoria }] };
}

export const quitarElemento = (radar: RadarEpoca, lista: ListaRadar, id: string): RadarEpoca => ({ ...radar, [lista]: radar[lista].filter((e) => e.id !== id) });

export const cambiarNivel = (radar: RadarEpoca, nivel: NivelAdecuacion | ""): RadarEpoca => ({ ...radar, nivel: nivel === "" || NIVELES.has(nivel) ? nivel : radar.nivel });

export const cambiarReferencia = (radar: RadarEpoca, referencia: string): RadarEpoca => ({ ...radar, referencia: referencia.slice(0, MAX_REFERENCIA_EPOCA) });

// ---------------------------------------------------------------- Resumen y coherencia
export interface ResumenRadar {
  nivel: NivelAdecuacion | "";
  etiqueta: string;
  referencia: string;
  aFavor: number;
  corregir: number;
  /** Elementos a corregir por categoría (solo las que tienen alguno). */
  porCategoria: Array<{ categoria: CategoriaElemento; etiqueta: string; total: number }>;
  frase: string;
}

export function resumenRadar(valor: unknown): ResumenRadar {
  const radar = leerRadar(valor);
  const porCategoria = CATEGORIAS_ELEMENTO.map((c) => ({ categoria: c.id, etiqueta: c.etiqueta, total: radar.corregir.filter((e) => e.categoria === c.id).length })).filter((c) => c.total > 0);
  const partes = [etiquetaNivel(radar.nivel), radar.referencia, radar.corregir.length > 0 ? `${radar.corregir.length} por corregir` : "", radar.aFavor.length > 0 ? `${radar.aFavor.length} a favor` : ""].filter(Boolean);
  return { nivel: radar.nivel, etiqueta: etiquetaNivel(radar.nivel), referencia: radar.referencia, aFavor: radar.aFavor.length, corregir: radar.corregir.length, porCategoria, frase: partes.join(" · ") };
}

/** Aviso cuando el nivel elegido no cuadra con las listas; null si es coherente. */
export function avisoCoherencia(valor: unknown): string | null {
  const radar = leerRadar(valor);
  const n = radar.corregir.length;
  if (radar.nivel === "adecuada" && n > 0) return `Está marcada como adecuada, pero hay ${n} ${n === 1 ? "elemento" : "elementos"} por ocultar o corregir.`;
  if (radar.nivel === "" && n > 0) return `Hay ${n} ${n === 1 ? "elemento" : "elementos"} por corregir: elige un nivel de adecuación.`;
  if (radar.nivel === "anacronismos" && n === 0) return "Marcas anacronismos, pero no has listado ninguno a ocultar o corregir.";
  return null;
}

// ---------------------------------------------------------------- Filtro del catálogo
export type FiltroEpoca = NivelAdecuacion | "sin_evaluar";

export const FILTROS_EPOCA: ReadonlyArray<{ id: FiltroEpoca; etiqueta: string }> = [
  ...NIVELES_ADECUACION.map((n) => ({ id: n.id, etiqueta: n.corta })),
  { id: "sin_evaluar", etiqueta: "Sin evaluar" },
];

/**
 * ¿Cumple la localización alguno de los filtros de época activos? Es información INTERNA: sin `interno` el filtro no se aplica ni
 * se interpreta, así quien solo consulta no puede deducir la valoración filtrando por ella.
 */
export function cumpleEpoca(gestion: Partial<GestionLocalizacion> | undefined, filtros: readonly FiltroEpoca[], interno: boolean): boolean {
  if (filtros.length === 0 || !interno) return true;
  const nivel = leerRadar(gestion?.anacronismos).nivel;
  return filtros.includes(nivel === "" ? "sin_evaluar" : nivel);
}
