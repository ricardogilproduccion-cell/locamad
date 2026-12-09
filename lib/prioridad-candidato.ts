// Prioridad operativa de una localización candidata: Alta, Media o Respaldo. Ayuda al equipo a saber qué opciones empujar primero y
// cuáles se guardan como alternativa. Lógica pura, sin navegador.
//
// Vive en la gestión de la ficha (extra.gestion.prioridad), dentro del JSONB existente. INTERNO: no está en la lista blanca de
// lib/privacidad.ts, así que no sale para invitados, vista=cliente ni el Dossier de cliente.

export type Prioridad = "alta" | "media" | "respaldo";

export const PRIORIDADES: ReadonlyArray<{ id: Prioridad; etiqueta: string; corta: string; orden: number }> = [
  { id: "alta", etiqueta: "Alta", corta: "Alta", orden: 0 },
  { id: "media", etiqueta: "Media", corta: "Media", orden: 1 },
  { id: "respaldo", etiqueta: "Respaldo", corta: "Respaldo", orden: 2 },
];

const IDS = new Set<string>(PRIORIDADES.map((p) => p.id));

/** Prioridad guardada, o "" si no hay ninguna (o el valor no es válido). */
export function leerPrioridad(valor: unknown): Prioridad | "" {
  return typeof valor === "string" && IDS.has(valor) ? (valor as Prioridad) : "";
}

export const etiquetaPrioridad = (prioridad: Prioridad | ""): string => PRIORIDADES.find((p) => p.id === prioridad)?.etiqueta ?? "Sin prioridad";

/** Valor para ordenar: Alta antes que Media antes que Respaldo; sin prioridad al final. */
export const ordenPrioridad = (prioridad: Prioridad | ""): number => PRIORIDADES.find((p) => p.id === prioridad)?.orden ?? PRIORIDADES.length;

/** Elegir la misma prioridad otra vez la quita (interruptor); cualquier valor inválido también la quita. */
export function alternarPrioridad(actual: unknown, elegida: Prioridad): Prioridad | "" {
  return leerPrioridad(actual) === elegida ? "" : elegida;
}
