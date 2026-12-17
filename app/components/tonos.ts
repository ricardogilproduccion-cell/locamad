import type { TonoSemaforo } from "@/lib/gestion-localizacion";
import type { EstadoPlazo } from "@/lib/plazos-tramitacion";
import type { PermisoEstado } from "@/lib/propiedad-permisos";
import type { NivelAlertaTramite } from "@/lib/tramite-permiso";
import type { ValorCliente } from "@/lib/valoracion-cliente";

/**
 * Tono de las etiquetas de la app interna (clase `etiqueta` + `data-tono`, estilos en globals.css). Solo presentación: cada
 * estado conserva su significado y aquí solo se decide el color con el que se lee.
 * - neutro: información, nada que hacer.
 * - ok: correcto o resuelto.
 * - aviso: pendiente de una decisión o de un trámite.
 * - problema: bloquea o ya no vale (denegado, fuera de plazo, descartada).
 */
export type Tono = "neutro" | "ok" | "aviso" | "problema";

export const TONO_SEMAFORO: Record<TonoSemaforo | "neutro", Tono> = { verde: "ok", ambar: "aviso", rojo: "problema", neutro: "neutro" };

export const TONO_PLAZO: Record<EstadoPlazo, Tono> = {
  sinFecha: "neutro",
  noAplica: "neutro",
  enPlazo: "ok",
  urgente: "aviso",
  fuera: "problema",
  concedido: "ok",
  denegado: "problema",
};

export const TONO_NIVEL_TRAMITE: Record<NivelAlertaTramite, Tono> = { sin_datos: "neutro", ok: "ok", pendiente: "aviso", urgente: "aviso", vencido: "problema" };

export const TONO_PERMISO: Record<PermisoEstado | "SIN", Tono> = {
  PENDIENTE: "aviso",
  EN_TRAMITE: "neutro",
  APROBADO: "ok",
  CONDICIONADO: "aviso",
  DENEGADO: "problema",
  SIN: "neutro",
};

export const TONO_VALORACION: Record<ValorCliente | "comentario", Tono> = { favorita: "ok", posible: "aviso", descartada: "problema", comentario: "neutro" };

/** Estado de gestión de la localización (Propuesta, En gestión, Aprobada, Contratada, Descartada). */
export function tonoEstadoLocalizacion(estado: string): Tono {
  switch (estado) {
    case "APROBADA":
    case "CONTRATADA":
      return "ok";
    case "PROPUESTA":
      return "aviso";
    case "DESCARTADA":
      return "problema";
    default:
      return "neutro";
  }
}

/** Estado de la localización dentro de un proyecto (asignación). */
export function tonoEstadoProyecto(estado: string): Tono {
  switch (estado) {
    case "APROBADA":
    case "CONFIRMADA":
      return "ok";
    case "PROPUESTA":
    case "PERMISO_SOLICITADO":
    case "TRAMITANDO_PERMISO":
      return "aviso";
    case "DESCARTADA":
      return "problema";
    default:
      return "neutro";
  }
}

/** Las etiquetas guardadas en mayúsculas («ESTIMADO / PENDIENTE») se leen en letra normal: «Estimado / pendiente». */
export function enLetraNormal(texto: string): string {
  if (!texto || texto !== texto.toLocaleUpperCase("es") || texto === texto.toLocaleLowerCase("es")) return texto;
  const minusculas = texto.toLocaleLowerCase("es");
  return minusculas.charAt(0).toLocaleUpperCase("es") + minusculas.slice(1);
}

/** Un valor con cifras (kW, metros, coordenadas, fechas) va en monoespaciado; uno de texto («Sur»), en la letra normal. */
export const tieneCifras = (texto: string) => /\d/.test(texto);
