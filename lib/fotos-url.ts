/** Fotos desde internet (URL o portapapeles): validación y comprobación de que la imagen carga. */

export const MAX_FOTOS_LOCALIZACION = 8;
// La fila de Supabase rechaza fotos remotas de más de 600 caracteres; se evita aquí para no romper la sincronización.
const MAX_LONGITUD_URL = 600;
const ESPERA_CARGA_MS = 10000;

export type ResultadoUrlImagen =
  | { ok: true; url: string; sincronizable: boolean }
  | { ok: false; mensaje: string };

/** Extrae una URL http(s) de un texto pegado (primera línea, sin comillas ni espacios). */
export function extraerUrl(texto: string): string | null {
  const candidata = texto.trim().split(/\s+/)[0]?.replace(/^["'<]+|["'>]+$/g, "") ?? "";
  if (!/^https?:\/\//i.test(candidata)) return null;
  try {
    new URL(candidata);
    return candidata;
  } catch {
    return null;
  }
}

/** Valida la URL y comprueba que el navegador puede cargarla como imagen. */
export function verificarUrlImagen(texto: string): Promise<ResultadoUrlImagen> {
  const url = texto.trim();
  let protocolo = "";
  try {
    protocolo = new URL(url).protocol;
  } catch {
    return Promise.resolve({ ok: false, mensaje: "Introduce una URL de imagen válida que empiece por http:// o https://." });
  }
  if (protocolo !== "https:" && protocolo !== "http:") {
    return Promise.resolve({ ok: false, mensaje: "La URL debe empezar por http:// o https://." });
  }
  if (url.length > MAX_LONGITUD_URL) {
    return Promise.resolve({ ok: false, mensaje: `La URL es demasiado larga (máximo ${MAX_LONGITUD_URL} caracteres).` });
  }

  return new Promise((resolve) => {
    const imagen = new Image();
    let terminado = false;
    const terminar = (resultado: ResultadoUrlImagen) => {
      if (terminado) return;
      terminado = true;
      window.clearTimeout(espera);
      imagen.onload = null;
      imagen.onerror = null;
      resolve(resultado);
    };
    const espera = window.setTimeout(
      () => terminar({ ok: false, mensaje: "La imagen tarda demasiado en cargar. Prueba con otro enlace." }),
      ESPERA_CARGA_MS,
    );
    imagen.referrerPolicy = "no-referrer";
    imagen.onload = () =>
      imagen.naturalWidth > 0
        ? terminar({ ok: true, url, sincronizable: protocolo === "https:" })
        : terminar({ ok: false, mensaje: "El enlace no devuelve una imagen." });
    imagen.onerror = () =>
      terminar({ ok: false, mensaje: "No se pudo cargar la imagen: el enlace está roto, no apunta a una imagen o la web bloquea su uso." });
    imagen.src = url;
  });
}
