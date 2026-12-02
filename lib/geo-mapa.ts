// Cálculos del mapa de operaciones de Madrid: radios desde la base, tramos y tiempos de traslado, perímetros.
// Lógica pura (sin Leaflet ni navegador). Los tiempos son ORIENTATIVOS: distancia en línea recta con factor urbano y
// velocidad media de ciudad, sin tráfico en tiempo real (mismo criterio que la Hoja de Jornada).
import { distanciaHaversineKm, formatearKm, trasladoUrbano, type PuntoGeo } from "./direccion";
import { PLAZA_ELIPTICA, RADIO_PLAZA_ELIPTICA_M } from "./madridNormativa";

export const RADIOS_KM = [1, 3, 5] as const;
export type RadioKm = (typeof RADIOS_KM)[number];

export type ParLatLng = [number, number];

/** Polígono aproximado de un círculo (para dibujar perímetros circulares como zonas). */
export function circuloComoPoligono(centro: PuntoGeo, radioM: number, pasos = 40): ParLatLng[] {
  const puntos: ParLatLng[] = [];
  const metrosPorGradoLat = 111_320;
  const metrosPorGradoLng = 111_320 * Math.cos((centro.latitud * Math.PI) / 180);
  for (let i = 0; i < pasos; i += 1) {
    const angulo = (2 * Math.PI * i) / pasos;
    puntos.push([centro.latitud + (radioM * Math.sin(angulo)) / metrosPorGradoLat, centro.longitud + (radioM * Math.cos(angulo)) / metrosPorGradoLng]);
  }
  return puntos;
}

/** ZBEDEP Plaza Elíptica: el mismo círculo que usa el diagnóstico normativo (lib/madridNormativa.ts). */
export const PERIMETRO_ZBEDEP_ELIPTICA: ParLatLng[] = circuloComoPoligono(PLAZA_ELIPTICA, RADIO_PLAZA_ELIPTICA_M);

export const enPlazaEliptica = (punto: PuntoGeo) => distanciaHaversineKm(punto, PLAZA_ELIPTICA) * 1000 <= RADIO_PLAZA_ELIPTICA_M;

/** Punto al norte de un centro, a una distancia en km (para colocar la etiqueta de un radio). */
export const puntoAlNorte = (centro: PuntoGeo, km: number): ParLatLng => [centro.latitud + km / 111.32, centro.longitud];

export interface PuntoConId extends PuntoGeo {
  id: string;
}

/** Localizaciones dentro de un radio (km, en línea recta) del centro, sin contar el propio centro. */
export function dentroDelRadio<T extends PuntoConId>(centro: PuntoGeo & { id?: string }, puntos: readonly T[], km: number): T[] {
  return puntos.filter((punto) => punto.id !== centro.id && distanciaHaversineKm(centro, punto) <= km);
}

export interface TramoRuta {
  desdeId: string;
  hastaId: string;
  km: number;
  minutos: number;
  /** Punto medio del tramo, para colocar su etiqueta. */
  medio: ParLatLng;
}

export interface ResumenRuta {
  tramos: TramoRuta[];
  km: number;
  minutos: number;
}

const finito = (punto: PuntoGeo) => Number.isFinite(punto.latitud) && Number.isFinite(punto.longitud);

/** Tramos consecutivos de una ruta con la distancia y el tiempo estimados de cada uno (se ignoran puntos no válidos). */
export function tramosDeRuta(puntos: readonly PuntoConId[]): ResumenRuta {
  const validos = puntos.filter(finito);
  const tramos: TramoRuta[] = [];
  for (let i = 1; i < validos.length; i += 1) {
    const a = validos[i - 1];
    const b = validos[i];
    const { km, minutos } = trasladoUrbano(a, b);
    tramos.push({ desdeId: a.id, hastaId: b.id, km, minutos, medio: [(a.latitud + b.latitud) / 2, (a.longitud + b.longitud) / 2] });
  }
  return { tramos, km: tramos.reduce((suma, tramo) => suma + tramo.km, 0), minutos: tramos.reduce((suma, tramo) => suma + tramo.minutos, 0) };
}

/** «45 min» o «1 h 05 min». */
export function formatoDuracion(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  if (total < 60) return `${total} min`;
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  return resto === 0 ? `${horas} h` : `${horas} h ${String(resto).padStart(2, "0")} min`;
}

/** Etiqueta de un tramo: «12 min · 3,4 km». */
export const etiquetaTramo = (tramo: Pick<TramoRuta, "km" | "minutos">) => `${formatoDuracion(tramo.minutos)} · ${formatearKm(tramo.km)}`;
