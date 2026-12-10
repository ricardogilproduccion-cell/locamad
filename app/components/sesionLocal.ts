import { CACHE_FOTOS } from "@/lib/cache-campo";
import { CACHE_SESION, CLAVE_CADUCIDAD, URL_MARCA_CADUCIDAD, type EstadoSesion } from "@/lib/sesion-local";

/** Lo lanzan las sincronizaciones cuando el servidor responde 401: hay que comprobar si la sesión sigue viva. */
export const EVENTO_SESION_RECHAZADA = "locamad:sesion-rechazada";
export const avisarSesionRechazada = () => window.dispatchEvent(new Event(EVENTO_SESION_RECHAZADA));

export function caducidadAnotada(): number | null {
  try {
    const valor = Number(window.localStorage.getItem(CLAVE_CADUCIDAD));
    return Number.isFinite(valor) && valor > 0 ? valor : null;
  } catch {
    return null;
  }
}

/** Anota hasta cuándo vale la copia local, para la app (localStorage) y para el service worker (Cache API). */
export async function anotarCaducidad(caduca: number) {
  try {
    window.localStorage.setItem(CLAVE_CADUCIDAD, String(caduca));
    if (typeof caches !== "undefined") await (await caches.open(CACHE_SESION)).put(URL_MARCA_CADUCIDAD, new Response(String(caduca)));
  } catch {
    // Sin almacenamiento: solo queda la comprobación con el servidor.
  }
}

/** Fotos guardadas en el dispositivo y marca de caducidad. */
export async function borrarCachesSensibles() {
  try {
    window.localStorage.removeItem(CLAVE_CADUCIDAD);
    if (typeof caches !== "undefined") await Promise.allSettled([caches.delete(CACHE_FOTOS), caches.delete(CACHE_SESION)]);
  } catch {
    // Sin almacenamiento: no hay nada que borrar.
  }
}

/** Pregunta al servidor sin prolongar la sesión; si sigue viva, corrige la marca con la hora del propio dispositivo. */
export async function consultarSesion(): Promise<EstadoSesion> {
  try {
    const respuesta = await fetch("/api/sesion", { cache: "no-store" });
    if (respuesta.status === 401) return "cerrada";
    if (!respuesta.ok) return "desconocida";
    const { caduca, ahora } = (await respuesta.json()) as { caduca?: unknown; ahora?: unknown };
    if (typeof caduca === "number" && typeof ahora === "number") await anotarCaducidad(Date.now() + (caduca - ahora));
    return "activa";
  } catch {
    return "desconocida";
  }
}
