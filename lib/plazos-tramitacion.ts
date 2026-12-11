/** Semáforo de plazos de presentación de expedientes ante el Ayuntamiento de Madrid. */
import { esComunidadDeMadrid } from "./territorio";

export type MotivoPlazo = "parque" | "corte" | "zbedep" | "via" | "ninguno";
/** «concedido» y «denegado» los pone calcularFila: con el permiso resuelto ya no hay plazo de presentación que vigilar. */
export type EstadoPlazo = "sinFecha" | "noAplica" | "enPlazo" | "urgente" | "fuera" | "concedido" | "denegado";

/** Días hábiles de antelación según la tipología (ajustar aquí si cambia el criterio de producción). */
export const DIAS_PLAZO: Record<MotivoPlazo, number> = {
  parque: 15, // Parque histórico / patrimonio
  corte: 15, // Corte total de calle
  zbedep: 7, // ZBEDEP Distrito Centro
  via: 7, // Ocupación / reserva de estacionamiento estándar
  ninguno: 0,
};

export const ETIQUETA_MOTIVO: Record<MotivoPlazo, string> = {
  parque: "Parque histórico / patrimonio",
  corte: "Corte total de calle",
  zbedep: "ZBEDEP Centro",
  via: "Reserva de estacionamiento / vía pública",
  ninguno: "Sin trámite municipal",
};

/** Días con menos de este número de días hábiles restantes se consideran urgentes. */
export const UMBRAL_URGENTE = 3;

const PATRON_VIA_PUBLICA = /exterior|v[ií]a|plaza|calle|parque|paseo|avenida/i;
const PATRON_PARQUE_PATRIMONIO = /parque|jard[ií]n|patrimonio|hist[oó]ric|retiro|casa de campo|monumento/i;
const PATRON_CORTE = /corte|cierre total|emt|autob[uú]s/i;

export interface DatosPlazo {
  /** Opcionales: si indican que la ficha está fuera de la Comunidad de Madrid, estos plazos no se aplican. */
  municipio?: string | null;
  direccion?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  nombre: string;
  tipoEspacio: string;
  esZbedepCentro: boolean;
  afeccionTrafico: string | null;
}

/** Valores detectados por el texto de la ficha; el usuario puede sobrescribirlos a mano. */
export function detectarCondiciones(datos: DatosPlazo) {
  return {
    corteTotal: PATRON_CORTE.test(datos.afeccionTrafico ?? ""),
    parquePatrimonio: PATRON_PARQUE_PATRIMONIO.test(`${datos.tipoEspacio} ${datos.nombre}`),
    viaPublica: PATRON_VIA_PUBLICA.test(datos.tipoEspacio),
  };
}

export function motivoPlazo(
  datos: DatosPlazo,
  manual: { corteTotal?: boolean; parquePatrimonio?: boolean } = {},
): MotivoPlazo {
  // Los plazos de esta tabla son los del Ayuntamiento y la Comunidad de Madrid: no se extienden a otras comunidades (cada una
  // tiene sus propias ordenanzas; mira la Ventanilla de Permisos).
  if (!esComunidadDeMadrid(datos)) return "ninguno";
  const auto = detectarCondiciones(datos);
  if (manual.parquePatrimonio ?? auto.parquePatrimonio) return "parque";
  if (manual.corteTotal ?? auto.corteTotal) return "corte";
  if (datos.esZbedepCentro) return "zbedep";
  if (auto.viaPublica) return "via";
  return "ninguno";
}

// ---------- Calendario de días hábiles ----------

const aFecha = (iso: string) => {
  const [anio, mes, dia] = iso.split("-").map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia));
};
const aIso = (fecha: Date) => fecha.toISOString().slice(0, 10);
const sumarDias = (fecha: Date, dias: number) => new Date(fecha.getTime() + dias * 86400000);

export const esIsoValido = (valor: unknown): valor is string =>
  typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(aFecha(valor).getTime()) && aIso(aFecha(valor)) === valor;

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher). */
function pascua(anio: number) {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(anio, mes - 1, dia));
}

// Festivos de fecha fija nacionales, de la Comunidad y de la capital. No contempla los traslados
// a lunes cuando coinciden con domingo: contrastar con el calendario laboral oficial del año.
const FESTIVOS_FIJOS = ["01-01", "01-06", "05-01", "05-02", "05-15", "08-15", "10-12", "11-01", "11-09", "12-06", "12-08", "12-25"];

const cacheFestivos = new Map<number, Set<string>>();
function festivosDelAnio(anio: number) {
  let conjunto = cacheFestivos.get(anio);
  if (!conjunto) {
    const dp = pascua(anio);
    conjunto = new Set([
      ...FESTIVOS_FIJOS.map((md) => `${anio}-${md}`),
      aIso(sumarDias(dp, -3)), // Jueves Santo
      aIso(sumarDias(dp, -2)), // Viernes Santo
    ]);
    cacheFestivos.set(anio, conjunto);
  }
  return conjunto;
}

export function esDiaHabil(iso: string) {
  const fecha = aFecha(iso);
  const dia = fecha.getUTCDay();
  if (dia === 0 || dia === 6) return false;
  return !festivosDelAnio(fecha.getUTCFullYear()).has(iso);
}

/** Fecha de Madrid (AAAA-MM-DD) para un instante. */
export function fechaMadridIso(instante = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(instante);
}

/** Resta `dias` días hábiles a una fecha (la propia fecha de rodaje no cuenta). */
export function restarDiasHabiles(iso: string, dias: number) {
  let fecha = aFecha(iso);
  let restantes = dias;
  while (restantes > 0) {
    fecha = sumarDias(fecha, -1);
    if (esDiaHabil(aIso(fecha))) restantes -= 1;
  }
  return aIso(fecha);
}

/** Suma `dias` días hábiles a una fecha (el propio día de partida no cuenta). */
export function sumarDiasHabiles(iso: string, dias: number) {
  let fecha = aFecha(iso);
  let restantes = dias;
  while (restantes > 0) {
    fecha = sumarDias(fecha, 1);
    if (esDiaHabil(aIso(fecha))) restantes -= 1;
  }
  return aIso(fecha);
}

/** Máximo de días que se recorren uno a uno; más allá se estima (5 de cada 7), para no bloquear con fechas absurdas. */
const MAX_RECORRIDO_DIAS = 800;

/** Días hábiles en el intervalo (desde, hasta]; 0 si hasta <= desde. */
export function diasHabilesEntre(desde: string, hasta: string) {
  const total = Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 86400000);
  if (total <= 0) return 0;
  const recorridos = Math.min(total, MAX_RECORRIDO_DIAS);
  let cuenta = 0;
  let fecha = aFecha(desde);
  for (let i = 0; i < recorridos; i += 1) {
    fecha = sumarDias(fecha, 1);
    if (esDiaHabil(aIso(fecha))) cuenta += 1;
  }
  return cuenta + Math.round(((total - recorridos) * 5) / 7);
}

export interface ResultadoPlazo {
  motivo: MotivoPlazo;
  dias: number;
  fechaRodaje: string | null;
  limite: string | null;
  estado: EstadoPlazo;
  /** Días hábiles que quedan para presentar (si está en plazo) o que lleva vencido (si no). */
  diasHabiles: number | null;
}

export function calcularPlazo(motivo: MotivoPlazo, fechaRodaje: string | undefined | null, hoy = fechaMadridIso()): ResultadoPlazo {
  const dias = DIAS_PLAZO[motivo];
  const fecha = esIsoValido(fechaRodaje) ? fechaRodaje : null;
  if (dias === 0) return { motivo, dias, fechaRodaje: fecha, limite: null, estado: "noAplica", diasHabiles: null };
  if (!fecha) return { motivo, dias, fechaRodaje: null, limite: null, estado: "sinFecha", diasHabiles: null };
  const limite = restarDiasHabiles(fecha, dias);
  if (limite < hoy) {
    return { motivo, dias, fechaRodaje: fecha, limite, estado: "fuera", diasHabiles: diasHabilesEntre(limite, hoy) };
  }
  const restantes = diasHabilesEntre(hoy, limite);
  return { motivo, dias, fechaRodaje: fecha, limite, estado: restantes < UMBRAL_URGENTE ? "urgente" : "enPlazo", diasHabiles: restantes };
}

export const ETIQUETA_ESTADO_PLAZO: Record<EstadoPlazo, string> = {
  sinFecha: "Sin fecha de rodaje",
  noAplica: "Sin plazo obligatorio",
  enPlazo: "En plazo",
  urgente: "Urgente",
  fuera: "Fuera de plazo",
  concedido: "Permiso concedido",
  denegado: "Permiso denegado",
};

export const CLASE_ESTADO_PLAZO: Record<EstadoPlazo, string> = {
  sinFecha: "bg-[#F0EEE9] text-[#6B6962]",
  noAplica: "bg-[#F0EEE9] text-[#6B6962]",
  enPlazo: "bg-[#E1F0E5] text-[#2C6B44]",
  urgente: "bg-[#FBF0D2] text-[#8A6410]",
  fuera: "bg-[#F6E1DC] text-[#9A3B2C]",
  concedido: "bg-[#E1F0E5] text-[#2C6B44]",
  denegado: "bg-[#F6E1DC] text-[#9A3B2C]",
};

/** Orden de prioridad para listar primero lo más crítico. */
export const PRIORIDAD_PLAZO: Record<EstadoPlazo, number> = { fuera: 0, denegado: 1, urgente: 2, enPlazo: 3, sinFecha: 4, noAplica: 5, concedido: 6 };
