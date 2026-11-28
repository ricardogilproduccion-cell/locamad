// "A caza de luz": ventanas de Golden Hour / Blue Hour, cuentas atrás y calidad de la luz sobre una fachada.
// Todo se calcula en local con lib/solar.ts (hora de Madrid).

import { calcularLuzSolar, fechaIsoMadrid, posicionSolar, type LuzSolar } from "./solar";
import { ORIENTACIONES, type Orientacion } from "./luz-solar";

export type TipoLuz = "golden-manana" | "golden-tarde" | "blue-manana" | "blue-tarde";

export const ETIQUETA_TIPO_LUZ: Record<TipoLuz, string> = {
  "golden-manana": "Golden Hour de mañana",
  "golden-tarde": "Golden Hour de tarde",
  "blue-manana": "Hora azul de mañana",
  "blue-tarde": "Hora azul de tarde",
};

export const familiaLuz = (tipo: TipoLuz): "golden" | "blue" => (tipo.startsWith("golden") ? "golden" : "blue");

export interface VentanaLuz {
  tipo: TipoLuz;
  inicio: Date;
  fin: Date;
}

const valida = (fecha: Date | null): fecha is Date => fecha !== null && Number.isFinite(fecha.getTime());

/** Ventanas de luz mágica de un día, ordenadas por hora. */
export function ventanasDelDia(luz: LuzSolar): VentanaLuz[] {
  const tramos: Array<[TipoLuz, { inicio: Date | null; fin: Date | null }]> = [
    ["blue-manana", luz.blueHourMorning],
    ["golden-manana", luz.goldenHourMorning],
    ["golden-tarde", luz.goldenHourEvening],
    ["blue-tarde", luz.blueHourEvening],
  ];
  const resultado: VentanaLuz[] = [];
  for (const [tipo, tramo] of tramos) {
    if (valida(tramo.inicio) && valida(tramo.fin)) resultado.push({ tipo, inicio: tramo.inicio, fin: tramo.fin });
  }
  return resultado.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

export interface EstadoRadar {
  /** Ventana en la que está el punto ahora mismo. */
  enCurso: VentanaLuz | null;
  /** Ventana que empieza dentro del horizonte indicado. */
  proxima: VentanaLuz | null;
  minutosHasta: number | null;
  minutosRestantes: number | null;
}

/** Clasifica una coordenada: ¿está en Golden/Blue Hour o entra en ella en la próxima hora? */
export function estadoRadar(lat: number, lng: number, ahora: Date, horizonteMin = 60): EstadoRadar {
  const vacio: EstadoRadar = { enCurso: null, proxima: null, minutosHasta: null, minutosRestantes: null };
  const luz = calcularLuzSolar(lat, lng, fechaIsoMadrid(ahora));
  if (!luz) return vacio;
  const t = ahora.getTime();
  for (const ventana of ventanasDelDia(luz)) {
    if (t >= ventana.inicio.getTime() && t <= ventana.fin.getTime()) {
      return { ...vacio, enCurso: ventana, minutosRestantes: Math.max(0, Math.round((ventana.fin.getTime() - t) / 60000)) };
    }
  }
  for (const ventana of ventanasDelDia(luz)) {
    const minutos = (ventana.inicio.getTime() - t) / 60000;
    if (minutos > 0 && minutos <= horizonteMin) return { ...vacio, proxima: ventana, minutosHasta: Math.ceil(minutos) };
  }
  return vacio;
}

/** Diferencia angular mínima entre dos rumbos (0-180°). */
const diferenciaAngular = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

export type TonoCalidad = "frontal" | "lateral" | "contraluz";

/** Cómo incide el sol sobre una fachada: la orientación indica hacia dónde mira. */
export function calidadLuz(orientacion: Orientacion, azimutSol: number, elevacion: number): { tono: TonoCalidad | "noche"; texto: string } {
  if (elevacion < -4) return { tono: "noche", texto: "Sin sol directo" };
  const grados = ORIENTACIONES.find((o) => o.id === orientacion)?.grados ?? 180;
  const d = diferenciaAngular(grados, azimutSol);
  if (d <= 55) return { tono: "frontal", texto: "Luz frontal" };
  if (d <= 100) return { tono: "lateral", texto: "Luz lateral" };
  return { tono: "contraluz", texto: "Contraluz" };
}

/** Azimut y elevación del sol en un instante (null si las coordenadas no son válidas). */
export const solEn = (lat: number, lng: number, instante: Date) => posicionSolar(lat, lng, instante);

export interface CuentaAtras {
  /** Golden Hour en curso (termina en…) o la siguiente (empieza en…). */
  golden: { etiqueta: string; objetivo: Date; enCurso: boolean } | null;
  /** Próximo amanecer o atardecer. */
  solar: { etiqueta: "Atardecer" | "Amanecer"; objetivo: Date } | null;
}

export function cuentaAtras(lat: number, lng: number, ahora: Date): CuentaAtras {
  const t = ahora.getTime();
  const hoy = calcularLuzSolar(lat, lng, fechaIsoMadrid(ahora));
  const manana = calcularLuzSolar(lat, lng, fechaIsoMadrid(new Date(t + 86400000)));
  const dias = [hoy, manana].filter((d): d is LuzSolar => d !== null);

  let golden: CuentaAtras["golden"] = null;
  for (const dia of dias) {
    for (const ventana of ventanasDelDia(dia).filter((v) => familiaLuz(v.tipo) === "golden")) {
      if (t >= ventana.inicio.getTime() && t <= ventana.fin.getTime()) {
        golden = { etiqueta: ETIQUETA_TIPO_LUZ[ventana.tipo], objetivo: ventana.fin, enCurso: true };
      } else if (!golden && ventana.inicio.getTime() > t) {
        golden = { etiqueta: ETIQUETA_TIPO_LUZ[ventana.tipo], objetivo: ventana.inicio, enCurso: false };
      }
      if (golden) break;
    }
    if (golden) break;
  }

  let solar: CuentaAtras["solar"] = null;
  for (const dia of dias) {
    const eventos: Array<{ etiqueta: "Atardecer" | "Amanecer"; fecha: Date | null }> = [
      { etiqueta: "Amanecer", fecha: dia.sunrise },
      { etiqueta: "Atardecer", fecha: dia.sunset },
    ];
    const siguiente = eventos.find((e) => valida(e.fecha) && e.fecha.getTime() > t);
    if (siguiente && valida(siguiente.fecha)) {
      solar = { etiqueta: siguiente.etiqueta, objetivo: siguiente.fecha };
      break;
    }
  }
  return { golden, solar };
}

/** "02:14:33" o "14:05" si no llega a la hora. */
export function formatoCuentaAtras(milisegundos: number): string {
  const total = Math.max(0, Math.floor(milisegundos / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dos = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${dos(h)}:${dos(m)}:${dos(s)}` : `${dos(m)}:${dos(s)}`;
}

export interface PuntoTrayectoria {
  instante: Date;
  azimut: number;
  elevacion: number;
}

/** Trayectoria del sol entre el amanecer y el atardecer, cada 10 minutos. */
export function trayectoriaDelDia(lat: number, lng: number, luz: LuzSolar): PuntoTrayectoria[] {
  if (!valida(luz.sunrise) || !valida(luz.sunset)) return [];
  const puntos: PuntoTrayectoria[] = [];
  for (let t = luz.sunrise.getTime(); t <= luz.sunset.getTime(); t += 600000) {
    const posicion = posicionSolar(lat, lng, new Date(t));
    if (posicion) puntos.push({ instante: new Date(t), azimut: posicion.azimut, elevacion: posicion.elevacion });
  }
  const final = posicionSolar(lat, lng, luz.sunset);
  if (final) puntos.push({ instante: luz.sunset, azimut: final.azimut, elevacion: final.elevacion });
  return puntos;
}
