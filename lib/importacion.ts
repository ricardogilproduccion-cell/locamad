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

export type Campo = keyof FilaImportada | "coordenadas";

/** Destinos entre los que se puede elegir al asignar columnas. */
export const CAMPOS_ASIGNABLES: ReadonlyArray<readonly [Campo, string]> = [
  ["nombre", "Título"],
  ["categoria", "Categoría"],
  ["direccion", "Dirección"],
  ["municipio", "Municipio"],
  ["distrito", "Distrito"],
  ["notas", "Notas"],
  ["latitud", "Latitud"],
  ["longitud", "Longitud"],
  ["coordenadas", "Coordenadas (lat, lng)"],
  ["contacto", "Contacto"],
  ["telefono", "Teléfono"],
  ["email", "Correo"],
  ["tarifaRodaje", "Tarifa de rodaje"],
  ["tarifaMontaje", "Tarifa de montaje"],
  ["potenciaKw", "Potencia (kW)"],
  ["galiboM", "Gálibo (m)"],
  ["estado", "Estado"],
];

export type Separador = ";" | "\t" | ",";

/** Cómo leer un texto con varias columnas. */
export interface Asignacion {
  separador: Separador;
  conCabecera: boolean;
  /** Destino de cada columna; null = no se importa. */
  campos: (Campo | null)[];
}

export interface Columnas extends Asignacion {
  primeraFila: string[];
  segundaFila: string[];
}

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

export const filaVacia = (): FilaImportada => ({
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

/**
 * Columnas del texto para que se puedan asignar a mano, o null si es una lista de una sola columna. Sin cabeceras
 * conocidas, en un texto pegado la coma se respeta como parte de la dirección; en un archivo puede separar columnas.
 */
export function analizarColumnas(texto: string, esArchivo = false): Columnas | null {
  const conocidos = separadorConCabecera(texto);
  if (conocidos) {
    const [primera = [], segunda = []] = leerCsv(texto, conocidos);
    if (primera.length < 2) return null;
    return { separador: conocidos, conCabecera: true, campos: primera.map((celda) => ALIAS[normalizar(celda)] ?? null), primeraFila: primera, segundaFila: segunda };
  }
  for (const separador of esArchivo ? SEPARADORES : SEPARADORES.filter((s) => s !== ",")) {
    const filas = leerCsv(texto, separador);
    const anchos = filas.slice(0, 8).map((fila) => fila.length);
    const columnas = Math.max(0, ...anchos);
    // Una coma suelta en una dirección no convierte el archivo en una tabla: deben coincidir todas las filas.
    const esTabla = columnas >= 2 && (separador === "," ? anchos.every((ancho) => ancho === columnas) : anchos.filter((ancho) => ancho >= 2).length * 2 >= anchos.length);
    if (!esTabla) continue;
    const campos: (Campo | null)[] = Array.from({ length: columnas }, (_, i) => (i === 0 ? "nombre" : i === 1 ? "direccion" : null));
    return { separador, conCabecera: esArchivo && filas.length > 1, campos, primeraFila: filas[0] ?? [], segundaFila: filas[1] ?? [] };
  }
  return null;
}

function filaDesdeCeldas(celdas: readonly string[], campos: readonly (Campo | null)[]): FilaImportada {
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
}

export function interpretarListado(texto: string, asignacion?: Asignacion): Listado {
  const detectada = asignacion ?? analizarColumnas(texto);
  const reconocidas: string[] = [];
  const ignoradas: string[] = [];
  let filas: FilaImportada[];

  // Con una sola columna conocida («Dirección») no hay nada que asignar, pero la cabecera sigue contando.
  const unica = detectada ? null : separadorConCabecera(texto);

  if (detectada || unica) {
    const separador = detectada?.separador ?? (unica as Separador);
    const todas = leerCsv(texto, separador);
    const conCabecera = detectada?.conCabecera ?? true;
    const campos = detectada?.campos ?? (todas[0] ?? []).map((celda) => ALIAS[normalizar(celda)] ?? null);
    if (conCabecera) todas[0]?.forEach((celda, i) => (campos[i] ? reconocidas : ignoradas).push(celda));
    filas = todas.slice(conCabecera ? 1 : 0).map((celdas) => {
      const fila = filaDesdeCeldas(celdas, campos);
      // En un listado sin cabeceras, una línea con un solo dato sirve de título y de dirección.
      if (!conCabecera && !fila.direccion && fila.latitud === null) fila.direccion = fila.nombre;
      return fila;
    });
  } else {
    // Lista de una columna: una dirección o un título por línea.
    filas = leerCsv(texto, ";").map(([primero]) => ({ ...filaVacia(), nombre: primero.slice(0, 200), direccion: primero.slice(0, 200) }));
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
