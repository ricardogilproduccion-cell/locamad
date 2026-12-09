// Arco solar del día para el mapa táctico del inspector: posiciones del sol cada pocos minutos, proyectadas sobre un lienzo
// (azimut en horizontal, altura en vertical) con los horarios clave de la jornada. Lógica pura.
import { calcularLuzSolar, formatoHoraDecimal, formatoHoraMadrid, formatoTramo, instanteMadrid, posicionSolar } from "./solar";

export interface PuntoArco {
  /** Hora local de Madrid en decimal (17.5 = 17:30). */
  hora: number;
  azimut: number;
  elevacion: number;
}

export interface ArcoSolar {
  puntos: PuntoArco[];
  amanecer: string;
  ocaso: string;
  mediodia: string;
  doradaTarde: string;
  /** Punto más alto del recorrido (mediodía solar). */
  cenit: PuntoArco | null;
}

const vacio: ArcoSolar = { puntos: [], amanecer: "—", ocaso: "—", mediodia: "—", doradaTarde: "—", cenit: null };

/** Recorrido del sol (solo por encima del horizonte) cada `pasoMin` minutos, y sus horarios clave. */
export function arcoSolar(latitud: number, longitud: number, fecha: Date | string, pasoMin = 20): ArcoSolar {
  const luz = calcularLuzSolar(latitud, longitud, fecha);
  if (!luz || !Number.isFinite(pasoMin) || pasoMin < 1) return vacio;
  const puntos: PuntoArco[] = [];
  for (let min = 0; min <= 24 * 60; min += pasoMin) {
    const hora = min / 60;
    const instante = instanteMadrid(fecha, hora);
    const pos = instante ? posicionSolar(latitud, longitud, instante) : null;
    if (pos && pos.elevacion >= 0) puntos.push({ hora, azimut: pos.azimut, elevacion: pos.elevacion });
  }
  const cenit = puntos.reduce<PuntoArco | null>((mejor, p) => (!mejor || p.elevacion > mejor.elevacion ? p : mejor), null);
  return {
    puntos,
    amanecer: formatoHoraMadrid(luz.sunrise),
    ocaso: formatoHoraMadrid(luz.sunset),
    mediodia: formatoHoraMadrid(luz.solarNoon),
    doradaTarde: formatoTramo(luz.goldenHourEvening),
    cenit,
  };
}

export interface PuntoLienzo {
  x: number;
  y: number;
}

/** Azimut visible en el lienzo: de NE (45°) a NO (315°), que cubre el recorrido del sol en España durante todo el año. */
export const AZIMUT_MIN = 45;
export const AZIMUT_MAX = 315;
/** Altura máxima representada (grados): el sol de verano en Madrid llega a unos 73°. */
export const ELEVACION_MAX = 75;

/** Proyecta un punto del arco sobre un lienzo de `ancho` × `alto` con un margen; el horizonte queda abajo. */
export function proyectarPunto(p: Pick<PuntoArco, "azimut" | "elevacion">, ancho: number, alto: number, margen = 8): PuntoLienzo {
  const a = Math.min(AZIMUT_MAX, Math.max(AZIMUT_MIN, p.azimut));
  const e = Math.min(ELEVACION_MAX, Math.max(0, p.elevacion));
  return {
    x: margen + ((a - AZIMUT_MIN) / (AZIMUT_MAX - AZIMUT_MIN)) * (ancho - 2 * margen),
    y: alto - margen - (e / ELEVACION_MAX) * (alto - 2 * margen),
  };
}

/** Trazado SVG («M x y L x y …») del arco en un lienzo. Vacío si no hay puntos. */
export function trazadoArco(puntos: readonly PuntoArco[], ancho: number, alto: number, margen = 8): string {
  return puntos
    .map((p, i) => {
      const { x, y } = proyectarPunto(p, ancho, alto, margen);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

/** Punto del arco más cercano a una hora local (para el marcador «ahora»); null si el sol no está sobre el horizonte. */
export function puntoMasCercano(puntos: readonly PuntoArco[], hora: number): PuntoArco | null {
  let mejor: PuntoArco | null = null;
  for (const p of puntos) if (!mejor || Math.abs(p.hora - hora) < Math.abs(mejor.hora - hora)) mejor = p;
  return mejor && Math.abs(mejor.hora - hora) <= 0.51 ? mejor : null;
}

export const horaLocal = formatoHoraDecimal;
