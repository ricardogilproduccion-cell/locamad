// Filtros rápidos operativos del catálogo: sets aptos como Cover Set, fichas con alerta de época o anacronismos, localizaciones con
// avisos activos (ZBEDEP, permisos o fianza pendiente) y prioridad del candidato (Alta, Media, Respaldo). Lógica pura, sin navegador.
//
// PRIVACIDAD: todos estos criterios miran datos INTERNOS (Cover Set, radar de época, trámite, fianza, prioridad). Con `interno` apagado
// (vista=cliente, invitados sin permisos) los filtros no se aplican y las funciones no revelan nada: devuelven siempre «cumple».
import type { GestionLocalizacion } from "./gestion-localizacion";
import { leerCoverSet } from "./cover-sets";
import { leerRadar } from "./epoca-anacronismos";
import { fianzaPendiente, leerCierre } from "./cierre-localizacion";
import { leerPrioridad, type Prioridad } from "./prioridad-candidato";
import { evaluarTramite } from "./tramite-permiso";

export type FiltroRapido = "cover" | "epoca" | "avisos";

export const FILTROS_RAPIDOS: ReadonlyArray<{ id: FiltroRapido; etiqueta: string; ayuda: string }> = [
  { id: "cover", etiqueta: "Apta Cover Set", ayuda: "Sets marcados como aptos para hacer de Plan B (interior o cubierto)" },
  { id: "epoca", etiqueta: "Alerta de época", ayuda: "Fichas con anacronismos por corregir o época difícil" },
  { id: "avisos", etiqueta: "Avisos activos", ayuda: "ZBEDEP Centro, permiso por atender o fianza pendiente" },
];

export type TipoAviso = "zbedep" | "permiso" | "fianza";

export interface AvisoActivo {
  id: TipoAviso;
  etiqueta: string;
}

export interface EntradaRapida {
  gestion: Partial<GestionLocalizacion> | undefined;
  esZbedepCentro: boolean;
}

/** La ficha está marcada como apta para hacer de Cover Set. */
export const esCoverApta = (gestion: Partial<GestionLocalizacion> | undefined): boolean => leerCoverSet(gestion?.coverSet).apta;

/** Alerta de época: el radar marca anacronismos, tiene elementos por corregir o el semáforo de época es «difícil». */
export function tieneAlertaEpoca(gestion: Partial<GestionLocalizacion> | undefined): boolean {
  const radar = leerRadar(gestion?.anacronismos);
  return radar.nivel === "anacronismos" || radar.corregir.length > 0 || gestion?.epoca === "dificil";
}

/** Avisos operativos vigentes, en orden fijo: zona restringida, permiso y fianza. */
export function avisosActivos(entrada: EntradaRapida): AvisoActivo[] {
  const avisos: AvisoActivo[] = [];
  if (entrada.esZbedepCentro) avisos.push({ id: "zbedep", etiqueta: "ZBEDEP Centro" });
  const tramite = evaluarTramite(entrada.gestion?.tramite);
  if (tramite.requiereAtencion || entrada.gestion?.permisoEstado === "DENEGADO") avisos.push({ id: "permiso", etiqueta: "Permiso por atender" });
  if (fianzaPendiente(leerCierre(entrada.gestion?.cierre).fianza)) avisos.push({ id: "fianza", etiqueta: "Fianza pendiente" });
  return avisos;
}

/** Cumple los filtros rápidos (todos a la vez) y, si se pide alguna, al menos una de las prioridades. */
export function cumpleRapidos(entrada: EntradaRapida, filtros: readonly FiltroRapido[], prioridades: readonly Prioridad[], interno: boolean): boolean {
  if (!interno) return true;
  if (filtros.includes("cover") && !esCoverApta(entrada.gestion)) return false;
  if (filtros.includes("epoca") && !tieneAlertaEpoca(entrada.gestion)) return false;
  if (filtros.includes("avisos") && avisosActivos(entrada).length === 0) return false;
  if (prioridades.length > 0) {
    const prioridad = leerPrioridad(entrada.gestion?.prioridad);
    if (prioridad === "" || !prioridades.includes(prioridad)) return false;
  }
  return true;
}

export const hayFiltrosRapidos = (filtros: readonly FiltroRapido[], prioridades: readonly Prioridad[]) => filtros.length > 0 || prioridades.length > 0;
