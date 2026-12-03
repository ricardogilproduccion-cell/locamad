// Bloques de navegación rápida de la ficha de localización (galería y look, logística, Tech Scout, permisos y presupuesto,
// historial). Lógica pura: qué bloques ve cada perfil y cómo se recorren con el teclado.

export type PestanaFicha = "visual" | "logistica" | "scout" | "permisos" | "historial";

export const ORDEN_BLOQUES: readonly PestanaFicha[] = ["visual", "logistica", "scout", "permisos", "historial"];

/** Bloques que contienen información interna (permisos, importes, historial): no existen para quien solo consulta. */
export const BLOQUES_INTERNOS: ReadonlySet<PestanaFicha> = new Set<PestanaFicha>(["permisos", "historial"]);

/** Bloques visibles según el perfil: con `ocultarInterno` (invitados y vista de cliente) solo los públicos. */
export function bloquesVisibles(ocultarInterno: boolean): PestanaFicha[] {
  return ORDEN_BLOQUES.filter((bloque) => !ocultarInterno || !BLOQUES_INTERNOS.has(bloque));
}

/** Si el bloque pedido no está disponible para este perfil, se vuelve al primero ("visual"). */
export function bloqueValido(bloque: PestanaFicha, ocultarInterno: boolean): PestanaFicha {
  return bloquesVisibles(ocultarInterno).includes(bloque) ? bloque : "visual";
}

/** Bloque al que lleva una tecla de flecha/Inicio/Fin dentro de la lista de pestañas (circular). */
export function siguienteBloque(actual: PestanaFicha, tecla: string, ocultarInterno: boolean): PestanaFicha | null {
  const visibles = bloquesVisibles(ocultarInterno);
  const posicion = Math.max(0, visibles.indexOf(actual));
  if (tecla === "ArrowRight" || tecla === "ArrowDown") return visibles[(posicion + 1) % visibles.length];
  if (tecla === "ArrowLeft" || tecla === "ArrowUp") return visibles[(posicion - 1 + visibles.length) % visibles.length];
  if (tecla === "Home") return visibles[0];
  if (tecla === "End") return visibles[visibles.length - 1];
  return null;
}
