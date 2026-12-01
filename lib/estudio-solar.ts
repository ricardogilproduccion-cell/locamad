// Cálculos del estudio solar de la ficha: trayectoria del día, proyección sobre la rosa de orientación y cómo
// incide el sol en una fachada. Astronomía en lib/solar.ts (hora de Madrid).
import { fechaIsoMadrid, formatoHoraMadrid, posicionSolar, posicionSolarEnHora } from "./solar";

export const HORA_MIN = 6;
export const HORA_MAX = 22;
export const PASO_HORA = 0.25;

export type Incidencia = "noche" | "directa" | "rasante" | "sombra";

const RAD = Math.PI / 180;

/**
 * Cómo da el sol en una fachada vertical que mira hacia `azimutFachada`. El coseno del ángulo de incidencia tiene
 * en cuenta rumbo y altura: de frente (< 60°) es directa; de refilón (60°–90°) rasante; por detrás, sombra.
 * No considera edificios ni arbolado.
 */
export function incidenciaSolar(azimutSol: number, elevacion: number, azimutFachada: number): Incidencia {
  if (elevacion <= 0) return "noche";
  const coseno = Math.cos(elevacion * RAD) * Math.cos((azimutSol - azimutFachada) * RAD);
  if (coseno > 0.5) return "directa";
  return coseno > 0.001 ? "rasante" : "sombra";
}

/** Punto sobre la rosa: el centro es el cenit y el borde el horizonte; el norte arriba. */
export function puntoRosa(azimut: number, elevacion: number, radio: number) {
  const r = (radio * (90 - Math.min(90, Math.max(0, elevacion)))) / 90;
  const x = Math.sin(azimut * RAD) * r;
  const y = -Math.cos(azimut * RAD) * r;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

export interface PasoSolar {
  hora: number;
  azimut: number;
  elevacion: number;
}

/** Hora decimal (17.5 = 17:30) en Madrid de un instante. */
export function horaDecimalMadrid(instante: Date): number {
  const [horas, minutos] = formatoHoraMadrid(instante).split(":").map(Number);
  return horas + minutos / 60;
}

/** Posiciones del sol sobre el horizonte entre dos instantes, incluidos los extremos. */
export function arcoSolar(latitud: number, longitud: number, desde: Date | null, hasta: Date | null, pasos = 48): PasoSolar[] {
  if (!desde || !hasta || hasta <= desde) return [];
  return Array.from({ length: pasos + 1 }, (_, i) => new Date(desde.getTime() + ((hasta.getTime() - desde.getTime()) * i) / pasos)).flatMap((instante) => {
    const posicion = posicionSolar(latitud, longitud, instante);
    return posicion ? [{ hora: horaDecimalMadrid(instante), azimut: posicion.azimut, elevacion: Math.max(0, posicion.elevacion) }] : [];
  });
}

/** Horas del deslizador (06:00–22:00) en las que la fachada recibe cada tipo de luz. */
export function franjaDelDia(latitud: number, longitud: number, fecha: string, azimutFachada: number): Incidencia[] {
  return Array.from({ length: (HORA_MAX - HORA_MIN) * 2 }, (_, i) => {
    const posicion = posicionSolarEnHora(latitud, longitud, fecha, HORA_MIN + i / 2 + 0.25);
    return posicion ? incidenciaSolar(posicion.azimut, posicion.elevacion, azimutFachada) : "noche";
  });
}

export const hoyEnMadrid = () => fechaIsoMadrid();
