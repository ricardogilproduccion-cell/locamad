// Centro de Mando de Producción: consolida, para el proyecto activo, el presupuesto estimado frente al coste cerrado o
// comprometido (alquiler, tasas, fianzas y extras) y un calendario único que cruza las hojas de jornada con los plazos
// de los permisos. Funciones puras. INTERNO: son datos económicos y de permisos, solo para el equipo de gestión.

import { generarCsv, type Celda } from "./csv";
import { fianzaPendiente, leerCierre, etiquetaEstadoFianza, type EstadoFianza } from "./cierre-localizacion";
import { importe, leerCostes } from "./costes-localizacion";
import { ETIQUETA_ESTADO_PLAZO, esIsoValido, type EstadoPlazo } from "./plazos-tramitacion";
import type { FilaPresupuesto } from "./presupuesto-proyecto";
import { evaluarTramite, leerTramite } from "./tramite-permiso";

/** Aprobadas y contratadas: coste cerrado o comprometido. El resto es estimación abierta. */
export const esCerrada = (estado: string) => estado === "APROBADA" || estado === "CONTRATADA";

export interface BloqueCoste {
  alquiler: number;
  tasas: number;
  extras: number;
  /** Alquiler + tasas + extras. La fianza se devuelve: va aparte. */
  total: number;
  fianza: number;
}

const bloque = (alquiler: number, tasas: number, extras: number, fianza: number): BloqueCoste => ({ alquiler, tasas, extras, total: alquiler + tasas + extras, fianza });
const redondear = (valor: number) => Math.round(valor * 100) / 100;

/**
 * Seguimiento de la fianza de una localización: recuperar = el rodaje ya terminó y sigue en manos de la propiedad;
 * vigilar = depositada o en revisión con el rodaje en marcha o por venir; devuelta; sinRegistrar = hay importe de fianza
 * pero nadie ha anotado en el acta de cierre que se depositó; ninguna = sin fianza.
 */
export type NivelFianza = "recuperar" | "vigilar" | "devuelta" | "sinRegistrar" | "ninguna";

export interface SeguimientoFianza {
  estado: EstadoFianza;
  importe: number;
  /** Fecha de devolución, si está devuelta. */
  fecha: string | null;
  /** Último día de rodaje previsto (fecha de rodaje + jornadas − 1). */
  finRodaje: string | null;
  rodajeTerminado: boolean;
  nivel: NivelFianza;
}

const sumarDias = (iso: string, dias: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);

export function seguimientoFianza(importeFianza: number, cierreFicha: unknown, fechaRodaje: string | null, jornadasRodaje: number, hoy: string): SeguimientoFianza {
  const cierre = leerCierre(cierreFicha);
  const finRodaje = fechaRodaje && esIsoValido(fechaRodaje) ? sumarDias(fechaRodaje, Math.max(1, jornadasRodaje) - 1) : null;
  const rodajeTerminado = finRodaje !== null && esIsoValido(hoy) && finRodaje < hoy;
  const nivel: NivelFianza = fianzaPendiente(cierre.fianza)
    ? rodajeTerminado ? "recuperar" : "vigilar"
    : cierre.fianza === "devuelta" ? "devuelta" : importeFianza > 0 ? "sinRegistrar" : "ninguna";
  return { estado: cierre.fianza, importe: importeFianza, fecha: cierre.fianzaFecha ?? null, finRodaje, rodajeTerminado, nivel };
}

export interface FilaMando {
  id: string;
  nombre: string;
  estado: string;
  cerrada: boolean;
  fechaRodaje: string | null;
  limitePermiso: string | null;
  estadoPlazo: EstadoPlazo;
  /** Alquiler por tarifa × jornadas, tasas municipales estimadas, extras y fianza escritos en la ficha. */
  estimado: BloqueCoste;
  /** Solo en cerradas: alquiler pactado, tasas reales (o la estimación si aún no hay importe real), extras y fianza. */
  comprometido: BloqueCoste | null;
  /** Las tasas comprometidas son las reales de la ficha (no la estimación municipal). */
  tasasReales: boolean;
  /** Comprometido menos estimado (solo en cerradas). Positivo = más caro de lo estimado. */
  desviacion: number | null;
  desviacionPct: number | null;
  /** Suma acumulada del coste comprometido en orden de fecha de rodaje. */
  acumulado: number;
  /** Estado de la fianza según el acta de cierre (gestion.cierre) y su importe (gestion.costes.fianza). */
  fianza: SeguimientoFianza;
}

export function filaMando(fila: FilaPresupuesto, costesFicha: unknown, cierreFicha?: unknown, hoy = ""): FilaMando {
  const costes = leerCostes(costesFicha);
  const extras = importe(costes.extra);
  const fianza = importe(costes.fianza);
  const estimado = bloque(fila.alquiler, fila.tasas.total, extras, fianza);
  const cerrada = esCerrada(fila.entrada.estado);
  const tasasReales = costes.tasas !== undefined;
  const comprometido = cerrada ? bloque(fila.alquiler, tasasReales ? importe(costes.tasas) : fila.tasas.total, extras, fianza) : null;
  const desviacion = comprometido ? redondear(comprometido.total - estimado.total) : null;
  return {
    id: fila.entrada.id,
    nombre: fila.entrada.nombre,
    estado: fila.entrada.estado,
    cerrada,
    fechaRodaje: fila.plazo.fechaRodaje,
    limitePermiso: fila.plazo.limite,
    estadoPlazo: fila.plazo.estado,
    estimado,
    comprometido,
    tasasReales: cerrada && tasasReales,
    desviacion,
    desviacionPct: desviacion !== null && estimado.total > 0 ? (desviacion / estimado.total) * 100 : null,
    acumulado: 0,
    fianza: seguimientoFianza(fianza, cierreFicha, fila.plazo.fechaRodaje, fila.jornadasRodaje, hoy),
  };
}

export interface ResumenFianzas {
  /** Localizaciones con fianza (importe o estado), las que hay que recuperar primero arriba. */
  filas: FilaMando[];
  /** Importe aún en manos de la propiedad (depositada o en revisión). */
  porRecuperar: number;
  enRevision: number;
  devuelta: number;
  /** Localizaciones con fianza viva cuyo rodaje ya terminó, y su importe. */
  atrasadas: number;
  importeAtrasadas: number;
  /** Con importe de fianza pero sin estado anotado en el acta de cierre. */
  sinRegistrar: number;
}

const PRIORIDAD_FIANZA: Record<NivelFianza, number> = { recuperar: 0, vigilar: 1, sinRegistrar: 2, devuelta: 3, ninguna: 4 };

export function resumenFianzas(filas: readonly FilaMando[]): ResumenFianzas {
  const conFianza = filas.filter((f) => f.fianza.nivel !== "ninguna").sort((a, b) => PRIORIDAD_FIANZA[a.fianza.nivel] - PRIORIDAD_FIANZA[b.fianza.nivel] || (a.fianza.finRodaje ?? "9").localeCompare(b.fianza.finRodaje ?? "9") || a.nombre.localeCompare(b.nombre, "es"));
  const vivas = conFianza.filter((f) => fianzaPendiente(f.fianza.estado));
  const atrasadas = vivas.filter((f) => f.fianza.nivel === "recuperar");
  const suma = (lista: readonly FilaMando[]) => redondear(lista.reduce((a, f) => a + f.fianza.importe, 0));
  return {
    filas: conFianza,
    porRecuperar: suma(vivas),
    enRevision: suma(vivas.filter((f) => f.fianza.estado === "revision")),
    devuelta: suma(conFianza.filter((f) => f.fianza.estado === "devuelta")),
    atrasadas: atrasadas.length,
    importeAtrasadas: suma(atrasadas),
    sinRegistrar: conFianza.filter((f) => f.fianza.nivel === "sinRegistrar").length,
  };
}

export interface ResumenMando {
  /** Filas en orden de fecha de rodaje (sin fecha, al final), con el acumulado calculado. */
  filas: FilaMando[];
  estimado: BloqueCoste;
  comprometido: BloqueCoste;
  /** Estimación de lo que aún no está cerrado (propuestas y en gestión). */
  pendiente: BloqueCoste;
  /** Estimado de las cerradas: la base para medir la desviación. */
  estimadoCerradas: number;
  desviacion: number;
  desviacionPct: number | null;
  /** Comprometido más pendiente: lo que costaría el proyecto si todo se cierra como está. */
  previsionTotal: number;
  objetivo: number | null;
  /** Previsión menos presupuesto previsto (positivo = por encima). */
  desviacionObjetivo: number | null;
  cerradas: number;
  abiertas: number;
  /** Cerradas cuyas tasas aún son la estimación municipal. */
  tasasSinImporteReal: number;
  sinTarifa: number;
  /** Seguimiento de fianzas (acta de cierre de cada localización). */
  fianzas: ResumenFianzas;
}

const suma = (bloques: readonly BloqueCoste[]): BloqueCoste => bloque(
  redondear(bloques.reduce((a, b) => a + b.alquiler, 0)),
  redondear(bloques.reduce((a, b) => a + b.tasas, 0)),
  redondear(bloques.reduce((a, b) => a + b.extras, 0)),
  redondear(bloques.reduce((a, b) => a + b.fianza, 0)),
);

export function resumenMando(filasBase: readonly FilaMando[], objetivo: number | null): ResumenMando {
  const ordenadas = [...filasBase].sort((a, b) => (a.fechaRodaje ?? "9999").localeCompare(b.fechaRodaje ?? "9999") || a.nombre.localeCompare(b.nombre, "es"));
  let acumulado = 0;
  const filas = ordenadas.map((fila) => {
    acumulado = redondear(acumulado + (fila.comprometido?.total ?? 0));
    return { ...fila, acumulado };
  });
  const cerradas = filas.filter((f) => f.cerrada);
  const abiertas = filas.filter((f) => !f.cerrada);
  const estimado = suma(filas.map((f) => f.estimado));
  const comprometido = suma(cerradas.map((f) => f.comprometido as BloqueCoste));
  const pendiente = suma(abiertas.map((f) => f.estimado));
  const estimadoCerradas = redondear(cerradas.reduce((a, f) => a + f.estimado.total, 0));
  const desviacion = redondear(comprometido.total - estimadoCerradas);
  const previsionTotal = redondear(comprometido.total + pendiente.total);
  return {
    filas,
    estimado,
    comprometido,
    pendiente,
    estimadoCerradas,
    desviacion,
    desviacionPct: estimadoCerradas > 0 ? (desviacion / estimadoCerradas) * 100 : null,
    previsionTotal,
    objetivo,
    desviacionObjetivo: objetivo !== null ? redondear(previsionTotal - objetivo) : null,
    cerradas: cerradas.length,
    abiertas: abiertas.length,
    tasasSinImporteReal: cerradas.filter((f) => !f.tasasReales).length,
    sinTarifa: filas.filter((f) => f.estimado.alquiler === 0).length,
    fianzas: resumenFianzas(filas),
  };
}

// ---------------------------------------------------------------- Calendario unificado

export type TipoEventoCalendario = "jornada" | "rodaje" | "limite";
export type NivelEvento = "fuera" | "urgente" | "enPlazo" | "neutro";

export interface EventoCalendario {
  /** YYYY-MM-DD */
  fecha: string;
  tipo: TipoEventoCalendario;
  titulo: string;
  detalle: string;
  nivel: NivelEvento;
  /** Localización a la que se refiere (si es una sola). */
  localizacionId?: string;
}

export interface JornadaCalendario {
  titulo: string;
  fecha: string;
  /** Nombres de las localizaciones de la jornada, en orden. */
  localizaciones: readonly string[];
}

export const ETIQUETA_TIPO_EVENTO: Record<TipoEventoCalendario, string> = {
  jornada: "Hoja de jornada",
  rodaje: "Rodaje previsto",
  limite: "Plazo de permiso",
};

/**
 * Cruza las hojas de jornada del proyecto con los rodajes previstos y los plazos de los permisos. El plazo de presentación
 * (días hábiles de antelación) y la fecha límite del trámite aparecen como vencimientos: los pendientes próximos o ya
 * vencidos llevan el nivel «urgente» o «fuera».
 */
export function eventosCalendario(
  filas: readonly FilaPresupuesto[],
  jornadas: readonly JornadaCalendario[],
  tramites: Readonly<Record<string, unknown>>,
  hoy: string,
): EventoCalendario[] {
  const eventos: EventoCalendario[] = [];
  for (const jornada of jornadas) {
    if (!esIsoValido(jornada.fecha)) continue;
    eventos.push({ fecha: jornada.fecha, tipo: "jornada", titulo: jornada.titulo, detalle: jornada.localizaciones.join(" · "), nivel: "neutro" });
  }
  for (const fila of filas) {
    const nombre = fila.entrada.nombre;
    if (fila.plazo.fechaRodaje) {
      eventos.push({ fecha: fila.plazo.fechaRodaje, tipo: "rodaje", titulo: nombre, detalle: "", nivel: "neutro", localizacionId: fila.entrada.id });
    }
    if (fila.plazo.limite) {
      const nivel: NivelEvento = fila.plazo.estado === "fuera" ? "fuera" : fila.plazo.estado === "urgente" ? "urgente" : "enPlazo";
      eventos.push({ fecha: fila.plazo.limite, tipo: "limite", titulo: `Presentar permiso: ${nombre}`, detalle: ETIQUETA_ESTADO_PLAZO[fila.plazo.estado], nivel, localizacionId: fila.entrada.id });
    }
    const tramite = leerTramite(tramites[fila.entrada.id]);
    if (tramite.fechaLimite && esIsoValido(tramite.fechaLimite) && tramite.estado !== "concedido" && tramite.estado !== "denegado") {
      const alerta = evaluarTramite(tramite, hoy);
      const nivel: NivelEvento = alerta.nivel === "vencido" ? "fuera" : alerta.nivel === "urgente" ? "urgente" : "enPlazo";
      eventos.push({ fecha: tramite.fechaLimite, tipo: "limite", titulo: `Trámite del permiso: ${nombre}`, detalle: alerta.texto, nivel, localizacionId: fila.entrada.id });
    }
  }
  const prioridad: Record<TipoEventoCalendario, number> = { limite: 0, jornada: 1, rodaje: 2 };
  return eventos.sort((a, b) => a.fecha.localeCompare(b.fecha) || prioridad[a.tipo] - prioridad[b.tipo] || a.titulo.localeCompare(b.titulo, "es"));
}

/** Vencimientos pendientes que piden atención ya: fuera de plazo o urgentes, los primeros los más críticos. */
export const vencimientosCriticos = (eventos: readonly EventoCalendario[]) =>
  eventos.filter((e) => e.tipo === "limite" && (e.nivel === "fuera" || e.nivel === "urgente")).sort((a, b) => (a.nivel === b.nivel ? a.fecha.localeCompare(b.fecha) : a.nivel === "fuera" ? -1 : 1));

/** Eventos agrupados por día (YYYY-MM-DD). */
export function eventosPorDia(eventos: readonly EventoCalendario[]): Map<string, EventoCalendario[]> {
  const mapa = new Map<string, EventoCalendario[]>();
  for (const evento of eventos) mapa.set(evento.fecha, [...(mapa.get(evento.fecha) ?? []), evento]);
  return mapa;
}

/**
 * Semanas (lunes a domingo) de un mes «YYYY-MM»; los días de relleno de otros meses vienen como null.
 */
export function semanasDelMes(mes: string): Array<Array<string | null>> {
  const [anio, numero] = mes.split("-").map(Number);
  if (!Number.isInteger(anio) || !Number.isInteger(numero) || numero < 1 || numero > 12) return [];
  const diasMes = new Date(Date.UTC(anio, numero, 0)).getUTCDate();
  const primero = (new Date(Date.UTC(anio, numero - 1, 1)).getUTCDay() + 6) % 7;
  const celdas: Array<string | null> = Array.from({ length: primero }, () => null);
  for (let dia = 1; dia <= diasMes; dia += 1) celdas.push(`${mes}-${String(dia).padStart(2, "0")}`);
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas: Array<Array<string | null>> = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
}

/** Suma o resta meses a «YYYY-MM». */
export function desplazarMes(mes: string, delta: number): string {
  const [anio, numero] = mes.split("-").map(Number);
  const fecha = new Date(Date.UTC(anio, numero - 1 + delta, 1));
  return `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Mes con el primer evento que aún no ha pasado (o el último, o el actual si no hay eventos). */
export function mesInicialCalendario(eventos: readonly EventoCalendario[], hoy: string): string {
  const siguiente = eventos.find((e) => e.fecha >= hoy) ?? eventos[eventos.length - 1];
  return (siguiente?.fecha ?? hoy).slice(0, 7);
}

// ---------------------------------------------------------------- Exportación

const ETIQUETA_ESTADO: Record<string, string> = { PROPUESTA: "Propuesta", PENDIENTE: "En gestión", APROBADA: "Aprobada", CONTRATADA: "Contratada", DESCARTADA: "Descartada" };
export const etiquetaEstadoLocalizacion = (estado: string) => ETIQUETA_ESTADO[estado] ?? estado;

export const CABECERA_CSV_MANDO = [
  "Localización", "Estado", "Situación", "Fecha de rodaje", "Límite de presentación del permiso", "Semáforo del permiso",
  "Estimado: alquiler (€)", "Estimado: tasas municipales (€)", "Estimado: extras (€)", "Estimado: total (€)",
  "Comprometido: alquiler (€)", "Comprometido: tasas (€)", "Origen de las tasas", "Comprometido: extras (€)", "Comprometido: total (€)",
  "Fianza (€)", "Estado de la fianza", "Devolución de la fianza", "Desviación (€)", "Desviación (%)", "Acumulado comprometido (€)",
] as const;

/** Cuadro de control económico en CSV (UTF-8 con BOM, «;» y coma decimal): una fila por localización y una de totales. */
export function csvCuadroControl(resumen: ResumenMando): string {
  const n = (valor: number) => redondear(valor);
  const filas: Celda[][] = [[...CABECERA_CSV_MANDO]];
  for (const f of resumen.filas) {
    filas.push([
      f.nombre, etiquetaEstadoLocalizacion(f.estado), f.cerrada ? "Cerrada / comprometida" : "Estimada", f.fechaRodaje ?? "", f.limitePermiso ?? "", ETIQUETA_ESTADO_PLAZO[f.estadoPlazo],
      n(f.estimado.alquiler), n(f.estimado.tasas), n(f.estimado.extras), n(f.estimado.total),
      f.comprometido ? n(f.comprometido.alquiler) : "", f.comprometido ? n(f.comprometido.tasas) : "", f.comprometido ? (f.tasasReales ? "Real" : "Estimación") : "", f.comprometido ? n(f.comprometido.extras) : "", f.comprometido ? n(f.comprometido.total) : "",
      n(f.comprometido ? f.comprometido.fianza : f.estimado.fianza), f.fianza.nivel === "ninguna" ? "" : f.fianza.nivel === "sinRegistrar" ? "Sin registrar" : etiquetaEstadoFianza(f.fianza.estado), f.fianza.fecha ?? "", f.desviacion ?? "", f.desviacionPct === null ? "" : n(f.desviacionPct), f.cerrada ? f.acumulado : "",
    ]);
  }
  filas.push([
    "TOTAL", "", "", "", "", "",
    resumen.estimado.alquiler, resumen.estimado.tasas, resumen.estimado.extras, resumen.estimado.total,
    resumen.comprometido.alquiler, resumen.comprometido.tasas, "", resumen.comprometido.extras, resumen.comprometido.total,
    n(resumen.comprometido.fianza + resumen.pendiente.fianza), `Por recuperar: ${n(resumen.fianzas.porRecuperar)}`, "", resumen.desviacion, resumen.desviacionPct === null ? "" : n(resumen.desviacionPct), resumen.comprometido.total,
  ]);
  return generarCsv(filas);
}
