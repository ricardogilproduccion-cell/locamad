// Captura rápida en campo: sugerencia de localizaciones existentes cercanas al GPS y notas rápidas de campo.
// Lógica pura (sin acceso a datos ni al navegador) para poder verificarla con pruebas.
import { distanciaMetros } from "./madridNormativa";

export interface CandidataCercana {
  id: string;
  nombre: string;
  direccion: string;
  latitud: number;
  longitud: number;
  /** Guardada sin coordenadas reales: su punto es el de por defecto y no sirve para medir distancias. */
  sinUbicar?: boolean;
}

export interface CercanaConDistancia<T extends CandidataCercana> {
  localizacion: T;
  metros: number;
}

/** Radio dentro del cual una localización existente se sugiere para «añadir tomas». */
export const RADIO_SUGERENCIA_M = 250;

/** Las localizaciones del catálogo más cercanas a un punto, de menor a mayor distancia. */
export function localizacionesCercanas<T extends CandidataCercana>(
  punto: { latitud: number; longitud: number } | null,
  catalogo: readonly T[],
  { radioM = RADIO_SUGERENCIA_M, max = 5 }: { radioM?: number; max?: number } = {},
): CercanaConDistancia<T>[] {
  if (!punto || !Number.isFinite(punto.latitud) || !Number.isFinite(punto.longitud)) return [];
  return catalogo
    .filter((l) => !l.sinUbicar && Number.isFinite(l.latitud) && Number.isFinite(l.longitud))
    .map((localizacion) => ({ localizacion, metros: distanciaMetros(punto.latitud, punto.longitud, localizacion.latitud, localizacion.longitud) }))
    .filter((c) => c.metros <= radioM)
    .sort((a, b) => a.metros - b.metros)
    .slice(0, max);
}

export const formatoDistancia = (metros: number) => (metros < 1000 ? `${Math.max(1, Math.round(metros / 5) * 5)} m` : `${(metros / 1000).toFixed(1).replace(".", ",")} km`);

/** Búsqueda libre por nombre o dirección, para elegir una localización que no está cerca. */
export function buscarEnCatalogo<T extends CandidataCercana>(consulta: string, catalogo: readonly T[], max = 6): T[] {
  const q = consulta.trim().toLocaleLowerCase("es");
  if (q.length < 2) return [];
  return catalogo.filter((l) => `${l.nombre} ${l.direccion}`.toLocaleLowerCase("es").includes(q)).slice(0, max);
}

export const NOTAS_RAPIDAS = [
  "Buena luz natural",
  "Mucho ruido de tráfico",
  "Acceso de camiones difícil",
  "Sin toma de corriente",
  "Hay que pedir permiso",
  "Aparcamiento complicado",
] as const;

export const MAX_NOTA_CAPTURA = 500;

/** Añade una nota rápida al texto, en una línea nueva y sin repetirla. */
export function añadirNotaRapida(texto: string, nota: string, max = MAX_NOTA_CAPTURA): string {
  const lineas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lineas.includes(nota)) return texto;
  const siguiente = [...lineas, nota].join("\n");
  return siguiente.length <= max ? siguiente : texto;
}

/** Fotos que se añaden a una localización existente: sin repetidas, tras las que ya tiene y respetando el máximo. */
export function fotosTrasAnadir(actuales: readonly string[], nuevas: readonly string[], max: number): { fotos: string[]; anadidas: number } {
  const fotos = [...actuales];
  let anadidas = 0;
  for (const foto of nuevas) {
    if (fotos.length >= max) break;
    if (fotos.includes(foto)) continue;
    fotos.push(foto);
    anadidas += 1;
  }
  return { fotos, anadidas };
}

/** Añade un apunte fechado a las notas de jefatura existentes (nunca las sustituye). */
export function notaConApunte(notaActual: string | undefined, apunte: string, fecha: Date): string {
  const texto = apunte.trim();
  if (!texto) return notaActual ?? "";
  const dia = fecha.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
  const linea = `[${dia}] ${texto}`;
  return notaActual?.trim() ? `${notaActual.trim()}\n${linea}` : linea;
}
