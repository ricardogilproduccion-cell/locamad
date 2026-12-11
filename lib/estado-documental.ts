// Checklist operativo de cierre de una localización: permiso de rodaje, contrato, póliza/RC, fianza y entrega del espacio.
// Solo el contrato y la póliza son datos propios (gestion.documental, dentro del JSONB locations.extra.gestion); el permiso
// sale del trámite, y la fianza y la entrega, del acta de cierre (gestion.cierre): una sola fuente para cada cosa.
// INTERNO: no está en la lista blanca de lib/privacidad.ts, así que no sale para invitados, vista=cliente ni Dossier.
import { fianzaPendiente, leerCierre, resumenCierre } from "./cierre-localizacion";
import { importe, leerCostes } from "./costes-localizacion";
import type { GestionLocalizacion } from "./gestion-localizacion";
import type { SituacionPermiso } from "./panel-ejecutivo";

export type EstadoContrato = "pendiente" | "enviado" | "firmado" | "no_aplica";
export type EstadoPoliza = "pendiente" | "solicitada" | "vigente" | "no_aplica";

export interface EstadoDocumental {
  contrato: EstadoContrato;
  poliza: EstadoPoliza;
}

export const ESTADOS_CONTRATO: ReadonlyArray<{ id: EstadoContrato; etiqueta: string }> = [
  { id: "pendiente", etiqueta: "Pendiente" },
  { id: "enviado", etiqueta: "Enviado" },
  { id: "firmado", etiqueta: "Firmado" },
  { id: "no_aplica", etiqueta: "No aplica" },
];

export const ESTADOS_POLIZA: ReadonlyArray<{ id: EstadoPoliza; etiqueta: string }> = [
  { id: "pendiente", etiqueta: "Pendiente" },
  { id: "solicitada", etiqueta: "Solicitada" },
  { id: "vigente", etiqueta: "Vigente" },
  { id: "no_aplica", etiqueta: "No aplica" },
];

const objeto = (valor: unknown): Record<string, unknown> => (typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {});

/** Valida lo leído de localStorage, de Supabase o de una copia importada. */
export function leerDocumental(valor: unknown): EstadoDocumental {
  const origen = objeto(valor);
  return {
    contrato: ESTADOS_CONTRATO.find((e) => e.id === origen.contrato)?.id ?? "pendiente",
    poliza: ESTADOS_POLIZA.find((e) => e.id === origen.poliza)?.id ?? "pendiente",
  };
}

export const etiquetaContrato = (estado: EstadoContrato) => ESTADOS_CONTRATO.find((e) => e.id === estado)?.etiqueta ?? estado;
export const etiquetaPoliza = (estado: EstadoPoliza) => ESTADOS_POLIZA.find((e) => e.id === estado)?.etiqueta ?? estado;

export type TonoDocumental = "ok" | "aviso" | "alerta" | "neutro";

export interface PuntoDocumental {
  id: "permiso" | "contrato" | "poliza" | "fianza" | "entrega";
  etiqueta: string;
  valor: string;
  tono: TonoDocumental;
}

const PERMISO: Record<SituacionPermiso, { valor: string; tono: TonoDocumental }> = {
  concedido: { valor: "Concedido", tono: "ok" },
  tramite: { valor: "En trámite", tono: "aviso" },
  sinIniciar: { valor: "Sin iniciar", tono: "aviso" },
  denegado: { valor: "Denegado", tono: "alerta" },
};

/** Los cinco puntos del cierre, con su estado y tono. */
export function puntosDocumentales(gestion: Partial<GestionLocalizacion> | undefined, permiso: SituacionPermiso): PuntoDocumental[] {
  const { contrato, poliza } = leerDocumental(gestion?.documental);
  const cierre = leerCierre(gestion?.cierre);
  const entrega = resumenCierre(cierre);
  const importeFianza = importe(leerCostes(gestion?.costes).fianza);
  const fianza: { valor: string; tono: TonoDocumental } =
    cierre.fianza === "devuelta"
      ? { valor: "Devuelta", tono: "ok" }
      : fianzaPendiente(cierre.fianza)
        ? { valor: cierre.fianza === "revision" ? "En revisión" : "Depositada", tono: "aviso" }
        : importeFianza > 0
          ? { valor: "Sin depositar", tono: "aviso" }
          : { valor: "Sin fianza", tono: "neutro" };
  return [
    { id: "permiso", etiqueta: "Permiso de rodaje", ...PERMISO[permiso] },
    { id: "contrato", etiqueta: "Contrato", valor: etiquetaContrato(contrato), tono: contrato === "firmado" ? "ok" : contrato === "no_aplica" ? "neutro" : "aviso" },
    { id: "poliza", etiqueta: "Póliza / RC", valor: etiquetaPoliza(poliza), tono: poliza === "vigente" ? "ok" : poliza === "no_aplica" ? "neutro" : "aviso" },
    { id: "fianza", etiqueta: "Fianza", ...fianza },
    {
      id: "entrega",
      etiqueta: "Entrega (wrap-out)",
      valor: entrega.conIncidencias ? "Con incidencias" : entrega.completo ? "Entregado" : entrega.hechos > 0 ? "En curso" : "Pendiente",
      tono: entrega.conIncidencias ? "alerta" : entrega.completo ? "ok" : entrega.hechos > 0 ? "aviso" : "neutro",
    },
  ];
}
