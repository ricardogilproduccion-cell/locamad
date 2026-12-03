// Pack completo de producción (.zip): Dossier PDF limpio, ficha resumen en CSV y las imágenes de cada localización en
// subcarpetas por nombre de set. Aquí solo está la parte pura (nombres, estructura y LEEME); descargar imágenes y generar el
// PDF se hace en el navegador (app/components/packProduccion.ts). El Dossier sale de la lista blanca de cliente; el CSV es
// INTERNO (tarifas, contactos, permisos, presupuesto) y el LEEME lo avisa.
import { crearZip, rutaSegura, type EntradaZip } from "./zip";

/** Nombre apto para archivos y carpetas de Windows, Mac y Linux: conserva letras con tilde y espacios. */
export function nombreSeguro(texto: string, vacio = "sin-nombre", max = 60): string {
  const limpio = texto
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "")
    .slice(0, max)
    .trim();
  return rutaSegura(limpio) || vacio;
}

/** Carpeta de cada set: «01 - Nombre». Se numera en el orden dado y nunca se repite. */
export function carpetasDeSets(sets: readonly { id: string; nombre: string }[]): Map<string, string> {
  const salida = new Map<string, string>();
  const usadas = new Set<string>();
  sets.forEach((set, indice) => {
    const base = `${String(indice + 1).padStart(2, "0")} - ${nombreSeguro(set.nombre, "Set")}`;
    let carpeta = base;
    for (let n = 2; usadas.has(carpeta.toLowerCase()); n += 1) carpeta = `${base} (${n})`;
    usadas.add(carpeta.toLowerCase());
    salida.set(set.id, carpeta);
  });
  return salida;
}

const EXTENSIONES: Record<string, string> = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };

/** Extensión según el tipo MIME y, si falta, según la URL; «jpg» por defecto. */
export function extensionImagen(tipo: string | null | undefined, url = ""): string {
  const porTipo = tipo ? EXTENSIONES[tipo.split(";")[0].trim().toLowerCase()] : undefined;
  if (porTipo) return porTipo;
  const porUrl = url.startsWith("data:") ? undefined : url.split(/[?#]/)[0].match(/\.(jpe?g|png|webp|gif|avif)$/i)?.[1]?.toLowerCase();
  return porUrl === "jpeg" ? "jpg" : (porUrl ?? "jpg");
}

/** «01 portada.jpg», «02.jpg»… (la primera foto es la portada del set). */
export const nombreImagen = (indice: number, extension: string) => `${String(indice + 1).padStart(2, "0")}${indice === 0 ? " portada" : ""}.${extension}`;

export interface ImagenDescargada {
  /** Id del set al que pertenece. */
  set: string;
  indice: number;
  extension: string;
  datos: Uint8Array;
}

export interface ImagenOmitida {
  set: string;
  indice: number;
  motivo: string;
}

export interface DatosPack {
  proyecto: string;
  /** YYYY-MM-DD */
  fecha: string;
  sets: readonly { id: string; nombre: string }[];
  pdf: Uint8Array;
  csv: string;
  imagenes: readonly ImagenDescargada[];
  omitidas: readonly ImagenOmitida[];
}

export function textoLeeme(datos: DatosPack, carpetas: ReadonlyMap<string, string>): string {
  const lineas = [
    `LocaMAD · Pack completo de producción`,
    `Proyecto: ${datos.proyecto}`,
    `Fecha: ${datos.fecha.split("-").reverse().join("/")}`,
    ``,
    `Contenido`,
    `- Dossier_cliente.pdf: dossier de presentación LIMPIO. Solo lleva lo que se puede enseñar a dirección y cliente`,
    `  (nombre, zona, fotos, luz, nota para dirección y arte). No incluye tarifas, fianzas, permisos, expedientes, contactos`,
    `  ni notas internas.`,
    `- Resumen_produccion.csv: ficha resumen con TODOS los datos operativos y económicos (ábrelo con Excel).`,
    `  ATENCIÓN: es INTERNO (tarifas, fianzas, presupuesto, permisos, expedientes y contactos). No lo envíes al cliente.`,
    `- Imagenes/: las fotos de cada localización, en una subcarpeta por set (la primera de cada carpeta es la portada).`,
    ``,
    `Sets incluidos (${datos.sets.length})`,
    ...datos.sets.map((set) => `- ${carpetas.get(set.id) ?? set.nombre}`),
  ];
  if (datos.omitidas.length > 0) {
    lineas.push(``, `Imágenes que no se pudieron incluir (${datos.omitidas.length})`);
    for (const o of datos.omitidas) lineas.push(`- ${carpetas.get(o.set) ?? o.set}, foto ${o.indice + 1}: ${o.motivo}`);
  }
  return lineas.join("\r\n") + "\r\n";
}

/** Entradas del ZIP, en este orden: LEEME, Dossier, CSV e imágenes por carpeta. Todo bajo una carpeta raíz del proyecto. */
export function entradasDelPack(datos: DatosPack): EntradaZip[] {
  const carpetas = carpetasDeSets(datos.sets);
  const raiz = `Pack-produccion - ${nombreSeguro(datos.proyecto, "proyecto")} - ${datos.fecha}`;
  const codificar = (texto: string) => new TextEncoder().encode(texto);
  const entradas: EntradaZip[] = [
    { nombre: `${raiz}/LEEME.txt`, datos: codificar(textoLeeme(datos, carpetas)) },
    { nombre: `${raiz}/Dossier_cliente.pdf`, datos: datos.pdf },
    { nombre: `${raiz}/Resumen_produccion.csv`, datos: codificar(datos.csv) },
  ];
  const ordenadas = [...datos.imagenes].sort((a, b) => (a.set === b.set ? a.indice - b.indice : (carpetas.get(a.set) ?? "").localeCompare(carpetas.get(b.set) ?? "")));
  for (const imagen of ordenadas) {
    const carpeta = carpetas.get(imagen.set);
    if (!carpeta) continue;
    entradas.push({ nombre: `${raiz}/Imagenes/${carpeta}/${nombreImagen(imagen.indice, imagen.extension)}`, datos: imagen.datos });
  }
  return entradas;
}

export const crearPackZip = (datos: DatosPack) => crearZip(entradasDelPack(datos));

export const nombreArchivoPack = (proyecto: string, fecha: string) => `LocaMAD-pack-${nombreSeguro(proyecto, "proyecto").replace(/\s+/g, "-")}-${fecha}.zip`;
