// Plan de Rodaje / Desglose de secuencias del proyecto activo: reúne las secuencias que cada localización guarda en
// gestion.secuencias (el JSONB locations.extra.gestion, sin columnas nuevas), las agrupa por jornada o por localización y
// avisa de lo que puede estropear el día: permiso sin conceder, ZBEDEP, plazo del trámite y luz natural justa.
// INTERNO: solo equipo de gestión. Lógica pura, sin navegador.
import { permisoDeCover, leerCoverSet, type EntradaCover, type PermisoCover } from "./cover-sets";
import type { GestionLocalizacion } from "./gestion-localizacion";
import { aMinutos, calcularRuta, type Jornada, type LocalizacionJornada } from "./jornada";
import { alertaDe, situacionPermiso } from "./panel-ejecutivo";
import { calcularFila, type EntradaPresupuesto } from "./presupuesto-proyecto";
import { MAX_SECUENCIAS, formatoDuracion, leerSecuencias, type SecuenciaLocalizacion } from "./secuencias-localizacion";
import { calcularLuzSolar, formatoHoraMadrid } from "./solar";

/** Por debajo de estos minutos de sobra, la luz natural se considera ajustada. */
export const MARGEN_LUZ_MIN = 90;

export interface LocalizacionPlan {
  id: string;
  nombre: string;
  latitud: number | null;
  longitud: number | null;
  /** La ficha es exterior o expuesta (vale para las secuencias sin INT/EXT). */
  exterior: boolean;
  zbedep: boolean;
  gestion: Partial<GestionLocalizacion> | undefined;
  entrada: EntradaPresupuesto;
}

export interface DatosPlanRodaje {
  /** «todos» o el id del proyecto activo. */
  proyectoId: string;
  localizaciones: readonly LocalizacionPlan[];
  /** Catálogo completo, para resolver los Cover Sets. */
  catalogoCover: readonly EntradaCover[];
  jornadas: readonly Jornada[];
  /** Catálogo de las hojas de jornada: de él salen las horas de llegada a cada parada. */
  catalogoJornada: readonly LocalizacionJornada[];
  /** YYYY-MM-DD */
  hoy: string;
}

export interface AvisoPlan {
  tipo: "permiso" | "zbedep" | "plazo" | "luz";
  nivel: "rojo" | "ambar";
  /** Texto fijo (traducible); la cifra o fecha, si la hay, va aparte. */
  texto: string;
  detalle: string;
}

export interface CoverSecuencia {
  id: string;
  nombre: string;
  permiso: PermisoCover;
  /** true: lo hereda del Plan B de la localización. */
  heredado: boolean;
}

export interface FilaPlan {
  secuencia: SecuenciaLocalizacion;
  localizacion: LocalizacionPlan;
  jornada: Jornada | null;
  /** Jornadas del proyecto que incluyen la localización (para elegir una). */
  jornadasPosibles: Jornada[];
  cover: CoverSecuencia | null;
  avisos: AvisoPlan[];
}

export interface GrupoPlan {
  id: string;
  titulo: string;
  fecha: string | null;
  filas: FilaPlan[];
  minutos: number;
  octavos: number;
  /** Solo en grupos por jornada con exteriores de día: luz disponible desde el arranque y minutos que la necesitan. */
  luz: { disponibles: number; necesarios: number; ocaso: string } | null;
}

export interface PlanRodaje {
  filas: FilaPlan[];
  porJornada: GrupoPlan[];
  porLocalizacion: GrupoPlan[];
  totales: { secuencias: number; minutos: number; octavos: number; conAvisos: number; sinJornada: number };
}

const ordenNumero = (a: FilaPlan, b: FilaPlan) =>
  a.secuencia.numero.localeCompare(b.secuencia.numero, "es", { numeric: true }) || a.secuencia.id.localeCompare(b.secuencia.id);

const necesitaLuz = (secuencia: SecuenciaLocalizacion, localizacion: LocalizacionPlan) =>
  secuencia.efecto !== "noche" && (secuencia.ie ? secuencia.ie !== "int" : localizacion.exterior);

interface Sol {
  orto: number;
  ocaso: number;
  dorada: number;
}

function sol(localizacion: LocalizacionPlan, fecha: string): Sol | null {
  const { latitud, longitud } = localizacion;
  if (latitud === null || longitud === null || !Number.isFinite(latitud) || !Number.isFinite(longitud)) return null;
  const luz = calcularLuzSolar(latitud, longitud, fecha);
  const minutos = (instante: Date | null | undefined) => (instante ? aMinutos(formatoHoraMadrid(instante)) : null);
  const orto = minutos(luz?.sunrise);
  const ocaso = minutos(luz?.sunset);
  if (orto === null || ocaso === null) return null;
  return { orto, ocaso, dorada: minutos(luz?.goldenHourEvening.inicio) ?? ocaso - 60 };
}

const suma = (filas: readonly FilaPlan[], valor: (s: SecuenciaLocalizacion) => number) => filas.reduce((total, f) => total + valor(f.secuencia), 0);
const minutosDe = (s: SecuenciaLocalizacion) => s.minutos ?? 0;

export function construirPlanRodaje({ proyectoId, localizaciones, catalogoCover, jornadas, catalogoJornada, hoy }: DatosPlanRodaje): PlanRodaje {
  const ordenadas = [...jornadas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  const llegadas = new Map<string, number>();
  for (const jornada of ordenadas) {
    for (const calculada of calcularRuta(jornada, catalogoJornada)) llegadas.set(`${jornada.id}|${calculada.parada.id}`, calculada.llegada);
  }
  const porId = new Map(catalogoCover.map((c) => [c.id, c]));

  const filas: FilaPlan[] = localizaciones.flatMap((localizacion) => {
    const gestion = localizacion.gestion;
    const secuencias = leerSecuencias(gestion?.secuencias).filter((s) => proyectoId === "todos" || !s.proyectoId || s.proyectoId === proyectoId);
    if (secuencias.length === 0) return [];
    const jornadasPosibles = ordenadas.filter((j) => j.paradas.some((p) => p.id === localizacion.id));
    const planB = leerCoverSet(gestion?.coverSet).planB?.id;
    return secuencias.map((secuencia): FilaPlan => {
      const jornada = jornadasPosibles.find((j) => j.id === secuencia.jornadaId) ?? jornadasPosibles[0] ?? null;
      const propio = secuencia.coverSetId && secuencia.coverSetId !== localizacion.id ? porId.get(secuencia.coverSetId) : undefined;
      const destino = propio ?? (planB ? porId.get(planB) : undefined);
      const cover = destino ? { id: destino.id, nombre: destino.nombre, permiso: permisoDeCover(destino), heredado: !propio } : null;
      return { secuencia, localizacion, jornada, jornadasPosibles, cover, avisos: [] };
    });
  });

  // Los avisos de luz necesitan la suma de lo que se rueda en el mismo sitio y día.
  for (const fila of filas) {
    const { secuencia, localizacion, jornada } = fila;
    const gestion = localizacion.gestion;
    const permiso = situacionPermiso(gestion);
    if (permiso === "denegado") fila.avisos.push({ tipo: "permiso", nivel: "rojo", texto: "Permiso denegado", detalle: "" });
    else if (permiso !== "concedido") {
      fila.avisos.push({ tipo: "permiso", nivel: "ambar", texto: permiso === "tramite" ? "Permiso no concedido: en trámite" : "Permiso no concedido: sin iniciar", detalle: "" });
    }
    if (localizacion.zbedep) fila.avisos.push({ tipo: "zbedep", nivel: "ambar", texto: "ZBEDEP: gestionar el acceso de vehículos", detalle: "" });

    const fecha = jornada?.fecha ?? gestion?.fechaRodaje ?? null;
    // El plazo se mide contra el día en que está planificada, y solo importa mientras el permiso se pueda conseguir.
    const conFecha = fecha ? { ...gestion, fechaRodaje: fecha } : gestion;
    const plazo = permiso === "tramite" || permiso === "sinIniciar" ? alertaDe(calcularFila(localizacion.entrada, conFecha, hoy), conFecha, hoy) : null;
    if (plazo) fila.avisos.push({ tipo: "plazo", nivel: plazo.nivel, texto: plazo.texto, detalle: plazo.fecha ? plazo.fecha.split("-").reverse().join("/") : "" });

    if (!fecha || !necesitaLuz(secuencia, localizacion)) continue;
    const dia = sol(localizacion, fecha);
    if (!dia) continue;
    const llegada = (jornada && llegadas.get(`${jornada.id}|${localizacion.id}`)) ?? aMinutos(jornada?.horaInicio ?? "09:00");
    const mismas = filas.filter(
      (otra) => otra.localizacion.id === localizacion.id && otra.jornada?.id === jornada?.id && otra.secuencia.efecto === secuencia.efecto && necesitaLuz(otra.secuencia, otra.localizacion),
    );
    const necesarios = suma(mismas, minutosDe);
    const atardecer = secuencia.efecto === "atardecer";
    const disponibles = Math.max(0, dia.ocaso - Math.max(llegada, atardecer ? dia.dorada : dia.orto));
    const margen = disponibles - necesarios;
    if (disponibles === 0) fila.avisos.push({ tipo: "luz", nivel: "rojo", texto: "Se llega sin luz natural", detalle: "" });
    else if (margen < 0) {
      fila.avisos.push({ tipo: "luz", nivel: "rojo", texto: atardecer ? "No cabe en la hora dorada: faltan" : "No cabe en la luz natural: faltan", detalle: formatoDuracion(-margen) });
    } else if (!atardecer && margen < MARGEN_LUZ_MIN) {
      fila.avisos.push({ tipo: "luz", nivel: "ambar", texto: "Margen de luz natural ajustado: quedan", detalle: formatoDuracion(margen) });
    }
  }

  const grupo = (id: string, titulo: string, fecha: string | null, lista: FilaPlan[]): GrupoPlan => ({
    id,
    titulo,
    fecha,
    filas: lista,
    minutos: suma(lista, minutosDe),
    octavos: suma(lista, (s) => s.octavos ?? 0),
    luz: null,
  });

  const porJornada = ordenadas.flatMap((jornada) => {
    const lista = filas
      .filter((f) => f.jornada?.id === jornada.id)
      .sort((a, b) => jornada.paradas.findIndex((p) => p.id === a.localizacion.id) - jornada.paradas.findIndex((p) => p.id === b.localizacion.id) || ordenNumero(a, b));
    if (lista.length === 0) return [];
    const salida = grupo(jornada.id, jornada.titulo, jornada.fecha, lista);
    const deDia = lista.filter((f) => f.secuencia.efecto === "dia" && necesitaLuz(f.secuencia, f.localizacion));
    const dia = deDia.length > 0 ? sol(deDia[0].localizacion, jornada.fecha) : null;
    if (dia) {
      salida.luz = { disponibles: Math.max(0, dia.ocaso - Math.max(aMinutos(jornada.horaInicio), dia.orto)), necesarios: suma(deDia, minutosDe), ocaso: `${String(Math.floor(dia.ocaso / 60)).padStart(2, "0")}:${String(dia.ocaso % 60).padStart(2, "0")}` };
    }
    return [salida];
  });
  const sueltas = filas.filter((f) => !f.jornada).sort(ordenNumero);
  if (sueltas.length > 0) porJornada.push(grupo("sin-jornada", "", null, sueltas));

  const porLocalizacion = localizaciones
    .map((l) => grupo(l.id, l.nombre, null, filas.filter((f) => f.localizacion.id === l.id).sort(ordenNumero)))
    .filter((g) => g.filas.length > 0)
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));

  return {
    filas,
    porJornada,
    porLocalizacion,
    totales: {
      secuencias: filas.length,
      minutos: suma(filas, minutosDe),
      octavos: suma(filas, (s) => s.octavos ?? 0),
      conAvisos: filas.filter((f) => f.avisos.length > 0).length,
      sinJornada: sueltas.length,
    },
  };
}

/** ¿Cabe otra secuencia en esa localización? (el tope es por ficha, contando las de todos los proyectos). */
export const admiteSecuencia = (gestion: Partial<GestionLocalizacion> | undefined) => leerSecuencias(gestion?.secuencias).length < MAX_SECUENCIAS;

/**
 * Guarda una secuencia en la localización elegida. Devuelve las listas que cambian (una, o dos si se mueve de localización),
 * o null si el destino está lleno.
 */
export function guardarSecuencia(
  gestionDe: (localizacionId: string) => Partial<GestionLocalizacion> | undefined,
  secuencia: SecuenciaLocalizacion,
  destino: string,
  origen: string | null,
): Array<{ localizacionId: string; secuencias: SecuenciaLocalizacion[] }> | null {
  const actuales = leerSecuencias(gestionDe(destino)?.secuencias);
  const existe = actuales.some((s) => s.id === secuencia.id);
  if (!existe && actuales.length >= MAX_SECUENCIAS) return null;
  // Una localización no puede ser su propio Cover Set.
  const limpia = secuencia.coverSetId === destino ? { ...secuencia, coverSetId: undefined } : secuencia;
  const cambios = [{ localizacionId: destino, secuencias: leerSecuencias(existe ? actuales.map((s) => (s.id === limpia.id ? limpia : s)) : [...actuales, limpia]) }];
  if (origen && origen !== destino) cambios.push({ localizacionId: origen, secuencias: leerSecuencias(gestionDe(origen)?.secuencias).filter((s) => s.id !== secuencia.id) });
  return cambios;
}
