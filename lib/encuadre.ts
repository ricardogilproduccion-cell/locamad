// Marcas de encuadre cinematográfico de la Mesa de Luz: cálculo puro del recuadro (frame lines / letterbox) que un
// formato dibuja sobre una fotografía de proporción conocida. Sin dependencias de React para poder probarlo.

export type EncuadreMesa = "16:9" | "2.39" | "1.85" | "4:3";

export const ENCUADRES: ReadonlyArray<{ id: EncuadreMesa; razon: number; etiqueta: string; corta: string }> = [
  { id: "16:9", razon: 16 / 9, etiqueta: "16:9", corta: "16:9" },
  { id: "2.39", razon: 2.39, etiqueta: "2.39:1", corta: "2.39" },
  { id: "1.85", razon: 1.85, etiqueta: "1.85:1", corta: "1.85" },
  { id: "4:3", razon: 4 / 3, etiqueta: "4:3", corta: "4:3" },
];

/** Proporción de la caja de la fotografía en la Mesa de Luz (aspect-video). */
export const RAZON_CAJA = 16 / 9;

export function esEncuadre(valor: unknown): valor is EncuadreMesa {
  return typeof valor === "string" && ENCUADRES.some((e) => e.id === valor);
}

export function razonEncuadre(encuadre: EncuadreMesa): number {
  return ENCUADRES.find((e) => e.id === encuadre)?.razon ?? RAZON_CAJA;
}

export function etiquetaEncuadre(encuadre: EncuadreMesa): string {
  return ENCUADRES.find((e) => e.id === encuadre)?.etiqueta ?? encuadre;
}

export interface MarcoEncuadre {
  /** Porcentajes (0–100) del recuadro útil dentro de la caja. */
  izquierda: number;
  arriba: number;
  ancho: number;
  alto: number;
  /** Hay bandas (superior/inferior o laterales) fuera del recuadro. */
  conBandas: boolean;
  orientacion: "completo" | "letterbox" | "pillarbox";
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Recuadro centrado de proporción `razon` inscrito en una caja de proporción `razonCaja`. */
export function marcoEncuadre(razon: number, razonCaja: number = RAZON_CAJA): MarcoEncuadre {
  if (!(razon > 0) || !(razonCaja > 0) || Math.abs(razon - razonCaja) < 0.005) {
    return { izquierda: 0, arriba: 0, ancho: 100, alto: 100, conBandas: false, orientacion: "completo" };
  }
  if (razon > razonCaja) {
    const alto = redondear((razonCaja / razon) * 100);
    return { izquierda: 0, arriba: redondear((100 - alto) / 2), ancho: 100, alto, conBandas: true, orientacion: "letterbox" };
  }
  const ancho = redondear((razon / razonCaja) * 100);
  return { izquierda: redondear((100 - ancho) / 2), arriba: 0, ancho, alto: 100, conBandas: true, orientacion: "pillarbox" };
}

export function marcoDeFormato(encuadre: EncuadreMesa, razonCaja: number = RAZON_CAJA): MarcoEncuadre {
  return marcoEncuadre(razonEncuadre(encuadre), razonCaja);
}

/** Cuántos ajustes se apartan de los de partida (para el contador del botón de la barra). */
export function ajustesModificados(a: { encuadre: EncuadreMesa; tercios: boolean; cinta: boolean }): number {
  return (a.encuadre !== "16:9" ? 1 : 0) + (a.tercios ? 1 : 0) + (a.cinta ? 0 : 1);
}
