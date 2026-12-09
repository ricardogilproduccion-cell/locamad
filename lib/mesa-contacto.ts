// Mesa de Luz (hoja de contacto 35 mm): numeración de fotogramas, notas técnicas rápidas por localización y ordenación de los
// candidatos arrastrados. Lógica pura, sin navegador.
//
// Las notas técnicas rápidas viven en la gestión de la ficha (extra.gestion.notasMesa, dentro del JSONB existente). INTERNO: no están
// en la lista blanca de privacidad, así que no salen para invitados, vista=cliente ni el Dossier de cliente.

/** Notas técnicas de un toque para juzgar una localización sobre la mesa. */
export const NOTAS_MESA = [
  "Luz dura",
  "Luz blanda",
  "Eco / reverberación",
  "Ruido de tráfico",
  "Techos bajos",
  "Gran espacio",
  "Encaja con el guion",
  "Plan B posible",
] as const;

export type NotaMesa = (typeof NOTAS_MESA)[number];
export const MAX_NOTAS_MESA = 6;

const esNota = (valor: unknown): valor is NotaMesa => typeof valor === "string" && (NOTAS_MESA as readonly string[]).includes(valor);

/** Normaliza lo que venga de almacenamiento: solo notas conocidas, sin repetir y hasta el máximo. */
export function leerNotasMesa(valor: unknown): NotaMesa[] {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.filter(esNota))].slice(0, MAX_NOTAS_MESA);
}

/** Marca o desmarca una nota. Al llegar al máximo no admite más hasta quitar alguna. */
export function alternarNotaMesa(actual: readonly NotaMesa[], nota: NotaMesa): NotaMesa[] {
  if (actual.includes(nota)) return actual.filter((n) => n !== nota);
  return actual.length >= MAX_NOTAS_MESA ? [...actual] : [...actual, nota];
}

/** Número de fotograma como en el borde de un negativo: «01A», «02A»… */
export const numeroFotograma = (indice: number): string => `${String(indice + 1).padStart(2, "0")}A`;

/**
 * Candidatos de la mesa tras arrastrar `arrastrado` delante de `destino` (o al final si `destino` es null o no está). Si ya estaba, se
 * reordena; si no, se añade. Devuelve la misma lista si no hay cambios.
 */
export function moverCandidato(ids: readonly string[], arrastrado: string, destino: string | null): string[] {
  const sin = ids.filter((id) => id !== arrastrado);
  const posicion = destino === null ? -1 : sin.indexOf(destino);
  const siguiente = posicion < 0 ? [...sin, arrastrado] : [...sin.slice(0, posicion), arrastrado, ...sin.slice(posicion)];
  return siguiente.length === ids.length && siguiente.every((id, i) => id === ids[i]) ? [...ids] : siguiente;
}

export const quitarCandidato = (ids: readonly string[], id: string): string[] => ids.filter((otro) => otro !== id);

/** Fotos de una tira de película (máximo `max`) con su número de fotograma. */
export function fotogramas(fotos: readonly string[], max = 8): Array<{ foto: string; numero: string; indice: number }> {
  return fotos.slice(0, max).map((foto, indice) => ({ foto, numero: numeroFotograma(indice), indice }));
}
