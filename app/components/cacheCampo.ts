// Caché de campo en el navegador: guarda en la Cache API las fotos del proyecto activo (las mismas que el service worker
// sirve sin red) y una copia de la página con las fichas. Solo lectura y solo datos públicos de foto; nada de /api, claves
// ni sesión (ver lib/cache-campo.ts).
import { CACHE_FOTOS, CACHE_PAGINAS, CLAVE_CAMPO, leerEstadoCampo, type EstadoCampo } from "@/lib/cache-campo";

const ESPERA_FOTO_MS = 15_000;
const SIMULTANEAS = 4;
const MAX_BYTES_FOTO = 8 * 1024 * 1024;

export const hayCacheDelNavegador = () => typeof caches !== "undefined";

export function leerCampoGuardado(): EstadoCampo | null {
  try {
    const bruto = window.localStorage.getItem(CLAVE_CAMPO);
    return bruto ? leerEstadoCampo(JSON.parse(bruto)) : null;
  } catch {
    return null;
  }
}

function escribirCampo(estado: EstadoCampo) {
  try {
    window.localStorage.setItem(CLAVE_CAMPO, JSON.stringify(estado));
  } catch {
    // Almacenamiento lleno o bloqueado: las fotos siguen en la caché aunque no se recuerde cuándo.
  }
}

async function retirar(urls: readonly string[]) {
  if (!hayCacheDelNavegador() || urls.length === 0) return;
  const cache = await caches.open(CACHE_FOTOS);
  await Promise.all(urls.map((url) => cache.delete(url, { ignoreVary: true }).catch(() => false)));
}

/** Cierre de sesión: se retiran las fotos guardadas para campo y el recuerdo de cuándo se hizo. */
export function limpiarCampo() {
  try {
    const guardado = leerCampoGuardado();
    window.localStorage.removeItem(CLAVE_CAMPO);
    if (guardado) void retirar(guardado.urls);
  } catch {
    // Sin almacenamiento: no hay nada que limpiar.
  }
}

/** Guarda una foto por su URL con una petición CORS (respuesta normal, no opaca). true si queda en la caché. */
async function guardarFoto(cache: Cache, url: string): Promise<boolean> {
  if (await cache.match(url, { ignoreVary: true })) return true;
  try {
    const respuesta = await fetch(url, { mode: "cors", credentials: "omit", signal: AbortSignal.timeout(ESPERA_FOTO_MS) });
    if (respuesta.status !== 200) return false;
    if (!(respuesta.headers.get("content-type") ?? "").startsWith("image/")) return false;
    if (Number(respuesta.headers.get("content-length") ?? 0) > MAX_BYTES_FOTO) return false;
    await cache.put(url, respuesta);
    return true;
  } catch {
    return false;
  }
}

/** Copia fresca de la página actual (con las fichas del servidor) para abrirla sin red. */
async function refrescarPagina() {
  try {
    const respuesta = await fetch(window.location.href, { credentials: "same-origin", cache: "no-store" });
    if (respuesta.status === 200 && !respuesta.redirected) await (await caches.open(CACHE_PAGINAS)).put(window.location.href, respuesta);
  } catch {
    // Sin conexión justo ahora: queda la copia anterior.
  }
}

export interface ResultadoCampo extends EstadoCampo {
  fallidas: number;
}

export async function guardarProyectoParaCampo({
  proyectoId,
  urls,
  fichas,
  jornadas,
  alProgreso,
}: {
  proyectoId: string;
  urls: readonly string[];
  fichas: number;
  jornadas: number;
  alProgreso?: (hechas: number, total: number) => void;
}): Promise<ResultadoCampo> {
  if (!hayCacheDelNavegador()) throw new Error("Este navegador no permite guardar datos para usarlos sin conexión.");
  const anterior = leerCampoGuardado();
  const cache = await caches.open(CACHE_FOTOS);
  const guardadas: string[] = [];
  let hechas = 0;
  const cola = [...urls];
  await Promise.all(
    Array.from({ length: Math.min(SIMULTANEAS, cola.length) }, async () => {
      for (let url = cola.shift(); url !== undefined; url = cola.shift()) {
        if (await guardarFoto(cache, url)) guardadas.push(url);
        hechas += 1;
        alProgreso?.(hechas, urls.length);
      }
    }),
  );
  // Lo guardado antes para campo y que ya no hace falta (otro proyecto, fotos quitadas) se retira para no acumular.
  const vigentes = new Set(urls);
  await retirar((anterior?.urls ?? []).filter((url) => !vigentes.has(url)));
  await refrescarPagina();
  const estado: EstadoCampo = { proyectoId, guardadoEn: new Date().toISOString(), fichas, jornadas, fotos: guardadas.length, fotosTotal: urls.length, urls: guardadas };
  escribirCampo(estado);
  return { ...estado, fallidas: urls.length - guardadas.length };
}
