// Hoja de jornada de scouting: reparto de localizaciones por franja horaria, horarios, traslados y avisos.

import { distanciaUrbanaKm, formatearKm } from "./direccion";
import { evaluarNormativaMadrid } from "./madridNormativa";
import { calcularLuzSolar, fechaIsoMadrid, formatoHoraMadrid } from "./solar";
import type { Orientacion } from "./luz-solar";

export type FranjaId = "manana" | "mediodia" | "tarde" | "noche";

export const ORDEN_FRANJAS: readonly FranjaId[] = ["manana", "mediodia", "tarde", "noche"];

export const FRANJAS: Record<FranjaId, { numero: string; titulo: string; corta: string; sugerencia: string }> = {
  manana: { numero: "01", titulo: "Mañana", corta: "Mañana", sugerencia: "Luz de primera hora, fachadas al este" },
  mediodia: { numero: "02", titulo: "Mediodía · Interior o sombra", corta: "Mediodía", sugerencia: "Sol cenital: interiores, patios o sombra" },
  tarde: { numero: "03", titulo: "Tarde · Golden Hour", corta: "Tarde", sugerencia: "Fachadas al oeste y al sur" },
  noche: { numero: "04", titulo: "Nocturno · Exterior noche", corta: "Noche", sugerencia: "Desde el ocaso" },
};

export interface ParadaJornada {
  franja: FranjaId;
  orden: number;
  nota: string;
}

export interface JornadaProyecto {
  /** YYYY-MM-DD */
  fecha: string;
  /** Minutos de visita por parada. */
  visitaMin: number;
  paradas: Record<string, ParadaJornada>;
}

export const VISITA_POR_DEFECTO_MIN = 45;
const VELOCIDAD_URBANA_KMH = 28;
const APARCAMIENTO_MIN = 10;

export const jornadaVacia = (fecha: string = fechaIsoMadrid()): JornadaProyecto => ({ fecha, visitaMin: VISITA_POR_DEFECTO_MIN, paradas: {} });

/** Valida lo leído de localStorage o de una copia de seguridad. */
export function leerJornadas(bruto: unknown): Record<string, JornadaProyecto> {
  const resultado: Record<string, JornadaProyecto> = {};
  if (typeof bruto !== "object" || bruto === null || Array.isArray(bruto)) return resultado;
  for (const [clave, valor] of Object.entries(bruto)) {
    if (typeof valor !== "object" || valor === null) continue;
    const j = valor as Record<string, unknown>;
    const fecha = typeof j.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.fecha) ? j.fecha : fechaIsoMadrid();
    const visita = typeof j.visitaMin === "number" && Number.isFinite(j.visitaMin) ? Math.min(480, Math.max(5, Math.round(j.visitaMin))) : VISITA_POR_DEFECTO_MIN;
    const paradas: Record<string, ParadaJornada> = {};
    if (typeof j.paradas === "object" && j.paradas !== null) {
      for (const [id, p] of Object.entries(j.paradas)) {
        if (typeof p !== "object" || p === null) continue;
        const { franja, orden, nota } = p as Record<string, unknown>;
        if (!ORDEN_FRANJAS.includes(franja as FranjaId)) continue;
        paradas[id] = {
          franja: franja as FranjaId,
          orden: typeof orden === "number" && Number.isFinite(orden) ? orden : 0,
          nota: typeof nota === "string" ? nota.slice(0, 500) : "",
        };
      }
    }
    resultado[clave.slice(0, 100)] = { fecha, visitaMin: visita, paradas };
  }
  return resultado;
}

// ---------------------------------------------------------------- Horarios
const aMinutos = (hora: string) => {
  const [h, m] = hora.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};
export const hhmm = (minutos: number) => `${String(Math.floor(minutos / 60) % 24).padStart(2, "0")}:${String(Math.round(minutos) % 60).padStart(2, "0")}`;

export interface HorarioFranja {
  inicio: number;
  /** null = sin cierre (nocturno). */
  fin: number | null;
}

const MADRID = { latitud: 40.4168, longitud: -3.7038 };

/** Horario de cada franja para una fecha; la tarde cierra con el ocaso y la noche empieza en él (referencia: centro de Madrid). */
export function horarioFranjas(fecha: string): Record<FranjaId, HorarioFranja> & { ocaso: number } {
  const luz = calcularLuzSolar(MADRID.latitud, MADRID.longitud, fecha);
  const ocaso = (luz?.sunset ? aMinutos(formatoHoraMadrid(luz.sunset)) : null) ?? 19 * 60 + 30;
  return {
    manana: { inicio: 8 * 60, fin: 13 * 60 },
    mediodia: { inicio: 13 * 60, fin: 16 * 60 + 30 },
    tarde: { inicio: 16 * 60 + 30, fin: Math.max(ocaso, 16 * 60 + 30) },
    noche: { inicio: ocaso, fin: null },
    ocaso,
  };
}

// ---------------------------------------------------------------- Paradas calculadas
export interface LocalizacionJornada {
  id: string;
  nombre: string;
  direccion: string;
  distrito: string;
  municipio: string;
  latitud: number;
  longitud: number;
  esZbedepCentro: boolean;
  espacioBaseProd: boolean;
  orientacion: Orientacion;
}

export interface ParadaCalculada {
  loc: LocalizacionJornada;
  franja: FranjaId;
  nota: string;
  llegada: number;
  fin: number;
  /** Traslado desde la parada anterior de la jornada (null en la primera). */
  traslado: { km: number; minutos: number } | null;
  avisos: string[];
}

const coordenadasValidas = (l: { latitud: number; longitud: number }) => Number.isFinite(l.latitud) && Number.isFinite(l.longitud);

const minutosDe = (fecha: Date | null) => (fecha ? aMinutos(formatoHoraMadrid(fecha)) : null);

/** Calcula horarios, traslados y avisos de toda la jornada, en orden cronológico. */
export function calcularJornada(jornada: JornadaProyecto, localizaciones: readonly LocalizacionJornada[]): ParadaCalculada[] {
  const horarios = horarioFranjas(jornada.fecha);
  const porId = new Map(localizaciones.map((l) => [l.id, l]));
  const resultado: ParadaCalculada[] = [];
  let anterior: ParadaCalculada | null = null;

  for (const franja of ORDEN_FRANJAS) {
    const paradas = Object.entries(jornada.paradas)
      .filter(([id, p]) => p.franja === franja && porId.has(id))
      .sort((a, b) => a[1].orden - b[1].orden);
    for (const [id, datos] of paradas) {
      const loc = porId.get(id) as LocalizacionJornada;
      let traslado: ParadaCalculada["traslado"] = null;
      let listoA = horarios[franja].inicio;
      if (anterior && coordenadasValidas(anterior.loc) && coordenadasValidas(loc)) {
        const km = distanciaUrbanaKm(anterior.loc, loc);
        traslado = { km, minutos: Math.round((km / VELOCIDAD_URBANA_KMH) * 60 + APARCAMIENTO_MIN) };
        listoA = Math.max(listoA, anterior.fin + traslado.minutos);
      } else if (anterior) {
        listoA = Math.max(listoA, anterior.fin);
      }
      const llegada = listoA;
      const fin = llegada + jornada.visitaMin;
      const avisos: string[] = [];

      // Coherencia con la ventana solar real de esta coordenada.
      if (coordenadasValidas(loc) && (franja === "tarde" || franja === "noche")) {
        const luz = calcularLuzSolar(loc.latitud, loc.longitud, jornada.fecha);
        const ocaso = minutosDe(luz?.sunset ?? null);
        const inicioGolden = minutosDe(luz?.goldenHourEvening.inicio ?? null);
        if (franja === "tarde" && ocaso !== null && inicioGolden !== null) {
          if (fin <= inicioGolden) avisos.push(`Llegas antes de la Golden Hour (${hhmm(inicioGolden)}–${hhmm(ocaso)}): visita ${hhmm(llegada)}–${hhmm(fin)}.`);
          else if (llegada >= ocaso) avisos.push(`El sol ya se ha puesto (ocaso ${hhmm(ocaso)}): visita ${hhmm(llegada)}–${hhmm(fin)}.`);
          else if (fin > ocaso) avisos.push(`La visita termina con el sol ya puesto (ocaso ${hhmm(ocaso)}).`);
        }
        if (franja === "noche" && ocaso !== null && llegada < ocaso) avisos.push(`Aún hay luz de día: ocaso a las ${hhmm(ocaso)}.`);
      }

      // Restricciones de acceso y base de producción.
      if (coordenadasValidas(loc)) {
        const normativa = evaluarNormativaMadrid(loc.latitud, loc.longitud, loc.distrito, loc.direccion);
        if (normativa.enZbedepPlazaEliptica) avisos.push("ZBEDEP Plaza Elíptica: gestionar el permiso de acceso de vehículos técnicos.");
        else if (normativa.enZbedepCentro || loc.esZbedepCentro) avisos.push("ZBEDEP Distrito Centro: gestionar el permiso de acceso de vehículos técnicos.");
      } else if (loc.esZbedepCentro) {
        avisos.push("ZBEDEP Distrito Centro: gestionar el permiso de acceso de vehículos técnicos.");
      }
      if (!loc.espacioBaseProd) avisos.push("Sin base de producción en el set: basecamp en el entorno.");

      const calculada: ParadaCalculada = { loc, franja, nota: datos.nota, llegada, fin, traslado, avisos };
      resultado.push(calculada);
      anterior = calculada;
    }
  }
  return resultado;
}

// ---------------------------------------------------------------- Movimientos
const reordenar = (paradas: Record<string, ParadaJornada>, franja: FranjaId) => {
  const copia = { ...paradas };
  Object.entries(copia)
    .filter(([, p]) => p.franja === franja)
    .sort((a, b) => a[1].orden - b[1].orden)
    .forEach(([id, p], indice) => {
      copia[id] = { ...p, orden: indice };
    });
  return copia;
};

export function asignarParada(jornada: JornadaProyecto, id: string, franja: FranjaId): JornadaProyecto {
  const actual = jornada.paradas[id];
  const siguienteOrden = Object.values(jornada.paradas).filter((p) => p.franja === franja).length;
  let paradas = { ...jornada.paradas, [id]: { franja, orden: siguienteOrden, nota: actual?.nota ?? "" } };
  if (actual && actual.franja !== franja) paradas = reordenar(paradas, actual.franja);
  return { ...jornada, paradas: reordenar(paradas, franja) };
}

export function quitarParada(jornada: JornadaProyecto, id: string): JornadaProyecto {
  const actual = jornada.paradas[id];
  if (!actual) return jornada;
  const paradas = { ...jornada.paradas };
  delete paradas[id];
  return { ...jornada, paradas: reordenar(paradas, actual.franja) };
}

export function moverParada(jornada: JornadaProyecto, id: string, desplazamiento: -1 | 1): JornadaProyecto {
  const actual = jornada.paradas[id];
  if (!actual) return jornada;
  const hermanas = Object.entries(jornada.paradas)
    .filter(([, p]) => p.franja === actual.franja)
    .sort((a, b) => a[1].orden - b[1].orden)
    .map(([clave]) => clave);
  const indice = hermanas.indexOf(id);
  const destino = indice + desplazamiento;
  if (destino < 0 || destino >= hermanas.length) return jornada;
  const paradas = { ...jornada.paradas };
  const otra = hermanas[destino];
  paradas[id] = { ...paradas[id], orden: destino };
  paradas[otra] = { ...paradas[otra], orden: indice };
  return { ...jornada, paradas };
}

/** Reparto automático por orientación de la fachada: este → mañana, oeste/sur → tarde, el resto → mediodía. */
export function franjaSugerida(orientacion: Orientacion): FranjaId {
  if (orientacion === "E" || orientacion === "NE" || orientacion === "SE") return "manana";
  if (orientacion === "O" || orientacion === "SO" || orientacion === "S") return "tarde";
  return "mediodia";
}

// ---------------------------------------------------------------- Texto para copiar / imprimir
export const fechaLargaJornada = (fecha: string) => {
  const d = new Date(`${fecha}T12:00:00`);
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

export function textoJornada(proyecto: string, jornada: JornadaProyecto, paradas: readonly ParadaCalculada[]): string {
  const horarios = horarioFranjas(jornada.fecha);
  const lineas = [`HOJA DE JORNADA · ${proyecto}`, fechaLargaJornada(jornada.fecha), `Visita estimada por parada: ${jornada.visitaMin} min · Ocaso ${hhmm(horarios.ocaso)}`, ""];
  let n = 0;
  for (const franja of ORDEN_FRANJAS) {
    const delasFranja = paradas.filter((p) => p.franja === franja);
    if (delasFranja.length === 0) continue;
    const h = horarios[franja];
    lineas.push(`${FRANJAS[franja].titulo.toUpperCase()} (${hhmm(h.inicio)}${h.fin !== null ? `–${hhmm(h.fin)}` : " →"})`);
    for (const p of delasFranja) {
      n += 1;
      if (p.traslado) lineas.push(`   ↓ ${p.traslado.minutos} min · ${formatearKm(p.traslado.km)}`);
      lineas.push(`${n}. ${hhmm(p.llegada)}–${hhmm(p.fin)} · ${p.loc.nombre}`);
      lineas.push(`   ${p.loc.direccion}${p.loc.distrito ? ` (${p.loc.distrito})` : ""}`);
      if (coordenadasValidas(p.loc)) lineas.push(`   ${p.loc.latitud.toFixed(5)}, ${p.loc.longitud.toFixed(5)}`);
      for (const aviso of p.avisos) lineas.push(`   ⚠ ${aviso}`);
      if (p.nota.trim()) lineas.push(`   Nota: ${p.nota.trim()}`);
    }
    lineas.push("");
  }
  if (n === 0) lineas.push("(Sin paradas asignadas)");
  return lineas.join("\n").trimEnd();
}
