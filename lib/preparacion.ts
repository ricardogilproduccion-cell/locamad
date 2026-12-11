// Nivel de preparación logística de una localización para una jornada de rodaje o scouting.
// Lógica pura. Mira lo que producción necesita tener resuelto: confirmación, potencia, gálibo, base, permiso (con su
// plazo respecto a la fecha de la jornada), visita y contacto. Es información INTERNA de producción: nunca se calcula
// ni se pinta para invitados ni en la vista de cliente.
import { calcularPlazo, DIAS_PLAZO, type MotivoPlazo } from "./plazos-tramitacion";
import { evaluarTramite, permisoResuelto } from "./tramite-permiso";

export type NivelPreparacion = "lista" | "casi" | "pendiente" | "bloqueada";
export type EstadoItem = "ok" | "falta" | "alerta" | "na";

export interface DatosPreparacion {
  /** Estado de la localización en el proyecto: PROPUESTA, PENDIENTE, APROBADA, CONTRATADA o DESCARTADA. */
  estado: string;
  potenciaKw: number | null;
  galiboM: number | null;
  baseProd: boolean;
  /** Motivo del permiso de ocupación según la ficha («ninguno» si no hace falta). */
  motivoPermiso: MotivoPlazo;
  /** Estado del permiso: PENDIENTE, EN_TRAMITE, APROBADO, CONDICIONADO, DENEGADO o vacío. */
  permisoEstado: string;
  /** Trámite del permiso (organismo, estado, expediente y fecha límite) si se ha registrado; ver lib/tramite-permiso.ts. */
  tramite?: unknown;
  /** Hoy (YYYY-MM-DD); solo para pruebas. */
  hoy?: string;
  /** Fecha (YYYY-MM-DD) de la jornada, para saber si se llega a tiempo con el permiso. */
  fechaJornada?: string | null;
  /** Nivel de verificación de la ficha: estimado, visitado o verificado. */
  verificacion: string;
  tieneContacto: boolean;
}

export interface ItemPreparacion {
  id: "estado" | "potencia" | "galibo" | "base" | "permiso" | "visita" | "contacto";
  etiqueta: string;
  estado: EstadoItem;
  detalle: string;
}

export interface ResultadoPreparacion {
  nivel: NivelPreparacion;
  /** Puntos resueltos y puntos que cuentan (los que no aplican se descartan). */
  hechos: number;
  total: number;
  items: ItemPreparacion[];
  /** Lo que impide rodar tal cual (permiso denegado o fuera de plazo, localización descartada). */
  bloqueos: string[];
}

export const ETIQUETA_NIVEL: Record<NivelPreparacion, string> = {
  lista: "Lista para rodar",
  casi: "Casi lista",
  pendiente: "Pendiente de resolver",
  bloqueada: "Bloqueada",
};

const ESTADOS_CONFIRMADOS = ["APROBADA", "CONTRATADA"];

export function evaluarPreparacion(datos: DatosPreparacion): ResultadoPreparacion {
  const items: ItemPreparacion[] = [];
  const bloqueos: string[] = [];

  // Estado en el proyecto
  if (datos.estado === "DESCARTADA") {
    items.push({ id: "estado", etiqueta: "Confirmación", estado: "alerta", detalle: "Descartada en este proyecto" });
    bloqueos.push("Localización descartada");
  } else if (ESTADOS_CONFIRMADOS.includes(datos.estado)) {
    items.push({ id: "estado", etiqueta: "Confirmación", estado: "ok", detalle: datos.estado === "CONTRATADA" ? "Contratada" : "Aprobada" });
  } else {
    items.push({ id: "estado", etiqueta: "Confirmación", estado: "falta", detalle: datos.estado === "PENDIENTE" ? "En gestión" : "Propuesta sin confirmar" });
  }

  items.push(
    datos.potenciaKw !== null
      ? { id: "potencia", etiqueta: "Potencia", estado: "ok", detalle: `${datos.potenciaKw} kW` }
      : { id: "potencia", etiqueta: "Potencia", estado: "falta", detalle: "Sin confirmar" },
  );
  items.push(
    datos.galiboM !== null
      ? { id: "galibo", etiqueta: "Gálibo", estado: "ok", detalle: `${datos.galiboM} m` }
      : { id: "galibo", etiqueta: "Gálibo", estado: "falta", detalle: "Sin medir" },
  );
  items.push(
    datos.baseProd
      ? { id: "base", etiqueta: "Base de producción", estado: "ok", detalle: "Disponible" }
      : { id: "base", etiqueta: "Base de producción", estado: "falta", detalle: "Sin base" },
  );

  // Permiso: cuenta si la ficha dice que hace falta o si ya hay un trámite registrado
  const alertaTramite = evaluarTramite(datos.tramite, datos.hoy);
  const hayTramite = alertaTramite.nivel !== "sin_datos";
  if (DIAS_PLAZO[datos.motivoPermiso] === 0 && !hayTramite) {
    items.push({ id: "permiso", etiqueta: "Permiso", estado: "na", detalle: "No requerido" });
  } else {
    const plazo = calcularPlazo(datos.motivoPermiso, datos.fechaJornada);
    const resuelto = permisoResuelto(datos);
    if (resuelto === "denegado") {
      items.push({ id: "permiso", etiqueta: "Permiso", estado: "alerta", detalle: "Denegado" });
      bloqueos.push("Permiso denegado");
    } else if (resuelto === "concedido") {
      if (datos.permisoEstado === "CONDICIONADO") items.push({ id: "permiso", etiqueta: "Permiso", estado: "alerta", detalle: "Aprobado con condiciones" });
      else items.push({ id: "permiso", etiqueta: "Permiso", estado: "ok", detalle: "Aprobado" });
    } else if (alertaTramite.nivel === "vencido") {
      items.push({ id: "permiso", etiqueta: "Permiso", estado: "alerta", detalle: "Trámite fuera de plazo" });
      bloqueos.push("Fecha límite del trámite del permiso vencida");
    } else if (plazo.estado === "fuera") {
      items.push({ id: "permiso", etiqueta: "Permiso", estado: "alerta", detalle: "Sin aprobar y fuera de plazo" });
      bloqueos.push("Plazo del permiso vencido para esta fecha");
    } else {
      const base = datos.permisoEstado === "EN_TRAMITE" ? "En trámite" : "Sin solicitar";
      const urgente = plazo.estado === "urgente" || alertaTramite.nivel === "urgente";
      items.push({ id: "permiso", etiqueta: "Permiso", estado: urgente ? "alerta" : "falta", detalle: urgente ? `${base} · plazo urgente` : base });
    }
  }

  items.push(
    datos.verificacion === "visitado" || datos.verificacion === "verificado"
      ? { id: "visita", etiqueta: "Visita", estado: "ok", detalle: datos.verificacion === "verificado" ? "Verificada en set" : "Visitada" }
      : { id: "visita", etiqueta: "Visita", estado: "falta", detalle: "Solo estimada" },
  );
  items.push(datos.tieneContacto ? { id: "contacto", etiqueta: "Contacto", estado: "ok", detalle: "Registrado" } : { id: "contacto", etiqueta: "Contacto", estado: "falta", detalle: "Sin contacto" });

  const contables = items.filter((item) => item.estado !== "na");
  const hechos = contables.filter((item) => item.estado === "ok").length;
  const total = contables.length;
  const nivel: NivelPreparacion = bloqueos.length > 0 ? "bloqueada" : hechos === total ? "lista" : hechos / total >= 0.7 ? "casi" : "pendiente";
  return { nivel, hechos, total, items, bloqueos };
}

/** Resumen de una jornada: cuántas paradas hay en cada nivel. */
export function resumenNiveles(niveles: readonly NivelPreparacion[]): Record<NivelPreparacion, number> {
  const cuenta: Record<NivelPreparacion, number> = { lista: 0, casi: 0, pendiente: 0, bloqueada: 0 };
  for (const nivel of niveles) cuenta[nivel] += 1;
  return cuenta;
}
