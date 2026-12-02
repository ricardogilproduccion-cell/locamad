// Fichas sin ubicar: la base de datos exige coordenadas, así que una ficha guardada sin ellas lleva este punto de Madrid
// y se marca con `gestion.ubicacionPendiente`. El punto está fuera de ZBEDEP, de la M-30 y de parques a propósito:
// así no dispara avisos de zona. La interfaz no lo enseña como ubicación real (sin pin, sin enlaces de mapa).
import type { GestionLocalizacion } from "./gestion-localizacion";

export const UBICACION_POR_DEFECTO = { latitud: 40.443, longitud: -3.65 } as const;

export const ETIQUETA_SIN_UBICAR = "Pendiente de ubicar en el mapa";

export const estaSinUbicar = (gestion: Partial<GestionLocalizacion> | undefined) => gestion?.ubicacionPendiente === true;

const esCoordenada = (valor: unknown, limite: number): valor is number =>
  typeof valor === "number" && Number.isFinite(valor) && Math.abs(valor) <= limite;

/** Las coordenadas dadas si son válidas; si no, el punto por defecto y la marca de pendiente. */
export function coordenadasOPorDefecto(latitud: unknown, longitud: unknown) {
  if (esCoordenada(latitud, 90) && esCoordenada(longitud, 180)) return { latitud, longitud, pendiente: false };
  return { ...UBICACION_POR_DEFECTO, pendiente: true };
}

export const TITULO_POR_DEFECTO = "Localización sin título";
export const TIPOLOGIA_POR_DEFECTO = "Sin clasificar";
