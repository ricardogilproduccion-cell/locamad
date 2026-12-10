// Semáforo del expediente administrativo frente a la fecha prevista de rodaje, contando días hábiles. INTERNO de producción.
// Lógica pura. Es orientativo: los plazos reales los fija cada administración.
import { diasHabilesEntre, esIsoValido, fechaMadridIso, restarDiasHabiles, sumarDiasHabiles, UMBRAL_URGENTE } from "./plazos-tramitacion";
import { leerTramite } from "./tramite-permiso";

export const PRESETS_PLAZO = [
  { dias: 7, etiqueta: "ZBEDEP / reserva sencilla" },
  { dias: 10, etiqueta: "Ocupación de vía pública" },
  { dias: 15, etiqueta: "Patrimonio, parques o corte de calle" },
  { dias: 30, etiqueta: "Organismos especiales" },
] as const;

export type Semaforo = "verde" | "ambar" | "rojo" | "neutro";

export interface EstadoExpediente {
  semaforo: Semaforo;
  /** Texto fijo (traducible); la fecha, si la hay, va aparte. */
  texto: string;
  /** Fecha que acompaña al texto (límite de presentación o resolución prevista), YYYY-MM-DD. */
  fecha: string | null;
  /** Días hábiles desde hoy hasta el rodaje (negativo si ya pasó); null sin fecha de rodaje. */
  diasHastaRodaje: number | null;
  /** Último día para presentar en sede según el plazo legal. */
  limitePresentacion: string | null;
  /** Resolución estimada desde la fecha de presentación. */
  resolucionPrevista: string | null;
  /** Plazo usado en el cálculo (el anotado o el orientativo de la ficha). */
  plazo: number | null;
}

/**
 * Qué decir del expediente. `plazoSugerido` es el plazo orientativo de la ficha (según su tipología) y solo se usa si no se
 * ha anotado otro. «Justo» significa menos de UMBRAL_URGENTE días hábiles de margen.
 */
export function evaluarExpediente(valor: unknown, fechaRodaje: unknown, hoy: string = fechaMadridIso(), plazoSugerido?: number | null): EstadoExpediente {
  const tramite = leerTramite(valor);
  const plazo = tramite.plazoHabiles ?? (plazoSugerido && plazoSugerido > 0 ? plazoSugerido : null);
  const rodaje = esIsoValido(fechaRodaje) ? fechaRodaje : null;
  const diasHastaRodaje = rodaje ? (rodaje >= hoy ? diasHabilesEntre(hoy, rodaje) : -diasHabilesEntre(rodaje, hoy)) : null;
  const limitePresentacion = rodaje && plazo ? restarDiasHabiles(rodaje, plazo) : null;
  const resolucionPrevista = tramite.fechaPresentacion && plazo ? sumarDiasHabiles(tramite.fechaPresentacion, plazo) : null;
  const base = { diasHastaRodaje, limitePresentacion, resolucionPrevista, plazo };
  const decir = (semaforo: Semaforo, texto: string, fecha: string | null = null): EstadoExpediente => ({ semaforo, texto, fecha, ...base });

  if (tramite.estado === "concedido") return decir("verde", "Permiso concedido");
  if (tramite.estado === "denegado") return decir("rojo", "Permiso denegado: hace falta alternativa o recurso");
  if (!rodaje) return decir("neutro", "Fija la fecha prevista de rodaje para calcular el plazo");
  if (rodaje < hoy) return decir("rojo", "La fecha de rodaje ya pasó sin permiso concedido");

  const presentado = tramite.estado === "presentado" || tramite.estado === "tasa_pagada" || tramite.estado === "subsanacion" || Boolean(tramite.fechaPresentacion);
  if (presentado) {
    const dias = diasHastaRodaje as number;
    if (resolucionPrevista && resolucionPrevista > rodaje) return decir("rojo", "La resolución prevista llega después del rodaje", resolucionPrevista);
    if (tramite.estado === "subsanacion") return decir(dias <= UMBRAL_URGENTE ? "rojo" : "ambar", "Subsanación pendiente: corrige el expediente cuanto antes");
    if (resolucionPrevista && resolucionPrevista < hoy) return decir("ambar", "El plazo estimado venció sin resolución: reclama el estado", resolucionPrevista);
    const margen = resolucionPrevista ? diasHabilesEntre(resolucionPrevista, rodaje) : dias;
    if (margen <= UMBRAL_URGENTE) return decir("ambar", "Plazo justo: poco margen entre la resolución y el rodaje", resolucionPrevista);
    return decir("verde", "En plazo: pendiente de resolución", resolucionPrevista);
  }

  if (!limitePresentacion) return decir((diasHastaRodaje as number) <= 10 ? "ambar" : "neutro", "Indica el plazo legal estimado para calcular la fecha límite de presentación");
  if (limitePresentacion < hoy) return decir("rojo", "Plazo vencido: había que presentar antes del", limitePresentacion);
  if (diasHabilesEntre(hoy, limitePresentacion) <= UMBRAL_URGENTE) return decir("ambar", "Plazo justo: presentar en sede antes del", limitePresentacion);
  return decir("verde", "En plazo: presentar en sede antes del", limitePresentacion);
}

/** ¿Merece la pena enseñar el semáforo? Solo si hay algo anotado del expediente o una fecha de rodaje con plazo. */
export function hayExpediente(valor: unknown): boolean {
  const { documentos: _documentos, ...resto } = leerTramite(valor);
  void _documentos;
  return Object.keys(resto).length > 0;
}

export const CLASE_SEMAFORO_EXPEDIENTE: Record<Semaforo, string> = {
  verde: "bg-[#e1f0e5] text-[#2c6b44]",
  ambar: "bg-[#fbf0d2] text-[#8a6410]",
  rojo: "bg-[#f1e3e0] text-[#9a4338]",
  neutro: "bg-[#eceee9] text-[#31382f]",
};

export const ETIQUETA_SEMAFORO: Record<Semaforo, string> = {
  verde: "En plazo",
  ambar: "Plazo justo",
  rojo: "Alerta",
  neutro: "Sin datos",
};
