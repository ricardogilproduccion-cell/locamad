// Lo que ha valorado ESTA persona desde su navegador: una sola entrada por proyecto y localización, compartida por el
// Lookbook, las tarjetas y la ficha (así no hay dos reacciones distintas de la misma localización). Cada cambio sube la
// revisión; `enviada` dice hasta cuál tiene producción. Lógica pura: sin navegador, red ni datos de producción.
import { MAX_NOTA_CLIENTE, esValorCliente, leerReacciones, valoracionVacia, type Reaccion, type ValorCliente } from "./valoracion-cliente";

export interface MiValoracion {
  valor: ValorCliente | "";
  nota: string;
  reacciones: Reaccion[];
  rev: number;
  enviada: number;
}

/** Claves del navegador: las valoraciones, el identificador anónimo de quien revisa y su nombre. */
export const CLAVE_MIS_VALORACIONES = "locamad-sala:mias";
export const CLAVE_REVISOR = "locamad-sala:revisor";
export const CLAVE_NOMBRE_REVISOR = "locamad-sala:nombre";

/** proyecto → localización → valoración. */
export type MisValoraciones = Record<string, Record<string, MiValoracion>>;

export const SIN_VALORAR: MiValoracion = { valor: "", nota: "", reacciones: [], rev: 0, enviada: 0 };

const ID = /^[A-Za-z0-9_.:-]{1,100}$/;
const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);
const entero = (valor: unknown) => (typeof valor === "number" && Number.isInteger(valor) && valor >= 0 ? valor : 0);

/** Mientras se escribe: sin caracteres de control ni HTML, con tope. El servidor vuelve a limpiarlo. */
export const normalizarNota = (texto: unknown) =>
  typeof texto === "string"
    ? texto
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069﻿]/g, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trimStart()
        .slice(0, MAX_NOTA_CLIENTE)
    : "";

/** Lee lo guardado con cuidado: lo que no tenga la forma esperada se descarta. */
export function leerMisValoraciones(bruto: unknown): MisValoraciones {
  const salida: MisValoraciones = {};
  for (const [proyecto, fichas] of Object.entries(esObjeto(bruto) ? bruto : {})) {
    if (!ID.test(proyecto) || !esObjeto(fichas)) continue;
    for (const [id, v] of Object.entries(fichas)) {
      if (!ID.test(id) || !esObjeto(v)) continue;
      const entrada: MiValoracion = { valor: esValorCliente(v.valor) ? v.valor : "", nota: normalizarNota(v.nota), reacciones: leerReacciones(v.reacciones), rev: entero(v.rev), enviada: entero(v.enviada) };
      // Una entrada vacía solo se conserva mientras falte avisar a producción de que se retiró.
      if (valoracionVacia(entrada) && entrada.rev <= entrada.enviada) continue;
      (salida[proyecto] ??= {})[id] = entrada;
    }
  }
  return salida;
}

export const miValoracion = (todas: MisValoraciones, proyecto: string, id: string): MiValoracion => todas[proyecto]?.[id] ?? SIN_VALORAR;

export type CambioValoracion = Partial<Pick<MiValoracion, "valor" | "nota" | "reacciones">>;

export function conCambio(todas: MisValoraciones, proyecto: string, id: string, cambio: CambioValoracion): MisValoraciones {
  const previa = miValoracion(todas, proyecto, id);
  const siguiente: MiValoracion = { ...previa, ...cambio, nota: normalizarNota(cambio.nota ?? previa.nota), reacciones: leerReacciones(cambio.reacciones ?? previa.reacciones), rev: previa.rev + 1 };
  return { ...todas, [proyecto]: { ...todas[proyecto], [id]: siguiente } };
}

export const alternarReaccion = (actuales: readonly Reaccion[], reaccion: Reaccion): Reaccion[] =>
  actuales.includes(reaccion) ? actuales.filter((otra) => otra !== reaccion) : leerReacciones([...actuales, reaccion]);

export const estaPendiente = (v: MiValoracion) => v.rev > v.enviada;

export const pendientesDe = (todas: MisValoraciones, proyecto: string) => Object.entries(todas[proyecto] ?? {}).filter(([, v]) => estaPendiente(v)).map(([id]) => id);

function sin(todas: MisValoraciones, proyecto: string, id: string): MisValoraciones {
  const fichas = { ...todas[proyecto] };
  delete fichas[id];
  const copia = { ...todas, [proyecto]: fichas };
  if (Object.keys(fichas).length === 0) delete copia[proyecto];
  return copia;
}

/** Producción ya tiene la revisión `rev`. Si no se ha tocado desde entonces y quedó vacía, la entrada desaparece. */
export function trasEnvio(todas: MisValoraciones, proyecto: string, id: string, rev: number): MisValoraciones {
  const actual = todas[proyecto]?.[id];
  if (!actual) return todas;
  if (actual.rev === rev && valoracionVacia(actual)) return sin(todas, proyecto, id);
  return { ...todas, [proyecto]: { ...todas[proyecto], [id]: { ...actual, enviada: Math.max(actual.enviada, rev) } } };
}

/** Quita todo rastro de una localización (por ejemplo, al eliminarla). */
export const quitarLocalizacion = (todas: MisValoraciones, id: string): MisValoraciones =>
  Object.keys(todas).reduce((actual, proyecto) => (actual[proyecto]?.[id] ? sin(actual, proyecto, id) : actual), todas);

export interface EntradaResumen {
  id: string;
  nombre: string;
}

export interface TextosResumen {
  favoritas: string;
  posibles: string;
  descartadas: string;
  comentarios: string;
  sinValoraciones: string;
}

const TEXTOS: TextosResumen = { favoritas: "Favoritas", posibles: "Posibles", descartadas: "Descartadas", comentarios: "Comentarios", sinValoraciones: "Sin valoraciones todavía." };

/** Resumen de la reunión para copiar y pegar, con los nombres públicos. */
export function resumenDeReunion(titulo: string, localizaciones: readonly EntradaResumen[], de: (id: string) => MiValoracion, textos: TextosResumen = TEXTOS): string {
  const lineas: string[] = [titulo];
  const grupo = (valor: ValorCliente, simbolo: string, rotulo: string) => {
    const nombres = localizaciones.filter((l) => de(l.id).valor === valor).map((l) => l.nombre);
    if (nombres.length > 0) lineas.push("", `${simbolo} ${rotulo} (${nombres.length})`, ...nombres.map((n) => `  · ${n}`));
  };
  grupo("favorita", "★", textos.favoritas);
  grupo("posible", "◆", textos.posibles);
  grupo("descartada", "✕", textos.descartadas);
  const comentadas = localizaciones.filter((l) => de(l.id).nota.trim() || de(l.id).reacciones.length > 0);
  if (comentadas.length > 0) {
    lineas.push("", textos.comentarios);
    for (const l of comentadas) {
      const { reacciones, nota } = de(l.id);
      const comentario = nota.replace(/\s*\n\s*/g, " ").trim();
      lineas.push(`  · ${l.nombre}${reacciones.length > 0 ? ` [${reacciones.join(" · ")}]` : ""}${comentario ? `: ${comentario}` : ""}`);
    }
  }
  if (lineas.length === 1) lineas.push("", textos.sinValoraciones);
  return lineas.join("\n");
}
