// Detección de localizaciones duplicadas en el catálogo (cercanía < 75 m, mismo nombre o misma calle y número).

import { distanciaHaversineKm, type PuntoGeo } from "./direccion";

export const DISTANCIA_DUPLICADO_M = 75;

export interface CandidataDuplicado extends PuntoGeo {
  id?: string;
  nombre: string;
  direccion: string;
}

export interface PosibleDuplicado {
  id: string;
  nombre: string;
  direccion: string;
  metros: number;
  motivos: string[];
}

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// "Calle Mayor, 5, Sol, Madrid" -> "calle mayor|5" (solo si hay número).
function calleYNumero(direccion: string) {
  const partes = direccion.split(",").map((parte) => parte.trim());
  if (partes.length < 2 || !/^\d+[a-z]?$/i.test(partes[1])) return null;
  return `${normalizar(partes[0])}|${normalizar(partes[1])}`;
}

export function buscarDuplicados(candidata: CandidataDuplicado, catalogo: CandidataDuplicado[]): PosibleDuplicado[] {
  const nombre = normalizar(candidata.nombre);
  const calle = calleYNumero(candidata.direccion);
  const resultado: PosibleDuplicado[] = [];

  for (const existente of catalogo) {
    if (!existente.id || existente.id === candidata.id) continue;
    const metros = Math.round(distanciaHaversineKm(candidata, existente) * 1000);
    const motivos: string[] = [];
    if (metros < DISTANCIA_DUPLICADO_M) motivos.push(`a ${metros} m`);
    if (nombre && normalizar(existente.nombre) === nombre) motivos.push("mismo nombre");
    if (calle && calleYNumero(existente.direccion) === calle) motivos.push("misma calle y número");
    if (motivos.length > 0) {
      resultado.push({ id: existente.id, nombre: existente.nombre, direccion: existente.direccion, metros, motivos });
    }
  }
  return resultado.sort((a, b) => a.metros - b.metros);
}

export function resumenDuplicados(duplicados: PosibleDuplicado[], limite = 3) {
  return duplicados
    .slice(0, limite)
    .map((duplicado) => `• ${duplicado.nombre} (${duplicado.motivos.join(", ")})`)
    .join("\n");
}
