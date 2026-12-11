// Gestor de permisos de rodaje: organismo tramitador, estado del trámite, expediente, presentación en sede, plazo legal y
// fecha límite. La tasa municipal se anota en gestion.costes.tasas (el mismo dato que el control económico).
// Es información INTERNA de producción: vive en locations.extra.gestion.tramite (sin columnas nuevas), no está en ninguna
// lista blanca de salida (lib/privacidad.ts, lib/presentacion-cliente.ts) y nunca llega a invitados ni a ?vista=cliente.
// Lógica pura, sin acceso a datos ni al navegador.
import type { GestionLocalizacion } from "./gestion-localizacion";
import { calcularPlazo, type MotivoPlazo, type ResultadoPlazo } from "./plazos-tramitacion";
import type { PermisoEstado } from "./propiedad-permisos";

export const ORGANISMOS_TRAMITE = [
  { id: "ayuntamiento", etiqueta: "Ayuntamiento de Madrid" },
  { id: "comunidad", etiqueta: "Comunidad de Madrid" },
  { id: "patrimonio", etiqueta: "Patrimonio" },
  { id: "transporte", etiqueta: "Transporte (ADIF, Metro, AENA)" },
  { id: "naturaleza", etiqueta: "Naturaleza y costas (Parques, Costas, Cuencas)" },
  { id: "privado", etiqueta: "Privado" },
  { id: "otros", etiqueta: "Otros" },
] as const;

export const ESTADOS_TRAMITE = [
  // El id «sin_iniciar» se conserva para no perder lo ya guardado.
  { id: "sin_iniciar", etiqueta: "Borrador" },
  { id: "presentado", etiqueta: "Presentado" },
  { id: "tasa_pagada", etiqueta: "Tasa pagada" },
  { id: "subsanacion", etiqueta: "Subsanación" },
  { id: "concedido", etiqueta: "Concedido" },
  { id: "denegado", etiqueta: "Denegado" },
] as const;

/** Documentación habitual para preparar el expediente antes de entrar al formulario (checklist rápido de la ficha de trámite). */
export const DOCUMENTOS_TRAMITE = [
  { id: "memoria", etiqueta: "Memoria descriptiva y plan de rodaje" },
  { id: "seguro", etiqueta: "Seguro de Responsabilidad Civil y recibo al corriente" },
  { id: "plano", etiqueta: "Plano acotado de ocupación / reserva de estacionamiento" },
  { id: "identidad", etiqueta: "Escrituras/poderes o DNI del solicitante" },
  { id: "tasa", etiqueta: "Justificante de autoliquidación de tasa" },
] as const;

export type DocumentoTramite = (typeof DOCUMENTOS_TRAMITE)[number]["id"];
export type OrganismoTramite = (typeof ORGANISMOS_TRAMITE)[number]["id"];
export type EstadoTramite = (typeof ESTADOS_TRAMITE)[number]["id"];

export interface TramitePermiso {
  organismo?: OrganismoTramite;
  estado?: EstadoTramite;
  expediente?: string;
  /** Ayuntamiento u oficina concreta que tramita (texto libre). */
  ayuntamiento?: string;
  /** Fecha de presentación en la sede electrónica, YYYY-MM-DD. */
  fechaPresentacion?: string;
  /** Plazo legal estimado de resolución, en días hábiles. */
  plazoHabiles?: number;
  /** Fecha límite de tramitación, YYYY-MM-DD. */
  fechaLimite?: string;
  /** Documentos del checklist ya preparados (ids de DOCUMENTOS_TRAMITE, sin repetir y en el orden del checklist). */
  documentos?: DocumentoTramite[];
}

export const MAX_EXPEDIENTE = 60;
export const MAX_AYUNTAMIENTO = 60;
export const MAX_PLAZO_HABILES = 120;
/** A partir de cuántos días de la fecha límite el aviso pasa a ser urgente. */
export const DIAS_URGENTE = 7;

const ORGANISMOS = new Set<string>(ORGANISMOS_TRAMITE.map((o) => o.id));
const ESTADOS = new Set<string>(ESTADOS_TRAMITE.map((e) => e.id));
const DOCUMENTOS = new Set<string>(DOCUMENTOS_TRAMITE.map((d) => d.id));
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Fecha real y con formato YYYY-MM-DD. */
export function fechaValida(valor: unknown): valor is string {
  if (typeof valor !== "string" || !FECHA.test(valor)) return false;
  const d = new Date(`${valor}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/** Normaliza lo guardado: solo valores conocidos, expediente recortado y fechas reales. */
export function leerTramite(valor: unknown): TramitePermiso {
  if (!esObjeto(valor)) return {};
  const salida: TramitePermiso = {};
  if (typeof valor.organismo === "string" && ORGANISMOS.has(valor.organismo)) salida.organismo = valor.organismo as OrganismoTramite;
  if (typeof valor.estado === "string" && ESTADOS.has(valor.estado)) salida.estado = valor.estado as EstadoTramite;
  if (typeof valor.expediente === "string" && valor.expediente.trim()) salida.expediente = valor.expediente.trim().slice(0, MAX_EXPEDIENTE);
  if (typeof valor.ayuntamiento === "string" && valor.ayuntamiento.trim()) salida.ayuntamiento = valor.ayuntamiento.slice(0, MAX_AYUNTAMIENTO);
  if (fechaValida(valor.fechaPresentacion)) salida.fechaPresentacion = valor.fechaPresentacion;
  const plazo = typeof valor.plazoHabiles === "number" || typeof valor.plazoHabiles === "string" ? Number(valor.plazoHabiles) : NaN;
  if (Number.isInteger(plazo) && plazo >= 1 && plazo <= MAX_PLAZO_HABILES) salida.plazoHabiles = plazo;
  if (fechaValida(valor.fechaLimite)) salida.fechaLimite = valor.fechaLimite;
  if (Array.isArray(valor.documentos)) {
    // Solo ids conocidos, sin repetir y en el orden del checklist (lo guardado nunca altera el expediente).
    const marcados = new Set(valor.documentos.filter((id): id is string => typeof id === "string" && DOCUMENTOS.has(id)));
    const documentos = DOCUMENTOS_TRAMITE.filter((d) => marcados.has(d.id)).map((d) => d.id);
    if (documentos.length > 0) salida.documentos = documentos;
  }
  return salida;
}

/** Hay trámite si hay organismo, estado, expediente o fecha; marcar documentos del checklist no cuenta como iniciar el trámite. */
export const hayTramite = (valor: unknown) => Object.keys(leerTramite(valor)).filter((clave) => clave !== "documentos").length > 0;

/** Marca o desmarca un documento del checklist y devuelve el trámite normalizado. */
export function conDocumento(actual: unknown, documento: DocumentoTramite, marcado: boolean): TramitePermiso {
  const base = leerTramite(actual);
  const documentos = new Set(base.documentos ?? []);
  if (marcado) documentos.add(documento);
  else documentos.delete(documento);
  return leerTramite({ ...base, documentos: [...documentos] });
}

/** Aplica un cambio parcial y devuelve el trámite normalizado (un texto vacío borra el campo). */
export function conTramite(actual: unknown, cambios: Partial<Record<keyof TramitePermiso, string | undefined>>): TramitePermiso {
  const base: Record<string, unknown> = { ...leerTramite(actual) };
  for (const [clave, valor] of Object.entries(cambios)) {
    if (valor === undefined || valor === "") delete base[clave];
    else base[clave] = valor;
  }
  return leerTramite(base);
}

const LEGADO: Record<EstadoTramite, PermisoEstado> = {
  sin_iniciar: "PENDIENTE",
  presentado: "EN_TRAMITE",
  tasa_pagada: "EN_TRAMITE",
  subsanacion: "EN_TRAMITE",
  concedido: "APROBADO",
  denegado: "DENEGADO",
};

/**
 * Los consumidores antiguos (insignias, tablero, comparador, jornadas, filtros, CSV) leen permisoEstado y permisoFecha.
 * Para que sigan coherentes, al editar el trámite se derivan esos dos campos. Una denegación o una condición ya anotadas a
 * mano se respetan, salvo que el permiso se conceda.
 */
export function camposLegadoDe(
  tramite: TramitePermiso,
  actual: Pick<GestionLocalizacion, "permisoEstado" | "permisoFecha" | "tramite"> | undefined,
): Pick<GestionLocalizacion, "permisoEstado" | "permisoFecha"> {
  // Una denegación que venía del propio trámite se deshace al cambiar su estado; la anotada a mano se respeta.
  const denegadoPorTramite = leerTramite(actual?.tramite).estado === "denegado";
  const previo = denegadoPorTramite ? "" : (actual?.permisoEstado ?? "");
  let permisoEstado: GestionLocalizacion["permisoEstado"] = previo;
  if (tramite.estado) {
    const derivado = LEGADO[tramite.estado];
    if (tramite.estado === "concedido") permisoEstado = previo === "CONDICIONADO" ? "CONDICIONADO" : derivado;
    else permisoEstado = previo === "DENEGADO" ? "DENEGADO" : derivado;
  } else if (denegadoPorTramite) {
    permisoEstado = "";
  }
  return { permisoEstado, permisoFecha: tramite.fechaLimite ?? "" };
}

/** Cambios de gestión para guardar un trámite editado: el propio trámite y los dos campos derivados. */
export function cambiosDeTramite(tramite: TramitePermiso, actual: Partial<GestionLocalizacion> | undefined): Partial<GestionLocalizacion> {
  return { tramite, ...camposLegadoDe(tramite, actual) };
}

// ---------- Situación del permiso ----------

export type SituacionPermiso = "concedido" | "tramite" | "sinIniciar" | "denegado";

type GestionPermiso = { tramite?: unknown; permisoEstado?: string } | undefined;

/** En qué punto está el permiso, mirando el trámite y el campo antiguo (permisoEstado). */
export function situacionPermiso(gestion: GestionPermiso): SituacionPermiso {
  const estado = leerTramite(gestion?.tramite).estado;
  const legado = gestion?.permisoEstado ?? "";
  if (estado === "concedido" || legado === "APROBADO" || legado === "CONDICIONADO") return "concedido";
  if (estado === "denegado" || legado === "DENEGADO") return "denegado";
  if (estado === "presentado" || estado === "tasa_pagada" || estado === "subsanacion" || legado === "EN_TRAMITE") return "tramite";
  return "sinIniciar";
}

/** Concedido (también con condiciones) o denegado: ya no hay plazo que vigilar. null si sigue sin resolver. */
export function permisoResuelto(gestion: GestionPermiso): "concedido" | "denegado" | null {
  const situacion = situacionPermiso(gestion);
  return situacion === "concedido" || situacion === "denegado" ? situacion : null;
}

/** Las localizaciones con el permiso resuelto, para pasarlas ya calculadas a vistas que no pueden leer el trámite. */
export function permisosResueltos(gestion: Record<string, GestionPermiso>): Record<string, "concedido" | "denegado"> {
  const salida: Record<string, "concedido" | "denegado"> = {};
  for (const [id, datos] of Object.entries(gestion)) {
    const resuelto = permisoResuelto(datos);
    if (resuelto) salida[id] = resuelto;
  }
  return salida;
}

/**
 * Plazo de presentación teniendo en cuenta el permiso: resuelto, no hay fecha límite ni días de retraso. Los días del plazo
 * legal se conservan porque el semáforo del expediente los usa como plazo orientativo.
 */
export function plazoSegunPermiso(motivo: MotivoPlazo, fechaRodaje: string | null | undefined, gestion: GestionPermiso, hoy?: string): ResultadoPlazo {
  const plazo = calcularPlazo(motivo, fechaRodaje, hoy);
  const resuelto = permisoResuelto(gestion);
  return resuelto ? { ...plazo, estado: resuelto, limite: null, diasHabiles: null } : plazo;
}

/**
 * El trámite con el estado que da por bueno situacionPermiso: un permiso concedido o denegado en el campo antiguo también
 * está resuelto y no tiene plazo que vigilar. Solo para leer y avisar: al editar se parte siempre del trámite guardado.
 */
export function tramiteSegunPermiso(gestion: GestionPermiso): unknown {
  const resuelto = permisoResuelto(gestion);
  return resuelto ? { ...leerTramite(gestion?.tramite), estado: resuelto } : gestion?.tramite;
}

// ---------- Alertas ----------

export type NivelAlertaTramite = "sin_datos" | "ok" | "pendiente" | "urgente" | "vencido";

export interface AlertaTramite {
  nivel: NivelAlertaTramite;
  /** Días hasta la fecha límite (negativo si ya pasó); null si no hay fecha. */
  dias: number | null;
  texto: string;
  /** Hay que avisar: el permiso no está concedido y tiene algo pendiente. */
  requiereAtencion: boolean;
}

const DIA_MS = 86_400_000;
const aDias = (fecha: string) => Math.round(Date.parse(`${fecha}T00:00:00Z`) / DIA_MS);

/** Hoy en Madrid (YYYY-MM-DD). */
export const hoyMadrid = (ahora: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(ahora);

const fechaCorta = (fecha: string) => fecha.split("-").reverse().join("/");

/**
 * Qué avisar de un permiso. Concedido no avisa. Sin concesión: «vencido» si la fecha límite ya pasó, «urgente» si faltan
 * pocos días y «pendiente» en el resto de casos (con o sin fecha).
 */
export function evaluarTramite(valor: unknown, hoy: string = hoyMadrid()): AlertaTramite {
  const tramite = leerTramite(valor);
  if (!tramite.estado && !tramite.organismo && !tramite.expediente && !tramite.fechaLimite) {
    return { nivel: "sin_datos", dias: null, texto: "", requiereAtencion: false };
  }
  if (tramite.estado === "concedido") return { nivel: "ok", dias: null, texto: "Permiso concedido", requiereAtencion: false };
  const dias = tramite.fechaLimite ? aDias(tramite.fechaLimite) - aDias(hoy) : null;
  const estado = tramite.estado ?? "sin_iniciar";
  const etiquetaEstado = ESTADOS_TRAMITE.find((e) => e.id === estado)?.etiqueta ?? "Borrador";
  if (estado === "denegado") return { nivel: "vencido", dias: null, texto: "Permiso denegado", requiereAtencion: true };
  if (estado === "subsanacion" && (dias === null || dias >= 0)) {
    return { nivel: "urgente", dias, texto: "Permiso en subsanación: el organismo pide corregir el expediente", requiereAtencion: true };
  }
  if (dias !== null && dias < 0) {
    return { nivel: "vencido", dias, texto: `Permiso fuera de plazo (${etiquetaEstado.toLowerCase()}; límite ${fechaCorta(tramite.fechaLimite as string)})`, requiereAtencion: true };
  }
  if (dias !== null && dias <= DIAS_URGENTE) {
    return {
      nivel: "urgente",
      dias,
      texto: `Permiso pendiente: ${dias === 0 ? "vence hoy" : dias === 1 ? "vence mañana" : `quedan ${dias} días`} (${etiquetaEstado.toLowerCase()})`,
      requiereAtencion: true,
    };
  }
  return {
    nivel: "pendiente",
    dias,
    texto: dias === null ? `Permiso pendiente (${etiquetaEstado.toLowerCase()}, sin fecha límite)` : `Permiso pendiente (${etiquetaEstado.toLowerCase()}; límite ${fechaCorta(tramite.fechaLimite as string)})`,
    requiereAtencion: true,
  };
}

export const etiquetaOrganismo = (id: unknown) => ORGANISMOS_TRAMITE.find((o) => o.id === id)?.etiqueta ?? "";
export const etiquetaEstadoTramite = (id: unknown) => ESTADOS_TRAMITE.find((e) => e.id === id)?.etiqueta ?? "";
