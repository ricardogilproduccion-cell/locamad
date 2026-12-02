// Mapa de situación estático: un mosaico de teselas de OpenStreetMap centrado en la localización, sin librerías
// ni claves. Lógica pura (proyección Web Mercator), válida para pintar en pantalla y en el PDF del dossier.

export const TAM_TESELA = 256;
export const ZOOM_SITUACION = 15;
const LAT_MAXIMA = 85.0511;

export interface PuntoMapa {
  latitud: number;
  longitud: number;
}

/** Posición del punto en píxeles del mapa del mundo a ese zoom. */
export function pixelDelMundo({ latitud, longitud }: PuntoMapa, zoom: number) {
  const lat = Math.max(-LAT_MAXIMA, Math.min(LAT_MAXIMA, latitud));
  const escala = TAM_TESELA * 2 ** zoom;
  const seno = Math.sin((lat * Math.PI) / 180);
  return { x: ((longitud + 180) / 360) * escala, y: (0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI)) * escala };
}

export interface TeselaMapa {
  x: number;
  y: number;
  z: number;
  /** Desplazamiento de la esquina de la tesela respecto al centro del mapa (px). */
  dx: number;
  dy: number;
  url: string;
}

export const urlTesela = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

/** Las teselas que cubren un rectángulo de `ancho` x `alto` px centrado en el punto. */
export function teselasDeSituacion(punto: PuntoMapa, ancho: number, alto: number, zoom = ZOOM_SITUACION): TeselaMapa[] {
  if (!Number.isFinite(punto.latitud) || !Number.isFinite(punto.longitud)) return [];
  const centro = pixelDelMundo(punto, zoom);
  const lado = 2 ** zoom;
  const desde = (valor: number) => Math.floor(valor / TAM_TESELA);
  const teselas: TeselaMapa[] = [];
  for (let ty = desde(centro.y - alto / 2); ty <= desde(centro.y + alto / 2); ty += 1) {
    if (ty < 0 || ty >= lado) continue;
    for (let tx = desde(centro.x - ancho / 2); tx <= desde(centro.x + ancho / 2); tx += 1) {
      const x = ((tx % lado) + lado) % lado;
      teselas.push({ x, y: ty, z: zoom, dx: tx * TAM_TESELA - centro.x, dy: ty * TAM_TESELA - centro.y, url: urlTesela(zoom, x, ty) });
    }
  }
  return teselas;
}

/** Metros que mide un píxel a esa latitud y zoom. */
export const metrosPorPixel = (latitud: number, zoom = ZOOM_SITUACION) => (156543.03392 * Math.cos((latitud * Math.PI) / 180)) / 2 ** zoom;

/** Longitud redonda para la barra de escala (100, 200, 500 m, 1 km…) que cabe en `maximoPx`. */
export function barraDeEscala(latitud: number, maximoPx: number, zoom = ZOOM_SITUACION) {
  const porPixel = metrosPorPixel(latitud, zoom);
  const maximoM = maximoPx * porPixel;
  const redondos = [50, 100, 200, 250, 500, 1000, 2000];
  const metros = [...redondos].reverse().find((valor) => valor <= maximoM) ?? redondos[0];
  return { metros, px: metros / porPixel, etiqueta: metros >= 1000 ? `${metros / 1000} km` : `${metros} m` };
}
