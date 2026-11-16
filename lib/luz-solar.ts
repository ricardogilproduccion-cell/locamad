import * as SunCalc from "suncalc";

/** Orientación (rumbo hacia el que mira la fachada / calle). */
export type Orientacion = "N" | "NE" | "E" | "SE" | "S" | "SO" | "O" | "NO";

export const ORIENTACIONES: ReadonlyArray<{ id: Orientacion; grados: number; etiqueta: string }> = [
  { id: "N", grados: 0, etiqueta: "Norte" },
  { id: "NE", grados: 45, etiqueta: "Noreste" },
  { id: "E", grados: 90, etiqueta: "Este" },
  { id: "SE", grados: 135, etiqueta: "Sureste" },
  { id: "S", grados: 180, etiqueta: "Sur" },
  { id: "SO", grados: 225, etiqueta: "Suroeste" },
  { id: "O", grados: 270, etiqueta: "Oeste" },
  { id: "NO", grados: 315, etiqueta: "Noroeste" },
];

export const HORAS_RODAJE = [8, 10, 12, 14, 16, 18, 19, 20] as const;
export const HORAS_DOSSIER = [8, 12, 16, 19] as const;

/** Códigos de estado de luz; la interfaz los traduce al idioma activo. */
export type EstadoLuz = "noche" | "cenital" | "directo" | "rasante" | "sombra" | "contraluz";

export interface LuzEnHora {
  hora: number;
  estado: EstadoLuz;
  /** Altura solar en grados (negativa = bajo el horizonte). */
  altura: number;
  /** Azimut solar en grados desde el norte, sentido horario. */
  azimut: number;
  /** Hora dorada: sol bajo (< 15°) pero sobre el horizonte. */
  dorada: boolean;
  /** Orientación de la fachada opuesta (la que sí recibe sol cuando esta queda en sombra). */
  opuesta: Orientacion;
}

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const SINONIMOS: Array<[RegExp, Orientacion]> = [
  [/\b(noreste|nordeste|ne)\b/, "NE"],
  [/\b(noroeste|no)\b/, "NO"],
  [/\b(sureste|sudeste|se)\b/, "SE"],
  [/\b(suroeste|sudoeste|so)\b/, "SO"],
  [/\b(norte|n)\b/, "N"],
  [/\b(sur|s)\b/, "S"],
  [/\b(este|levante|e)\b/, "E"],
  [/\b(oeste|poniente|o)\b/, "O"],
];

/** Interpreta un texto libre ("Fachada sur", "NE", "Orientada al oeste") como orientación. */
export function orientacionDeTexto(texto: string | null | undefined): Orientacion | null {
  if (!texto) return null;
  const limpio = normalizar(texto).replace(/[^a-z\s]/g, " ");
  for (const [patron, id] of SINONIMOS) if (patron.test(limpio)) return id;
  return null;
}

const gradosDe = (id: Orientacion) => ORIENTACIONES.find((o) => o.id === id)?.grados ?? 180;
export const orientacionOpuesta = (id: Orientacion): Orientacion =>
  ORIENTACIONES.find((o) => o.grados === (gradosDe(id) + 180) % 360)?.id ?? "N";

/** Orientación cardinal más cercana a un azimut. */
export const cardinalDeAzimut = (azimut: number): Orientacion =>
  ORIENTACIONES[Math.round((((azimut % 360) + 360) % 360) / 45) % 8].id;

/**
 * Orientación estimada cuando no hay dato: el vial más habitual en el casco de Madrid
 * tiene fachadas a Sur/Norte, y a partir del centro (Puerta del Sol) las localizaciones al
 * sur de la ciudad suelen abrirse al norte y las del norte al sur. Es solo una hipótesis de
 * partida: las coordenadas por sí solas no determinan hacia dónde mira una fachada.
 */
export function orientacionEstimada(latitud: number, textoExistente?: string | null): { id: Orientacion; estimada: boolean } {
  const dePartida = orientacionDeTexto(textoExistente);
  if (dePartida) return { id: dePartida, estimada: false };
  return { id: latitud >= 40.4168 ? "S" : "N", estimada: true };
}

/** Fecha (hoy, en horario de Madrid) para una hora entera. Respeta el cambio horario. */
export function fechaMadrid(hora: number, base = new Date()): Date {
  const formato = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
  });
  const leer = (fecha: Date) => {
    const partes = Object.fromEntries(formato.formatToParts(fecha).map((parte) => [parte.type, Number(parte.value)]));
    return partes as { year: number; month: number; day: number; hour: number };
  };
  const hoy = leer(base);
  // Candidato en UTC; se corrige con la diferencia real entre su hora de Madrid y la pedida.
  let candidato = Date.UTC(hoy.year, hoy.month - 1, hoy.day, hora, 0, 0);
  for (let intento = 0; intento < 2; intento += 1) {
    const enMadrid = leer(new Date(candidato));
    const diferencia = (enMadrid.hour - hora + 36) % 24 - 12;
    if (diferencia === 0) break;
    candidato -= diferencia * 3600000;
  }
  return new Date(candidato);
}

/** Estado de la luz sobre una fachada orientada a `orientacion` a una hora de rodaje. */
export function luzEnHora(latitud: number, longitud: number, orientacion: Orientacion, hora: number, base = new Date()): LuzEnHora {
  const pos = SunCalc.getPosition(fechaMadrid(hora, base), latitud, longitud);
  // suncalc 2.x devuelve grados: altura sobre el horizonte y azimut desde el norte en sentido horario.
  const altura = pos.altitude;
  const azimut = ((pos.azimuth % 360) + 360) % 360;
  const opuesta = orientacionOpuesta(orientacion);
  const dorada = altura > 0 && altura < 15;
  if (altura <= 0) return { hora, estado: "noche", altura, azimut, dorada: false, opuesta };
  const diferencia = Math.abs(((azimut - gradosDe(orientacion) + 540) % 360) - 180);
  const coseno = Math.cos((diferencia * Math.PI) / 180);
  let estado: EstadoLuz;
  if (altura >= 62) estado = "cenital";
  else if (coseno > 0.5) estado = "directo";
  else if (coseno > 0) estado = "rasante";
  else if (coseno > -0.5) estado = "sombra";
  else estado = "contraluz";
  return { hora, estado, altura, azimut, dorada, opuesta };
}

/** Línea de tiempo del día (07:00-21:00) para pintar un resumen visual. */
export function lineaDelDia(latitud: number, longitud: number, orientacion: Orientacion, base = new Date()): LuzEnHora[] {
  return Array.from({ length: 15 }, (_, i) => luzEnHora(latitud, longitud, orientacion, 7 + i, base));
}

export const formatoHora = (hora: number) => `${String(hora).padStart(2, "0")}:00`;
