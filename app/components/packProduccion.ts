// Pack completo de producción en el navegador: descarga las imágenes, genera el Dossier PDF limpio y empaqueta todo en un ZIP.
// La estructura y los textos están en lib/pack-produccion.ts (puro y con pruebas).
import type { LocalizacionPresentacion } from "@/lib/presentacion-cliente";
import { crearPackZip, extensionImagen, nombreArchivoPack, type ImagenDescargada, type ImagenOmitida } from "@/lib/pack-produccion";

const ESPERA_IMAGEN_MS = 20_000;
const SIMULTANEAS = 4;
/** Lado máximo de las imágenes incrustadas en el PDF (el ZIP lleva los originales). */
const LADO_PDF = 1400;
/** Cuántas fotos de cada set se incrustan en el PDF: la portada y tres más. */
const FOTOS_PDF = 4;

export interface ResultadoPack {
  bytes: Uint8Array;
  nombre: string;
  imagenes: number;
  omitidas: ImagenOmitida[];
}

async function descargar(url: string): Promise<{ datos: Uint8Array; tipo: string }> {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(ESPERA_IMAGEN_MS), credentials: url.startsWith("/") ? "same-origin" : "omit" });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  const blob = await respuesta.blob();
  if (!blob.type.startsWith("image/")) throw new Error("No es una imagen");
  return { datos: new Uint8Array(await blob.arrayBuffer()), tipo: blob.type };
}

/** Reduce a JPG (el PDF no admite WebP) y devuelve una data URL; null si el navegador no puede decodificarla. */
async function jpgParaPdf(datos: Uint8Array, tipo: string): Promise<string | null> {
  try {
    const mapa = await createImageBitmap(new Blob([datos as BlobPart], { type: tipo }));
    const escala = Math.min(1, LADO_PDF / Math.max(mapa.width, mapa.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(mapa.width * escala));
    lienzo.height = Math.max(1, Math.round(mapa.height * escala));
    const contexto = lienzo.getContext("2d");
    if (!contexto) return null;
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    contexto.drawImage(mapa, 0, 0, lienzo.width, lienzo.height);
    mapa.close();
    return lienzo.toDataURL("image/jpeg", 0.82);
  } catch {
    return null;
  }
}

/**
 * `localizaciones` son las fichas ya pasadas por la lista blanca de cliente (construirPresentacion): de ellas salen el
 * Dossier y las imágenes. `csv` es la ficha resumen interna para producción.
 */
export async function generarPackProduccion({
  proyecto,
  cliente,
  fecha,
  localizaciones,
  csv,
  alProgreso,
}: {
  proyecto: string;
  cliente?: string;
  /** YYYY-MM-DD */
  fecha: string;
  localizaciones: readonly LocalizacionPresentacion[];
  csv: string;
  alProgreso?: (texto: string) => void;
}): Promise<ResultadoPack> {
  const tareas = localizaciones.flatMap((l) => l.fotos.map((url, indice) => ({ set: l.id, url, indice })));
  const imagenes: ImagenDescargada[] = [];
  const omitidas: ImagenOmitida[] = [];
  const paraPdf = new Map<string, string>();
  let hechas = 0;

  const trabajar = async (tarea: (typeof tareas)[number]) => {
    try {
      const { datos, tipo } = await descargar(tarea.url);
      imagenes.push({ set: tarea.set, indice: tarea.indice, extension: extensionImagen(tipo, tarea.url), datos });
      if (tarea.indice < FOTOS_PDF) {
        const jpg = await jpgParaPdf(datos, tipo);
        if (jpg) paraPdf.set(tarea.url, jpg);
      }
    } catch (error) {
      omitidas.push({ set: tarea.set, indice: tarea.indice, motivo: error instanceof Error && error.name === "TimeoutError" ? "tiempo de espera agotado" : "no se pudo descargar (enlace roto o sin permiso)" });
    }
    hechas += 1;
    alProgreso?.(`Descargando imágenes… ${hechas}/${tareas.length}`);
  };
  const cola = [...tareas];
  await Promise.all(Array.from({ length: Math.min(SIMULTANEAS, cola.length) }, async () => {
    for (let tarea = cola.shift(); tarea; tarea = cola.shift()) await trabajar(tarea);
  }));

  alProgreso?.("Generando el Dossier PDF…");
  const { generarDossierPdf } = await import("./dossierPdf");
  const pdf = await generarDossierPdf(localizaciones, { titulo: proyecto, cliente, fecha: fecha.split("-").reverse().join("/"), imagenes: paraPdf });

  alProgreso?.("Empaquetando el ZIP…");
  const bytes = crearPackZip({ proyecto, fecha, sets: localizaciones.map((l) => ({ id: l.id, nombre: l.nombre })), pdf, csv, imagenes, omitidas });
  return { bytes, nombre: nombreArchivoPack(proyecto, fecha), imagenes: imagenes.length, omitidas };
}

export function descargarBytes(nombre: string, bytes: Uint8Array, tipo: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: tipo }));
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
