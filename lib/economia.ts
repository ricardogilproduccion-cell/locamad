// Datos económicos de una localización (viven en locations.extra.gestion). El servidor no los entrega a los roles sin
// gestión (ver lib/privacidad.ts) y nunca los pierde si le llega una copia que no los incluye.

export const CLAVES_ECONOMICAS = ["tarifaRodaje", "tarifaMontaje", "tarifaOtra", "tarifaUnidad", "tarifaEstado", "condicionesAcceso", "notasNegociacion", "costes", "tramite"] as const;

type Fila = { id?: unknown; extra?: unknown };

const objeto = (valor: unknown): Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};

/**
 * Si la fila que llega no trae una clave económica (un navegador que solo tenía la versión recortada), se conserva
 * la guardada. Borrar una tarifa a propósito envía la clave vacía, así que sigue funcionando.
 */
export function conservarEconomia<T extends Fila>(nueva: T, guardada: Fila | undefined): T {
  if (!guardada) return nueva;
  const anterior = objeto(objeto(guardada.extra).gestion);
  const extra = objeto(nueva.extra);
  const gestion = { ...objeto(extra.gestion) };
  let cambiado = false;
  for (const clave of CLAVES_ECONOMICAS) {
    if (gestion[clave] === undefined && anterior[clave] !== undefined) {
      gestion[clave] = anterior[clave];
      cambiado = true;
    }
  }
  return cambiado ? { ...nueva, extra: { ...extra, gestion } } : nueva;
}
