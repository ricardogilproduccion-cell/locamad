/* global self */
/**
 * Service worker de LocaMAD (Workbox). Se empaqueta con esbuild y se le inyecta la lista de precaché en
 * scripts/generar-sw.mjs, que lo deja en public/sw.js durante `npm run build`.
 *
 *  - Estáticos de la app (JS, CSS, fuentes, iconos): precaché versionado.
 *  - Teselas del mapa y fotografías: CacheFirst, 30 días, para consultar lo ya visitado sin red.
 *  - Páginas: NetworkFirst (si no hay red, la última copia guardada) y página de respaldo.
 *  - autoUpdate: la nueva versión se activa sola (skipWaiting + clientsClaim).
 *  - Lo que NUNCA se guarda: respuestas de /api (datos de sesión, claves, sincronización), cabeceras de sesión ni cookies.
 *    Solo se cachean estáticos, teselas, fotos públicas y la última copia de las páginas. Las fotos que el usuario pide guardar
 *    para campo (app/components/cacheCampo.ts) van a la misma caché «locamad-fotos» que sirve la ruta de imágenes de abajo.
 */
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from "workbox-precaching";
import { registerRoute, setCatchHandler } from "workbox-routing";
import { NetworkFirst, Strategy } from "workbox-strategies";
import { ExpirationPlugin } from "workbox-expiration";
import { CacheableResponsePlugin } from "workbox-cacheable-response";
import { CACHE_SESION, URL_MARCA_CADUCIDAD, sesionVencida } from "../lib/sesion-local";

const TREINTA_DIAS = 30 * 24 * 60 * 60;

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

/**
 * CacheFirst que vuelve a pedir el recurso con CORS. Las <img> cruzadas sin `crossorigin` generan
 * respuestas opacas, que el navegador cuenta con un tamaño enorme en la cuota y no se pueden validar.
 * Pidiéndolas con CORS (los servidores de teselas y de Storage lo permiten) se guardan respuestas normales.
 * Si el servidor no admite CORS, la imagen se muestra igualmente pero no se guarda.
 */
class CacheFirstConCors extends Strategy {
  async _handle(request, handler) {
    const guardada = await handler.cacheMatch(request);
    if (guardada) return guardada;

    let respuesta;
    try {
      respuesta = await handler.fetch(new Request(request.url, { mode: "cors", credentials: "omit" }));
    } catch {
      return handler.fetch(request);
    }
    if (respuesta.ok) handler.waitUntil(handler.cachePut(request, respuesta.clone()));
    return respuesta;
  }
}

const SERVIDORES_TESELAS = /(^|\.)tile\.openstreetmap\.org$|^server\.arcgisonline\.com$/;
const soloOk = new CacheableResponsePlugin({ statuses: [200] });
// La copia se guarda tras una petición CORS (con cabecera Origin) y se recupera para una <img> sin ella:
// si el servidor responde `Vary: Origin`, sin esto nunca coincidirían.
const SIN_VARY = { ignoreVary: true };

// Teselas del mapa (OpenStreetMap y satélite de Esri)
registerRoute(
  ({ url }) => SERVIDORES_TESELAS.test(url.hostname),
  new CacheFirstConCors({
    cacheName: "locamad-teselas",
    matchOptions: SIN_VARY,
    plugins: [new ExpirationPlugin({ maxAgeSeconds: TREINTA_DIAS, maxEntries: 1500, purgeOnQuotaError: true }), soloOk],
  }),
);

// Fotografías de las localizaciones (Supabase Storage, Vercel Blob, URLs externas y /uploads propios)
registerRoute(
  ({ request, url }) =>
    request.destination === "image" &&
    !SERVIDORES_TESELAS.test(url.hostname) &&
    (url.origin !== self.location.origin || url.pathname.startsWith("/uploads/")),
  new CacheFirstConCors({
    cacheName: "locamad-fotos",
    matchOptions: SIN_VARY,
    plugins: [new ExpirationPlugin({ maxAgeSeconds: TREINTA_DIAS, maxEntries: 300, purgeOnQuotaError: true }), soloOk],
  }),
);

/** La app anota hasta cuándo vale la sesión: pasada esa hora, las copias de páginas con sesión ya no se sirven. */
const copiaVencida = async () => {
  const marca = await (await caches.open(CACHE_SESION)).match(URL_MARCA_CADUCIDAD);
  return marca ? sesionVencida(await marca.text(), Date.now()) : false;
};

// Páginas: con red, siempre la versión fresca; sin red (o con red muy lenta), la última guardada.
// No se guardan redirecciones: el navegador no las acepta como respuesta de una navegación.
registerRoute(
  ({ request, url }) => request.mode === "navigate" && url.origin === self.location.origin,
  new NetworkFirst({
    cacheName: "locamad-paginas",
    networkTimeoutSeconds: 4,
    plugins: [
      { cacheWillUpdate: async ({ response }) => (response && response.status === 200 && !response.redirected ? response : null) },
      {
        cachedResponseWillBeUsed: async ({ cachedResponse }) => {
          if (!cachedResponse || !(await copiaVencida())) return cachedResponse;
          await caches.delete("locamad-paginas");
          return null;
        },
      },
      new ExpirationPlugin({ maxEntries: 10, maxAgeSeconds: TREINTA_DIAS }),
    ],
  }),
);

// Sin red y sin copia de la página: pantalla de respaldo (precacheada).
setCatchHandler(async ({ request }) => {
  if (request.mode === "navigate") {
    const respaldo = await matchPrecache("/offline.html");
    if (respaldo) return respaldo;
  }
  return Response.error();
});
