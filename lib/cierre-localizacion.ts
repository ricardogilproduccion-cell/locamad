// Acta de cierre (wrap-out) de una localización y seguimiento de la fianza: checklist de entrega, incidencias y estado de la
// fianza (sin fianza, depositada, en revisión, devuelta con fecha). Se guarda en gestion.cierre (el JSONB locations.extra.gestion
// que ya existe: sin columnas nuevas en Supabase). El importe de la fianza sigue en gestion.costes.fianza.
// INTERNO: no está en la lista blanca de lib/privacidad.ts, así que no sale para invitados, ni en la vista de cliente ni en el
// Dossier de cliente.
import { esIsoValido } from "./plazos-tramitacion";

export type EstadoFianza = "sin" | "depositada" | "revision" | "devuelta";

export interface CierreLocalizacion {
  /** Ids de CHECKLIST_CIERRE marcados. */
  checklist: string[];
  incidencias: string;
  fianza: EstadoFianza;
  /** Fecha de devolución (YYYY-MM-DD); solo con la fianza devuelta. */
  fianzaFecha?: string;
}

export const MAX_INCIDENCIAS = 600;

export const CHECKLIST_CIERRE: ReadonlyArray<{ id: string; etiqueta: string }> = [
  { id: "limpieza", etiqueta: "Limpieza final y retirada de residuos" },
  { id: "estado", etiqueta: "Estado del inmueble revisado y restituido" },
  { id: "llaves", etiqueta: "Llaves y accesos devueltos" },
  { id: "conformidad", etiqueta: "Conformidad de la propiedad" },
];

export const ESTADOS_FIANZA: ReadonlyArray<{ id: EstadoFianza; etiqueta: string; corta: string }> = [
  { id: "sin", etiqueta: "Sin fianza", corta: "Sin fianza" },
  { id: "depositada", etiqueta: "Depositada", corta: "Depositada" },
  { id: "revision", etiqueta: "En revisión", corta: "En revisión" },
  { id: "devuelta", etiqueta: "Devuelta", corta: "Devuelta" },
];

const ESTADOS = new Set<string>(ESTADOS_FIANZA.map((e) => e.id));
const ITEMS = new Set(CHECKLIST_CIERRE.map((i) => i.id));
const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

export const etiquetaEstadoFianza = (estado: EstadoFianza) => ESTADOS_FIANZA.find((e) => e.id === estado)?.etiqueta ?? estado;

/** Una fianza «viva» es la que sigue en manos de la propiedad: depositada o en revisión. */
export const fianzaPendiente = (estado: EstadoFianza) => estado === "depositada" || estado === "revision";

/** Valida lo leído de localStorage, de Supabase o de una copia importada (puede venir con cualquier forma). */
export function leerCierre(valor: unknown): CierreLocalizacion {
  const origen = esObjeto(valor) ? valor : {};
  const fianza: EstadoFianza = typeof origen.fianza === "string" && ESTADOS.has(origen.fianza) ? (origen.fianza as EstadoFianza) : "sin";
  const checklist = Array.isArray(origen.checklist) ? [...new Set(origen.checklist.filter((id): id is string => typeof id === "string" && ITEMS.has(id)))] : [];
  const cierre: CierreLocalizacion = {
    checklist,
    incidencias: typeof origen.incidencias === "string" ? origen.incidencias.slice(0, MAX_INCIDENCIAS) : "",
    fianza,
  };
  if (fianza === "devuelta" && typeof origen.fianzaFecha === "string" && esIsoValido(origen.fianzaFecha)) cierre.fianzaFecha = origen.fianzaFecha;
  return cierre;
}

/** Marca o desmarca una casilla del checklist de entrega. */
export function alternarItemCierre(actual: unknown, id: string): CierreLocalizacion {
  const cierre = leerCierre(actual);
  if (!ITEMS.has(id)) return cierre;
  return { ...cierre, checklist: cierre.checklist.includes(id) ? cierre.checklist.filter((i) => i !== id) : [...cierre.checklist, id] };
}

/** Cambia el estado de la fianza; la fecha de devolución solo vive con «Devuelta». */
export function cambiarEstadoFianza(actual: unknown, estado: EstadoFianza, hoy?: string): CierreLocalizacion {
  const cierre = leerCierre({ ...(esObjeto(actual) ? actual : {}), fianza: estado });
  if (estado !== "devuelta") return leerCierre({ ...cierre, fianzaFecha: undefined });
  return leerCierre({ ...cierre, fianzaFecha: cierre.fianzaFecha ?? (hoy && esIsoValido(hoy) ? hoy : undefined) });
}

export const cambiarIncidencias = (actual: unknown, texto: string): CierreLocalizacion => ({ ...leerCierre(actual), incidencias: texto.slice(0, MAX_INCIDENCIAS) });

export const cambiarFechaFianza = (actual: unknown, fecha: string): CierreLocalizacion => leerCierre({ ...leerCierre(actual), fianza: "devuelta", fianzaFecha: fecha });

export interface ResumenCierre {
  hechos: number;
  total: number;
  completo: boolean;
  conIncidencias: boolean;
}

export function resumenCierre(valor: unknown): ResumenCierre {
  const cierre = leerCierre(valor);
  return { hechos: cierre.checklist.length, total: CHECKLIST_CIERRE.length, completo: cierre.checklist.length === CHECKLIST_CIERRE.length, conIncidencias: cierre.incidencias.trim().length > 0 };
}
