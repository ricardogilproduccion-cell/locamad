// Valoración rápida de Dirección / Cliente en el Lookbook: descartar, etiquetas visuales y un comentario corto.
// Solo vive en la sesión de este navegador (sessionStorage) y nunca viaja al servidor. No lleva datos de producción:
// únicamente lo que la persona que revisa escribe o marca, junto al nombre público de cada localización.

export const MAX_COMENTARIO = 280;

/** Reacciones visuales de un toque (se combinan con el comentario libre). */
export const ETIQUETAS_RAPIDAS = ["Me encanta la luz", "Demasiado moderna", "Quiero ver más fotos", "Buscar alternativa"] as const;

export interface Valoraciones {
  descartadas: string[];
  comentarios: Record<string, string>;
  etiquetas: Record<string, string[]>;
}

export const VALORACIONES_VACIAS: Valoraciones = { descartadas: [], comentarios: {}, etiquetas: {} };

const ID_VALIDO = /^[A-Za-z0-9_.:-]{1,100}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g;

/** Un comentario sin caracteres de control ni HTML, de una sola pieza y con tope de longitud. */
export function normalizarComentario(texto: unknown): string {
  if (typeof texto !== "string") return "";
  return texto
    .replace(CONTROL, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trimStart()
    .slice(0, MAX_COMENTARIO);
}

const esEtiqueta = (valor: unknown): valor is (typeof ETIQUETAS_RAPIDAS)[number] => (ETIQUETAS_RAPIDAS as readonly unknown[]).includes(valor);

/** Lee lo guardado con cuidado: lo que no tenga la forma esperada se descarta. */
export function leerValoraciones(bruto: unknown): Valoraciones {
  const datos = typeof bruto === "object" && bruto !== null ? (bruto as Record<string, unknown>) : {};
  const descartadas = Array.isArray(datos.descartadas) ? [...new Set(datos.descartadas.filter((id): id is string => typeof id === "string" && ID_VALIDO.test(id)))] : [];
  const comentarios: Record<string, string> = {};
  const etiquetas: Record<string, string[]> = {};
  for (const [id, texto] of Object.entries(typeof datos.comentarios === "object" && datos.comentarios !== null ? (datos.comentarios as Record<string, unknown>) : {})) {
    const limpio = ID_VALIDO.test(id) ? normalizarComentario(texto) : "";
    if (limpio.trim()) comentarios[id] = limpio;
  }
  for (const [id, lista] of Object.entries(typeof datos.etiquetas === "object" && datos.etiquetas !== null ? (datos.etiquetas as Record<string, unknown>) : {})) {
    const validas = Array.isArray(lista) ? [...new Set(lista.filter(esEtiqueta))] : [];
    if (ID_VALIDO.test(id) && validas.length > 0) etiquetas[id] = validas;
  }
  return { descartadas, comentarios, etiquetas };
}

export function alternarDescartada(valoraciones: Valoraciones, id: string): Valoraciones {
  const descartadas = valoraciones.descartadas.includes(id) ? valoraciones.descartadas.filter((otra) => otra !== id) : [...valoraciones.descartadas, id];
  return { ...valoraciones, descartadas };
}

export function alternarEtiqueta(valoraciones: Valoraciones, id: string, etiqueta: (typeof ETIQUETAS_RAPIDAS)[number]): Valoraciones {
  const actuales = valoraciones.etiquetas[id] ?? [];
  const siguientes = actuales.includes(etiqueta) ? actuales.filter((otra) => otra !== etiqueta) : [...actuales, etiqueta];
  const etiquetas = { ...valoraciones.etiquetas };
  if (siguientes.length > 0) etiquetas[id] = siguientes;
  else delete etiquetas[id];
  return { ...valoraciones, etiquetas };
}

export function fijarComentario(valoraciones: Valoraciones, id: string, texto: string): Valoraciones {
  const comentarios = { ...valoraciones.comentarios };
  const limpio = normalizarComentario(texto);
  if (limpio.trim()) comentarios[id] = limpio;
  else delete comentarios[id];
  return { ...valoraciones, comentarios };
}

/** Quita todo rastro de una localización (por ejemplo, al eliminarla). */
export function quitarLocalizacion(valoraciones: Valoraciones, id: string): Valoraciones {
  const comentarios = { ...valoraciones.comentarios };
  const etiquetas = { ...valoraciones.etiquetas };
  delete comentarios[id];
  delete etiquetas[id];
  return { descartadas: valoraciones.descartadas.filter((otra) => otra !== id), comentarios, etiquetas };
}

export interface EntradaResumen {
  id: string;
  nombre: string;
}

/** Resumen de la reunión para copiar y pegar: favoritas, descartadas y comentarios, con los nombres públicos. */
export function resumenDeReunion(
  titulo: string,
  localizaciones: readonly EntradaResumen[],
  favoritas: readonly string[],
  valoraciones: Valoraciones,
  textos: { favoritas: string; descartadas: string; comentarios: string; sinValoraciones: string } = {
    favoritas: "Favoritas",
    descartadas: "Descartadas",
    comentarios: "Comentarios",
    sinValoraciones: "Sin valoraciones todavía.",
  },
): string {
  const nombre = (id: string) => localizaciones.find((l) => l.id === id)?.nombre;
  const conNombre = (ids: readonly string[]) => localizaciones.filter((l) => ids.includes(l.id)).map((l) => l.nombre);
  const favoritasVisibles = conNombre(favoritas);
  const descartadasVisibles = conNombre(valoraciones.descartadas);
  const comentadas = localizaciones.filter((l) => valoraciones.comentarios[l.id] || valoraciones.etiquetas[l.id]?.length);
  const lineas: string[] = [titulo];
  if (favoritasVisibles.length > 0) lineas.push("", `★ ${textos.favoritas} (${favoritasVisibles.length})`, ...favoritasVisibles.map((n) => `  · ${n}`));
  if (descartadasVisibles.length > 0) lineas.push("", `✕ ${textos.descartadas} (${descartadasVisibles.length})`, ...descartadasVisibles.map((n) => `  · ${n}`));
  if (comentadas.length > 0) {
    lineas.push("", textos.comentarios);
    for (const l of comentadas) {
      const marcas = valoraciones.etiquetas[l.id] ?? [];
      const comentario = valoraciones.comentarios[l.id]?.replace(/\s*\n\s*/g, " ").trim();
      lineas.push(`  · ${nombre(l.id)}${marcas.length > 0 ? ` [${marcas.join(" · ")}]` : ""}${comentario ? `: ${comentario}` : ""}`);
    }
  }
  if (lineas.length === 1) lineas.push("", textos.sinValoraciones);
  return lineas.join("\n");
}
