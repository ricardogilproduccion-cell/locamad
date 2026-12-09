// Control de tramos horarios y traslados de una hoja de jornada: para cada pareja de sets consecutivos, el hueco entre el fin del
// primero y la llegada al segundo frente al traslado estimado (por coordenadas, sin tráfico en tiempo real). Avisa de solapamientos,
// de traslados que no caben y de márgenes muy justos. Lógica pura. INTERNO: son tiempos operativos; el llamador no lo muestra a
// invitados ni en vista de cliente.
import { hhmm, type ParadaCalculada } from "./jornada";

/** Margen mínimo (min) que debe sobrar tras el traslado cuando la llegada está fijada a mano. */
export const MARGEN_AJUSTADO_MIN = 15;
/** Traslado a partir del cual se avisa de que es largo. */
export const TRASLADO_LARGO_MIN = 45;

export type EstadoTramo = "solape" | "no-llega" | "ajustado" | "holgado" | "encadenado" | "sin-estimar";
export type NivelTramo = "alerta" | "aviso" | "ok" | "info";

export interface TramoJornada {
  desdeId: string;
  hastaId: string;
  desdeNombre: string;
  hastaNombre: string;
  /** Minutos desde medianoche. */
  finAnterior: number;
  llegada: number;
  /** Llegada − fin del set anterior (negativo si se solapan). */
  hueco: number;
  traslado: { km: number; minutos: number } | null;
  /** Hueco − traslado: tiempo que sobra (o falta, si es negativo). null si no hay traslado estimado. */
  margenMin: number | null;
  /** La llegada al segundo set está fijada a mano (si no, se calcula justo tras el traslado y no hay margen añadido). */
  fijada: boolean;
  estado: EstadoTramo;
  nivel: NivelTramo;
  largo: boolean;
  texto: string;
}

const nombreDe = (p: ParadaCalculada) => p.loc?.nombre ?? "Localización no disponible";
const min = (n: number) => `${Math.abs(Math.round(n))} min`;

/** Un tramo por cada pareja de paradas consecutivas, en el orden de la jornada. */
export function tramosDeJornada(paradas: readonly ParadaCalculada[]): TramoJornada[] {
  const tramos: TramoJornada[] = [];
  for (let i = 1; i < paradas.length; i += 1) {
    const anterior = paradas[i - 1];
    const actual = paradas[i];
    const hueco = actual.llegada - anterior.fin;
    // El traslado solo vale si se midió desde esta misma parada anterior (si no tenía coordenadas, se midió desde otra).
    const traslado = actual.traslado && actual.desdeId === anterior.parada.id ? actual.traslado : null;
    const fijada = actual.parada.llegada !== null;
    const margenMin = traslado ? hueco - traslado.minutos : null;
    const largo = traslado !== null && traslado.minutos >= TRASLADO_LARGO_MIN;
    const de = `«${nombreDe(anterior)}»`;
    let estado: EstadoTramo;
    let nivel: NivelTramo;
    let texto: string;
    if (hueco < 0) {
      estado = "solape";
      nivel = "alerta";
      texto = `Se solapa ${min(hueco)} con ${de}: este set empieza a las ${hhmm(actual.llegada)} y el anterior termina a las ${hhmm(anterior.fin)}.`;
    } else if (traslado && margenMin !== null && margenMin < 0) {
      estado = "no-llega";
      nivel = "alerta";
      texto = `Faltan ${min(margenMin)}: el traslado (${traslado.minutos} min) no cabe entre el fin de ${de} (${hhmm(anterior.fin)}) y la llegada (${hhmm(actual.llegada)}).`;
    } else if (!traslado) {
      estado = "sin-estimar";
      nivel = fijada && hueco < MARGEN_AJUSTADO_MIN ? "aviso" : "info";
      texto = `Sin coordenadas para estimar el traslado desde ${de}. Hueco de ${min(hueco)} entre ambos sets.`;
    } else if (!fijada) {
      estado = "encadenado";
      nivel = "info";
      texto = `Encadenado: sale al terminar ${de} y llega tras ${traslado.minutos} min de traslado. No hay margen de seguridad añadido.`;
    } else if ((margenMin ?? 0) < MARGEN_AJUSTADO_MIN) {
      estado = "ajustado";
      nivel = "aviso";
      texto = `Margen muy justo: sobran ${min(margenMin ?? 0)} tras ${traslado.minutos} min de traslado (mínimo recomendado ${MARGEN_AJUSTADO_MIN} min).`;
    } else {
      estado = "holgado";
      nivel = "ok";
      texto = `Margen de ${min(margenMin ?? 0)} tras ${traslado.minutos} min de traslado.`;
    }
    if (largo && nivel !== "alerta") {
      texto += ` Traslado largo (${traslado?.minutos} min).`;
      if (nivel === "ok" || nivel === "info") nivel = "aviso";
    }
    tramos.push({
      desdeId: anterior.parada.id,
      hastaId: actual.parada.id,
      desdeNombre: nombreDe(anterior),
      hastaNombre: nombreDe(actual),
      finAnterior: anterior.fin,
      llegada: actual.llegada,
      hueco,
      traslado,
      margenMin,
      fijada,
      estado,
      nivel,
      largo,
      texto,
    });
  }
  return tramos;
}

export interface ResumenTramos {
  total: number;
  alertas: number;
  avisos: number;
  /** Minutos y kilómetros de traslado estimados entre sets. */
  trasladoMin: number;
  km: number;
  /** Minutos de espera entre sets (hueco positivo menos traslado). */
  esperaMin: number;
}

export function resumenTramos(tramos: readonly TramoJornada[]): ResumenTramos {
  return {
    total: tramos.length,
    alertas: tramos.filter((t) => t.nivel === "alerta").length,
    avisos: tramos.filter((t) => t.nivel === "aviso").length,
    trasladoMin: tramos.reduce((suma, t) => suma + (t.traslado?.minutos ?? 0), 0),
    km: tramos.reduce((suma, t) => suma + (t.traslado?.km ?? 0), 0),
    esperaMin: tramos.reduce((suma, t) => suma + Math.max(0, t.margenMin ?? 0), 0),
  };
}
