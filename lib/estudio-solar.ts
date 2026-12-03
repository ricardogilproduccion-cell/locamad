// Cálculos del estudio solar de la ficha: trayectoria del día, proyección sobre la rosa de orientación y cómo
// incide el sol en una fachada. Astronomía en lib/solar.ts (hora de Madrid).
import { calcularLuzSolar, fechaIsoMadrid, formatoHoraMadrid, posicionSolar, posicionSolarEnHora } from "./solar";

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

// ---------- Resumen solar del día: los cinco hitos y los rumbos de salida y puesta ----------

const VIENTOS_16 = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"] as const;

/** Rosa de 16 vientos («ENE», «OSO»…): más fina que los 8 cardinales para decir por dónde sale y se pone el sol. */
export const rumbo16 = (azimut: number): string => VIENTOS_16[Math.round((((azimut % 360) + 360) % 360) / 22.5) % 16];

export interface HitoSolar {
  instante: Date | null;
  /** HH:MM en hora de Madrid, o «—» si el sol no cruza ese umbral ese día. */
  hora: string;
  azimut: number | null;
  elevacion: number | null;
}

export interface ResumenSolar {
  fecha: string;
  amanecer: HitoSolar;
  doradaManana: { inicio: string; fin: string };
  cenit: HitoSolar;
  doradaTarde: { inicio: string; fin: string };
  atardecer: HitoSolar;
}

const hito = (latitud: number, longitud: number, instante: Date | null): HitoSolar => {
  const posicion = instante ? posicionSolar(latitud, longitud, instante) : null;
  return { instante, hora: formatoHoraMadrid(instante), azimut: posicion?.azimut ?? null, elevacion: posicion?.elevacion ?? null };
};

/**
 * Amanecer, hora dorada de la mañana, cenit solar, hora dorada de la tarde y atardecer de una fecha en unas coordenadas
 * (astronomía local de lib/solar.ts, sin servicios externos). Sin coordenadas o fecha válidas devuelve null.
 */
export function resumenSolar(latitud: number, longitud: number, fecha: string): ResumenSolar | null {
  const luz = calcularLuzSolar(latitud, longitud, fecha);
  if (!luz) return null;
  const tramo = (t: { inicio: Date | null; fin: Date | null }) => ({ inicio: formatoHoraMadrid(t.inicio), fin: formatoHoraMadrid(t.fin) });
  return {
    fecha: luz.fecha,
    amanecer: hito(latitud, longitud, luz.sunrise),
    doradaManana: tramo(luz.goldenHourMorning),
    cenit: hito(latitud, longitud, luz.solarNoon),
    doradaTarde: tramo(luz.goldenHourEvening),
    atardecer: hito(latitud, longitud, luz.sunset),
  };
}

/** Frase para notas y documentos: por dónde sale, a qué hora de rodaje está y por dónde se pone. */
export function fraseRumbos(resumen: ResumenSolar, hora?: { texto: string; azimut: number } | null): string {
  const salida = resumen.amanecer.azimut !== null ? `sale por el ${rumbo16(resumen.amanecer.azimut)} (${Math.round(resumen.amanecer.azimut)}°)` : "no sale ese día";
  const puesta = resumen.atardecer.azimut !== null ? `se pone por el ${rumbo16(resumen.atardecer.azimut)} (${Math.round(resumen.atardecer.azimut)}°)` : "no se pone ese día";
  const rodaje = hora ? `, a las ${hora.texto} está al ${rumbo16(hora.azimut)} (${Math.round(hora.azimut)}°)` : "";
  return `El sol ${salida}${rodaje} y ${puesta}.`;
}
