// Interpreta un CSV o un listado pegado para dar de alta varias localizaciones.
import { leerCsv, leerImporte } from "./csv";

export const MAX_IMPORTACION = 50;

export type EstadoImportado = "PROPUESTA" | "PENDIENTE" | "APROBADA" | "DESCARTADA";

export interface FilaImportada {
  nombre: string;
  direccion: string;
  municipio: string;
  distrito: string;
  categoria: string;
  latitud: number | null;
  longitud: number | null;
  contacto: string;
  telefono: string;
  email: string;
  tarifaRodaje: string;
  tarifaMontaje: string;
  potenciaKw: number | null;
  galiboM: number | null;
  notas: string;
  estado: EstadoImportado;
}

type Campo = keyof Omit<FilaImportada, "latitud" | "longitud"> | "latitud" | "longitud" | "coordenadas";

const ALIAS: Record<string, Campo> = {};
const alias = (campo: Campo, ...nombres: string[]) => nombres.forEach((nombre) => (ALIAS[nombre] = campo));
alias("nombre", "nombre", "name", "localizacion", "titulo", "lugar");
alias("direccion", "direccion", "address", "calle", "ubicacion");
alias("municipio", "municipio", "ciudad", "poblacion", "city");
alias("distrito", "distrito", "barrio", "distrito barrio", "zona");
alias("categoria", "categoria", "tipo", "tipo de espacio", "category");
alias("latitud", "latitud", "lat");
alias("longitud", "longitud", "lng", "lon", "long");
alias("coordenadas", "coordenadas", "gps");
alias("contacto", "contacto", "propietario", "persona de contacto");
alias("telefono", "telefono", "tel", "movil", "phone");
alias("email", "email", "correo", "correo electronico", "mail", "e mail");
alias("tarifaRodaje", "tarifa rodaje", "tarifa", "precio", "importe", "tarifa de rodaje");
alias("tarifaMontaje", "tarifa montaje", "tarifa de montaje");
alias("potenciaKw", "potencia", "potencia kw", "kw");
alias("galiboM", "galibo", "galibo m");
alias("notas", "notas", "observaciones", "notas de jefatura", "comentarios");
alias("estado", "estado");

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const estadoDe = (texto: string): EstadoImportado => {
  const valor = normalizar(texto);
  if (/aprobad|contratad/.test(valor)) return "APROBADA";
  if (/tramite|gestion|pendiente/.test(valor)) return "PENDIENTE";
  if (/descartad/.test(valor)) return "DESCARTADA";
  return "PROPUESTA";
};

const importeTexto = (texto: string) => {
  const numero = leerImporte(texto);
  return numero !== null && numero >= 0 ? String(numero) : "";
};

const positivo = (texto: string) => {
  const numero = leerImporte(texto);
  return numero !== null && numero >= 0 && numero < 100000 ? numero : null;
};

const coordenada = (texto: string, limite: number) => {
  const numero = Number(texto.trim().replace(",", "."));
  return texto.trim() && Number.isFinite(numero) && Math.abs(numero) <= limite ? numero : null;
};

const filaVacia = (): FilaImportada => ({
  nombre: "", direccion: "", municipio: "", distrito: "", categoria: "", latitud: null, longitud: null, contacto: "", telefono: "", email: "",
  tarifaRodaje: "", tarifaMontaje: "", potenciaKw: null, galiboM: null, notas: "", estado: "PROPUESTA",
});

export interface Listado {
  filas: FilaImportada[];
  /** Cabeceras reconocidas y no reconocidas (vacías en un listado sin cabecera). */
  reconocidas: string[];
  ignoradas: string[];
  /** Filas descartadas por superar el máximo. */
  sobrantes: number;
}

const SEPARADORES = [";", "\t", ","] as const;

/** El separador cuya primera línea tiene más cabeceras conocidas, o null si es un listado sin cabecera. */
function separadorConCabecera(texto: string) {
  const primera = texto.replace(/^﻿/, "").split(/\r?\n/).find((linea) => linea.trim()) ?? "";
  let mejor: { separador: (typeof SEPARADORES)[number]; aciertos: number } | null = null;
  for (const separador of SEPARADORES) {
    const celdas = leerCsv(primera, separador)[0] ?? [];
    const aciertos = celdas.filter((celda) => ALIAS[normalizar(celda)]).length;
    // Una sola palabra conocida basta si es la única columna («Dirección»).
    const valido = aciertos >= 2 || (aciertos === 1 && celdas.length === 1);
    if (valido && (!mejor || aciertos > mejor.aciertos)) mejor = { separador, aciertos };
  }
  return mejor?.separador ?? null;
}

export function interpretarListado(texto: string): Listado {
  const separador = separadorConCabecera(texto);
  const reconocidas: string[] = [];
  const ignoradas: string[] = [];
  let filas: FilaImportada[];

  if (separador) {
    const [cabecera, ...resto] = leerCsv(texto, separador);
    const campos = cabecera.map((celda) => {
      const campo = ALIAS[normalizar(celda)];
      (campo ? reconocidas : ignoradas).push(celda);
      return campo;
    });
    filas = resto.map((celdas) => {
      const fila = filaVacia();
      campos.forEach((campo, i) => {
        const valor = (celdas[i] ?? "").trim();
        if (!campo || !valor) return;
        if (campo === "latitud") fila.latitud = coordenada(valor, 90);
        else if (campo === "longitud") fila.longitud = coordenada(valor, 180);
        else if (campo === "coordenadas") {
          const partes = valor.match(/-?\d+(?:\.\d+)?/g);
          if (partes && partes.length >= 2) [fila.latitud, fila.longitud] = [coordenada(partes[0], 90), coordenada(partes[1], 180)];
        } else if (campo === "estado") fila.estado = estadoDe(valor);
        else if (campo === "tarifaRodaje" || campo === "tarifaMontaje") fila[campo] ||= importeTexto(valor);
        else if (campo === "potenciaKw" || campo === "galiboM") fila[campo] = positivo(valor);
        else fila[campo] ||= valor.slice(0, campo === "notas" ? 1500 : 200);
      });
      return fila;
    });
  } else {
    // Listado simple: «Nombre; Dirección» o una dirección por línea. La coma forma parte de la dirección.
    const conTabulador = texto.includes("\t");
    filas = leerCsv(texto, conTabulador ? "\t" : ";").map(([primero, segundo]) => ({ ...filaVacia(), nombre: primero.slice(0, 200), direccion: (segundo || primero).slice(0, 200) }));
  }

  const utiles = filas
    .map((fila) => ({ ...fila, nombre: fila.nombre || fila.direccion }))
    .filter((fila) => fila.nombre || (fila.latitud !== null && fila.longitud !== null));
  return { filas: utiles.slice(0, MAX_IMPORTACION), reconocidas, ignoradas, sobrantes: Math.max(0, utiles.length - MAX_IMPORTACION) };
}

export const PLANTILLA_IMPORTACION: string[][] = [
  ["Nombre", "Dirección", "Municipio", "Categoría", "Contacto", "Teléfono", "Correo", "Tarifa rodaje (€)", "Potencia (kW)", "Notas"],
  ["Farmacia de ejemplo", "Calle Mayor 12", "Madrid", "Comercial", "", "", "", "1200", "15", "Borra esta fila antes de importar"],
];
