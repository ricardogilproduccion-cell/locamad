/**
 * Cálculo astronómico local (sin APIs ni dependencias) con las fórmulas de la NOAA (Jean Meeus).
 * Todas las horas se devuelven como instantes (Date) y se formatean en hora de Madrid (Europe/Madrid).
 * Precisión típica: ±1 min en amaneceres/atardeceres y ±0,1° en la posición del sol.
 */

export const ZONA_MADRID = "Europe/Madrid";

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const norm360 = (grados: number) => ((grados % 360) + 360) % 360;

// Alturas del sol (grados) que delimitan cada fase.
const ALTURA_HORIZONTE = -0.833; // amanecer / atardecer (refracción + radio solar)
const ALTURA_HORA_DORADA = 6; // la hora dorada termina cuando el sol sube de +6°
const ALTURA_AZUL_ALTA = -4;
const ALTURA_AZUL_BAJA = -8;

export interface TramoSolar {
  inicio: Date | null;
  fin: Date | null;
}

export interface LuzSolar {
  /** Fecha de Madrid (YYYY-MM-DD) para la que se ha calculado. */
  fecha: string;
  sunrise: Date | null;
  sunset: Date | null;
  solarNoon: Date | null;
  goldenHourMorning: TramoSolar;
  goldenHourEvening: TramoSolar;
  blueHourMorning: TramoSolar;
  blueHourEvening: TramoSolar;
}

export interface PosicionSolar {
  /** 0-360°, medido desde el Norte en sentido horario (E = 90°, S = 180°, O = 270°). */
  azimut: number;
  /** Altura sobre el horizonte en grados (negativa = bajo el horizonte). */
  elevacion: number;
}

export type Cardinal = "N" | "NE" | "E" | "SE" | "S" | "SO" | "O" | "NO";

const CARDINALES: readonly Cardinal[] = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"];

export const cardinalDeAzimut = (azimut: number): Cardinal =>
  CARDINALES[Math.round(norm360(azimut) / 45) % 8];

// ---------- Parámetros solares (NOAA) ----------
interface ParametrosSol {
  declinacion: number; // grados
  ecuacionTiempo: number; // minutos
}

function parametrosSol(instanteMs: number): ParametrosSol {
  const jd = instanteMs / 86400000 + 2440587.5;
  const t = (jd - 2451545) / 36525;
  const l0 = norm360(280.46646 + t * (36000.76983 + t * 0.0003032));
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m * RAD) * 0.000289;
  const longitudVerdadera = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const longitudAparente = longitudVerdadera - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const oblicuidadMedia = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const oblicuidad = oblicuidadMedia + 0.00256 * Math.cos(omega * RAD);
  const declinacion = Math.asin(Math.sin(oblicuidad * RAD) * Math.sin(longitudAparente * RAD)) * DEG;
  const y = Math.tan((oblicuidad * RAD) / 2) ** 2;
  const ecuacionTiempo =
    4 *
    DEG *
    (y * Math.sin(2 * l0 * RAD) -
      2 * e * Math.sin(m * RAD) +
      4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
      0.5 * y * y * Math.sin(4 * l0 * RAD) -
      1.25 * e * e * Math.sin(2 * m * RAD));
  return { declinacion, ecuacionTiempo };
}

/** Posición del sol (azimut desde el Norte y elevación) en un instante y lugar. */
export function posicionSolar(lat: number, lng: number, instante: Date): PosicionSolar | null {
  const ms = instante.getTime();
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(ms)) return null;
  const { declinacion, ecuacionTiempo } = parametrosSol(ms);
  const minutosUtc = (ms % 86400000) / 60000;
  const tiempoSolarVerdadero = (((minutosUtc + ecuacionTiempo + 4 * lng) % 1440) + 1440) % 1440;
  let anguloHorario = tiempoSolarVerdadero / 4 - 180;
  if (anguloHorario < -180) anguloHorario += 360;

  const sinLat = Math.sin(lat * RAD);
  const cosLat = Math.cos(lat * RAD);
  const sinDec = Math.sin(declinacion * RAD);
  const cosDec = Math.cos(declinacion * RAD);
  const cosZenit = Math.min(1, Math.max(-1, sinLat * sinDec + cosLat * cosDec * Math.cos(anguloHorario * RAD)));
  const zenit = Math.acos(cosZenit) * DEG;
  const sinZenit = Math.sin(zenit * RAD);
  let azimut: number;
  if (sinZenit < 1e-9 || Math.abs(cosLat) < 1e-9) {
    azimut = 180;
  } else {
    const base = Math.acos(Math.min(1, Math.max(-1, (sinLat * cosZenit - sinDec) / (cosLat * sinZenit)))) * DEG;
    azimut = anguloHorario > 0 ? norm360(base + 180) : norm360(540 - base);
  }
  return { azimut, elevacion: 90 - zenit };
}

// ---------- Hora de Madrid ----------
const formateadorPartes = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_MADRID,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function partesMadrid(instante: Date) {
  const partes: Record<string, number> = {};
  for (const parte of formateadorPartes.formatToParts(instante)) {
    if (parte.type !== "literal") partes[parte.type] = Number(parte.value);
  }
  return partes;
}

/** Fecha (YYYY-MM-DD) en Madrid de un instante. */
export function fechaIsoMadrid(instante: Date = new Date()): string {
  const p = partesMadrid(instante);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

const interpretarFecha = (fecha: Date | string): { y: number; m: number; d: number } | null => {
  const iso = typeof fecha === "string" ? fecha : fechaIsoMadrid(fecha);
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!coincidencia) return null;
  const [y, m, d] = [Number(coincidencia[1]), Number(coincidencia[2]), Number(coincidencia[3])];
  return Number.isFinite(Date.UTC(y, m - 1, d)) ? { y, m, d } : null;
};

/** Instante UTC que corresponde a una fecha y una hora decimal (17.5 = 17:30) en hora de Madrid. */
export function instanteMadrid(fecha: Date | string, horaDecimal: number): Date | null {
  const f = interpretarFecha(fecha);
  if (!f || !Number.isFinite(horaDecimal)) return null;
  const minutos = Math.round(horaDecimal * 60);
  const referencia = Date.UTC(f.y, f.m - 1, f.d) + minutos * 60000;
  // El desfase de Madrid (+1 / +2 h) se obtiene del propio calendario, corrigiendo en el cambio de hora.
  let instante = referencia;
  for (let i = 0; i < 2; i += 1) {
    const p = partesMadrid(new Date(instante));
    const comoUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    instante += referencia - comoUtc;
  }
  return new Date(instante);
}

/** "HH:MM" en hora de Madrid. */
export function formatoHoraMadrid(instante: Date | null): string {
  if (!instante || !Number.isFinite(instante.getTime())) return "—";
  const p = partesMadrid(instante);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

export const formatoHoraDecimal = (horaDecimal: number): string => {
  const total = Math.round(horaDecimal * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

// ---------- Amanecer, atardecer, horas dorada y azul ----------
/** Instante (UTC) en que el sol cruza una altura dada por la mañana o por la tarde. */
function cruceDeAltura(lat: number, lng: number, y: number, m: number, d: number, altura: number, manana: boolean): Date | null {
  let minutosUtc = 720 - 4 * lng; // primera estimación: mediodía solar medio
  for (let i = 0; i < 3; i += 1) {
    const { declinacion, ecuacionTiempo } = parametrosSol(Date.UTC(y, m - 1, d) + minutosUtc * 60000);
    const cosH =
      (Math.sin(altura * RAD) - Math.sin(lat * RAD) * Math.sin(declinacion * RAD)) /
      (Math.cos(lat * RAD) * Math.cos(declinacion * RAD));
    if (!Number.isFinite(cosH) || cosH < -1 || cosH > 1) return null; // sin cruce (sol de medianoche / noche polar)
    const anguloHorario = Math.acos(cosH) * DEG;
    const mediodia = 720 - 4 * lng - ecuacionTiempo;
    minutosUtc = manana ? mediodia - 4 * anguloHorario : mediodia + 4 * anguloHorario;
  }
  return new Date(Date.UTC(y, m - 1, d) + minutosUtc * 60000);
}

/** Todos los horarios solares del día (hora de Madrid) para unas coordenadas. Devuelve null si algo no es válido. */
export function calcularLuzSolar(lat: number, lng: number, fecha: Date | string = new Date()): LuzSolar | null {
  const f = interpretarFecha(fecha);
  if (!f || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const { y, m, d } = f;
  const cruce = (altura: number, manana: boolean) => cruceDeAltura(lat, lng, y, m, d, altura, manana);

  const sunrise = cruce(ALTURA_HORIZONTE, true);
  const sunset = cruce(ALTURA_HORIZONTE, false);
  const { ecuacionTiempo } = parametrosSol(Date.UTC(y, m - 1, d, 12));
  const solarNoon = new Date(Date.UTC(y, m - 1, d) + (720 - 4 * lng - ecuacionTiempo) * 60000);

  return {
    fecha: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    sunrise,
    sunset,
    solarNoon,
    goldenHourMorning: { inicio: sunrise, fin: cruce(ALTURA_HORA_DORADA, true) },
    goldenHourEvening: { inicio: cruce(ALTURA_HORA_DORADA, false), fin: sunset },
    blueHourMorning: { inicio: cruce(ALTURA_AZUL_BAJA, true), fin: cruce(ALTURA_AZUL_ALTA, true) },
    blueHourEvening: { inicio: cruce(ALTURA_AZUL_ALTA, false), fin: cruce(ALTURA_AZUL_BAJA, false) },
  };
}

/** Posición del sol a una hora local de Madrid concreta (p. ej. 17.5 = 17:30) de una fecha. */
export function posicionSolarEnHora(lat: number, lng: number, fecha: Date | string, horaDecimal: number): PosicionSolar | null {
  const instante = instanteMadrid(fecha, horaDecimal);
  return instante ? posicionSolar(lat, lng, instante) : null;
}

export const formatoTramo = (tramo: TramoSolar): string =>
  tramo.inicio && tramo.fin ? `${formatoHoraMadrid(tramo.inicio)}–${formatoHoraMadrid(tramo.fin)}` : "—";
