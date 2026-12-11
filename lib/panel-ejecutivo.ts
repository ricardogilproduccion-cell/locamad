// Panel Ejecutivo de Proyecto: el estado real de toda la producción de un vistazo (embudo, permisos y plazos, dinero,
// cobertura de jornadas y planes B, y lo que ha opinado el cliente). Funciones puras sobre los mismos cálculos del Centro
// de Mando, el expediente y los Cover Sets. INTERNO: datos económicos, de permisos y de contacto, solo equipo de gestión.

import { filaMando, resumenMando, type ResumenMando } from "./centro-mando";
import { contextoCover, type EntradaCover } from "./cover-sets";
import { puntosDocumentales, type PuntoDocumental } from "./estado-documental";
import { evaluarExpediente, hayExpediente } from "./expediente-plazos";
import type { GestionLocalizacion } from "./gestion-localizacion";
import { detectarCondiciones } from "./plazos-tramitacion";
import { ESTADOS_PRESUPUESTO, calcularFila, type EntradaPresupuesto, type FilaPresupuesto } from "./presupuesto-proyecto";
import { evaluarTramite, leerTramite } from "./tramite-permiso";
import { leerValoraciones, type ValoracionCliente } from "./valoracion-cliente";

export interface ContactoSet {
  nombre: string;
  rol: string;
  telefono: string;
  email: string;
}

/** Todo lo que el panel y el pack operativo necesitan saber de una localización del proyecto. */
export interface SetProyecto {
  entrada: EntradaPresupuesto;
  /** Estado de la localización dentro del proyecto (asignación); vacío en «Todos los proyectos». */
  estadoScouting: string;
  gestion: Partial<GestionLocalizacion> | undefined;
  direccion: string;
  municipio: string;
  latitud: number | null;
  longitud: number | null;
  potenciaKw: number | null;
  tomaAgua: boolean;
  galiboM: number | null;
  /** Contactos de la ficha del catálogo (además del anotado en la gestión). */
  contactos: readonly ContactoSet[];
}

export interface JornadaPanel {
  titulo: string;
  fecha: string;
  /** Ids de las localizaciones de la jornada, en orden. */
  localizaciones: readonly string[];
}

export interface DatosPanel {
  /** «todos» o el id del proyecto activo. */
  proyectoId: string;
  sets: readonly SetProyecto[];
  /** Catálogo completo, para resolver los planes B. */
  catalogoCover: readonly EntradaCover[];
  jornadas: readonly JornadaPanel[];
  objetivo: number | null;
  /** YYYY-MM-DD */
  hoy: string;
}

// ---------------------------------------------------------------- Embudo

export type Etapa = "propuesta" | "valoracion" | "gestion" | "confirmada" | "descartada";

export const ETAPAS_EMBUDO: ReadonlyArray<{ id: Etapa; etiqueta: string }> = [
  { id: "propuesta", etiqueta: "Propuesta" },
  { id: "valoracion", etiqueta: "En valoración" },
  { id: "gestion", etiqueta: "En gestión" },
  { id: "confirmada", etiqueta: "Confirmada" },
  { id: "descartada", etiqueta: "Descartada" },
];

export const REGLA_EMBUDO =
  "Cada localización cuenta una vez, en su etapa más avanzada. «En valoración»: aún propuesta, pero preseleccionada o ya valorada por el cliente. «En gestión»: pendiente de confirmar o con permiso en trámite. «Confirmada»: aprobada o contratada.";

/** En qué etapa del embudo está. La asignación nace «en valoración», así que ese valor por sí solo no cuenta. */
export function etapaDe(estado: string, estadoScouting: string, valorada: boolean): Etapa {
  if (estado === "DESCARTADA" || estadoScouting === "DESCARTADA") return "descartada";
  if (estado === "APROBADA" || estado === "CONTRATADA" || estadoScouting === "APROBADA" || estadoScouting === "CONFIRMADA") return "confirmada";
  if (estado === "PENDIENTE" || estadoScouting === "PERMISO_SOLICITADO" || estadoScouting === "TRAMITANDO_PERMISO") return "gestion";
  return valorada || estadoScouting === "PRESELECCIONADA" ? "valoracion" : "propuesta";
}

// ---------------------------------------------------------------- Permisos

export type SituacionPermiso = "concedido" | "tramite" | "sinIniciar" | "denegado";

export const SITUACIONES_PERMISO: ReadonlyArray<{ id: SituacionPermiso; etiqueta: string }> = [
  { id: "concedido", etiqueta: "Concedido" },
  { id: "tramite", etiqueta: "En trámite" },
  { id: "sinIniciar", etiqueta: "Sin iniciar" },
  { id: "denegado", etiqueta: "Denegado" },
];

export function situacionPermiso(gestion: Partial<GestionLocalizacion> | undefined): SituacionPermiso {
  const estado = leerTramite(gestion?.tramite).estado;
  const legado = gestion?.permisoEstado ?? "";
  if (estado === "concedido" || legado === "APROBADO" || legado === "CONDICIONADO") return "concedido";
  if (estado === "denegado" || legado === "DENEGADO") return "denegado";
  if (estado === "presentado" || estado === "tasa_pagada" || estado === "subsanacion" || legado === "EN_TRAMITE") return "tramite";
  return "sinIniciar";
}

export interface AlertaPanel {
  id: string;
  nombre: string;
  nivel: "rojo" | "ambar";
  /** Texto fijo (traducible); la fecha, si la hay, va aparte. */
  texto: string;
  fecha: string | null;
  zbedep: boolean;
}

/**
 * El trámite con el estado que da por bueno situacionPermiso: un permiso concedido o denegado en el campo antiguo
 * (permisoEstado) también está resuelto y no tiene plazo que vigilar. Es el criterio del Panel, el Pack y el Plan de Rodaje.
 */
export function tramiteSegunPermiso(gestion: Partial<GestionLocalizacion> | undefined): unknown {
  const situacion = situacionPermiso(gestion);
  return situacion === "concedido" || situacion === "denegado" ? { ...leerTramite(gestion?.tramite), estado: situacion } : gestion?.tramite;
}

/** La alerta de plazo de una localización (expediente frente a la fecha de rodaje, o trámite vencido); null si no hay. */
export function alertaDe(fila: FilaPresupuesto, gestion: Partial<GestionLocalizacion> | undefined, hoy: string): Omit<AlertaPanel, "id" | "nombre" | "zbedep"> | null {
  const delPermiso = tramiteSegunPermiso(gestion);
  if (fila.plazo.dias > 0 || hayExpediente(delPermiso)) {
    const expediente = evaluarExpediente(delPermiso, gestion?.fechaRodaje, hoy, fila.plazo.dias);
    if (expediente.semaforo === "rojo" || expediente.semaforo === "ambar") return { nivel: expediente.semaforo, texto: expediente.texto, fecha: expediente.fecha };
  }
  const tramite = evaluarTramite(delPermiso, hoy);
  if (tramite.nivel === "vencido" || tramite.nivel === "urgente") return { nivel: tramite.nivel === "vencido" ? "rojo" : "ambar", texto: tramite.texto, fecha: null };
  return null;
}

// ---------------------------------------------------------------- Panel

export interface ValoracionReciente extends ValoracionCliente {
  localizacionId: string;
  localizacion: string;
}

export interface FilaSet {
  set: SetProyecto;
  etapa: Etapa;
  permiso: SituacionPermiso;
  alerta: AlertaPanel | null;
  exterior: boolean;
  /** Nombre del Plan B válido (existe y no está descartado). */
  planB: string | null;
  jornadas: JornadaPanel[];
}

export interface Panel {
  filas: FilaSet[];
  total: number;
  embudo: Array<{ id: Etapa; etiqueta: string; cantidad: number }>;
  permisos: { base: number; concedido: number; tramite: number; sinIniciar: number; denegado: number; pctConcedido: number; pctTramite: number };
  alertas: AlertaPanel[];
  zbedep: { total: number; sinPermiso: number };
  finanzas: ResumenMando;
  cobertura: {
    jornadas: number;
    proximas: number;
    proximaFecha: string | null;
    confirmadasSinJornada: string[];
    exteriores: number;
    cubiertos: number;
    descubiertos: string[];
  };
  valoraciones: { recientes: ValoracionReciente[]; favorita: number; posible: number; descartada: number; total: number };
  /** Cierre documental de las localizaciones confirmadas o en gestión. */
  documental: {
    base: number;
    puntos: Array<{ id: PuntoDocumental["id"]; etiqueta: string; resueltos: number; faltan: string[] }>;
  };
}

/** De cada punto documental, cuántas localizaciones lo tienen resuelto (en verde o no aplicable) y cuáles no. */
function resumenDocumental(filas: readonly FilaSet[]): Panel["documental"] {
  const porFila = filas.map((f) => ({ nombre: f.set.entrada.nombre, puntos: puntosDocumentales(f.set.gestion, f.permiso) }));
  const puntos = puntosDocumentales(undefined, "sinIniciar").map(({ id, etiqueta }) => {
    const faltan = porFila.flatMap(({ nombre, puntos: lista }) => {
      const punto = lista.find((x) => x.id === id);
      // La entrega solo se da por resuelta cuando está hecha; en lo demás, «no aplica» o «sin fianza» no faltan.
      return punto && (punto.tono === "aviso" || punto.tono === "alerta" || (id === "entrega" && punto.tono !== "ok")) ? [nombre] : [];
    });
    return { id, etiqueta, resueltos: filas.length - faltan.length, faltan };
  });
  return { base: filas.length, puntos };
}

export const MAX_VALORACIONES_RECIENTES = 8;

export const esExterior = (set: Pick<SetProyecto, "gestion" | "entrada">) => {
  const ambito = set.gestion?.ambito;
  if (ambito === "Exterior" || ambito === "Mixto") return true;
  return ambito === "Interior" ? false : detectarCondiciones(set.entrada).viaPublica;
};

const porcentaje = (parte: number, base: number) => (base > 0 ? Math.round((parte / base) * 100) : 0);

export function construirPanel({ proyectoId, sets, catalogoCover, jornadas, objetivo, hoy }: DatosPanel): Panel {
  const recibidas: ValoracionReciente[] = [];
  const filas = sets.map((set): FilaSet => {
    const { id, nombre, estado } = set.entrada;
    const valoraciones = leerValoraciones(set.gestion?.clienteFeedback).filter((v) => proyectoId === "todos" || v.proyecto === proyectoId);
    recibidas.push(...valoraciones.map((v) => ({ ...v, localizacionId: id, localizacion: nombre })));
    const etapa = etapaDe(estado, set.estadoScouting, valoraciones.length > 0);
    const alerta = etapa === "descartada" ? null : alertaDe(calcularFila(set.entrada, set.gestion, hoy), set.gestion, hoy);
    const destino = contextoCover(id, catalogoCover)?.planB;
    const planB = destino && catalogoCover.find((c) => c.id === destino.id)?.estado !== "DESCARTADA" ? destino.nombre : null;
    return {
      set,
      etapa,
      permiso: situacionPermiso(set.gestion),
      alerta: alerta ? { ...alerta, id, nombre, zbedep: set.entrada.esZbedepCentro } : null,
      exterior: esExterior(set),
      planB,
      jornadas: jornadas.filter((j) => j.localizaciones.includes(id)),
    };
  });

  const vivas = filas.filter((f) => f.etapa !== "descartada");
  const enMarcha = filas.filter((f) => f.etapa === "confirmada" || f.etapa === "gestion");
  const cuantos = (situacion: SituacionPermiso) => enMarcha.filter((f) => f.permiso === situacion).length;
  const concedido = cuantos("concedido");
  const tramite = cuantos("tramite");

  const finanzas = resumenMando(
    sets
      .filter((set) => (ESTADOS_PRESUPUESTO as readonly string[]).includes(set.entrada.estado) && set.estadoScouting !== "DESCARTADA")
      .map((set) => filaMando(calcularFila(set.entrada, set.gestion, hoy), set.gestion?.costes, set.gestion?.cierre, hoy)),
    objetivo,
  );

  const exteriores = vivas.filter((f) => f.exterior);
  const futuras = jornadas.map((j) => j.fecha).filter((fecha) => fecha >= hoy).sort();
  const recientes = [...recibidas].sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
  const conValor = (valor: ValoracionCliente["valor"]) => recibidas.filter((v) => v.valor === valor).length;

  return {
    filas,
    total: filas.length,
    embudo: ETAPAS_EMBUDO.map((etapa) => ({ ...etapa, cantidad: filas.filter((f) => f.etapa === etapa.id).length })),
    permisos: {
      base: enMarcha.length,
      concedido,
      tramite,
      sinIniciar: cuantos("sinIniciar"),
      denegado: cuantos("denegado"),
      pctConcedido: porcentaje(concedido, enMarcha.length),
      pctTramite: porcentaje(tramite, enMarcha.length),
    },
    alertas: vivas
      .flatMap((f) => (f.alerta ? [f.alerta] : []))
      .sort((a, b) => Number(b.nivel === "rojo") - Number(a.nivel === "rojo") || (a.fecha ?? "9999").localeCompare(b.fecha ?? "9999") || a.nombre.localeCompare(b.nombre, "es")),
    zbedep: {
      total: vivas.filter((f) => f.set.entrada.esZbedepCentro).length,
      sinPermiso: vivas.filter((f) => f.set.entrada.esZbedepCentro && f.permiso !== "concedido").length,
    },
    finanzas,
    documental: resumenDocumental(enMarcha),
    cobertura: {
      jornadas: jornadas.length,
      proximas: futuras.length,
      proximaFecha: futuras[0] ?? null,
      confirmadasSinJornada: filas.filter((f) => f.etapa === "confirmada" && f.jornadas.length === 0).map((f) => f.set.entrada.nombre),
      exteriores: exteriores.length,
      cubiertos: exteriores.filter((f) => f.planB).length,
      descubiertos: exteriores.filter((f) => !f.planB).map((f) => f.set.entrada.nombre),
    },
    valoraciones: {
      recientes: recientes.slice(0, MAX_VALORACIONES_RECIENTES),
      favorita: conValor("favorita"),
      posible: conValor("posible"),
      descartada: conValor("descartada"),
      total: recibidas.length,
    },
  };
}
