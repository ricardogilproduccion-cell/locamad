// CSV compatible con Excel en español: UTF-8 con BOM, separador «;» y coma decimal.

export type Celda = string | number | null | undefined;

const BOM = "﻿";

function escaparCelda(valor: Celda) {
  let texto = typeof valor === "number" ? String(valor).replace(".", ",") : String(valor ?? "");
  // Evita que Excel interprete celdas de texto como fórmulas.
  if (typeof valor === "string" && /^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export const generarCsv = (filas: readonly (readonly Celda[])[]) => BOM + filas.map((fila) => fila.map(escaparCelda).join(";")).join("\r\n");

/** Divide un texto en filas y celdas respetando comillas; las filas vacías se descartan. */
export function leerCsv(texto: string, separador: ";" | "," | "\t"): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;
  const limpio = texto.replace(/^﻿/, "");
  for (let i = 0; i < limpio.length; i += 1) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        celda += '"';
        i += 1;
      } else if (c === '"') entreComillas = false;
      else celda += c;
    } else if (c === '"' && celda.trim() === "") {
      celda = "";
      entreComillas = true;
    } else if (c === separador) {
      fila.push(celda);
      celda = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && limpio[i + 1] === "\n") i += 1;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
    } else celda += c;
  }
  fila.push(celda);
  filas.push(fila);
  // Se retira el apóstrofo que protege de fórmulas al exportar.
  return filas.map((f) => f.map((v) => v.trim().replace(/^'(?=[=+\-@])/, ""))).filter((f) => f.some(Boolean));
}

/** «1.200,50 €», «1200.5» o «1.200» → número; null si no es un número. */
export function leerImporte(texto: string): number | null {
  let valor = texto.replace(/[€\s ]/g, "").replace(/eur(os)?$/i, "");
  if (!valor) return null;
  if (valor.includes(",")) valor = valor.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(valor)) valor = valor.replace(/\./g, "");
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/** Excel suele guardar los CSV en Windows-1252: se usa si el archivo no es UTF-8 válido. */
export function decodificarTexto(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export const nombreDeArchivo = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

export function descargarArchivo(nombre: string, contenido: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
