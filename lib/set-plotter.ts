/** Planta técnica de set: marcadores colocados sobre satélite, mapa o foto de portada. */

export type TipoMarcador = "camara" | "generador" | "camiones" | "base" | "corte";
export type FondoPlanta = "satelite" | "mapa" | "foto";

export interface MarcadorSet {
  id: string;
  tipo: TipoMarcador;
  /** Posición como fracción (0-1) del ancho y del alto del lienzo. */
  x: number;
  y: number;
}

export interface PlantaSet {
  fondo: FondoPlanta;
  marcadores: MarcadorSet[];
}

export const PLANTA_VACIA: PlantaSet = { fondo: "satelite", marcadores: [] };

export const MAX_MARCADORES = 30;

export const TIPOS_MARCADOR: ReadonlyArray<{ id: TipoMarcador; etiqueta: string; color: string }> = [
  { id: "camara", etiqueta: "Cámara / Set principal", color: "#14362B" },
  { id: "generador", etiqueta: "Grupo electrógeno", color: "#C27A2C" },
  { id: "camiones", etiqueta: "Cabecera / Camión cámara y eléctricos", color: "#3D6F8A" },
  { id: "base", etiqueta: "Base / Catering / Vestuario", color: "#7A5C8F" },
  { id: "corte", etiqueta: "Corte de tráfico / Control de paso", color: "#B23A2B" },
];

/** Lienzo lógico: se escala con CSS, y las teselas se colocan en porcentajes. */
export const LIENZO = { ancho: 768, alto: 480 } as const;
export const ZOOM_PLANTA = 19;

const TIPOS = new Set<string>(TIPOS_MARCADOR.map((tipo) => tipo.id));
const FONDOS = new Set<string>(["satelite", "mapa", "foto"]);
const acotar = (valor: number) => Math.min(1, Math.max(0, valor));

/** Valida lo leído de localStorage o de una copia importada (puede venir con cualquier forma). */
export function leerPlanta(valor: unknown): PlantaSet {
  if (typeof valor !== "object" || valor === null) return PLANTA_VACIA;
  const bruto = valor as Record<string, unknown>;
  const fondo = typeof bruto.fondo === "string" && FONDOS.has(bruto.fondo) ? (bruto.fondo as FondoPlanta) : "satelite";
  const marcadores: MarcadorSet[] = [];
  if (Array.isArray(bruto.marcadores)) {
    for (const item of bruto.marcadores) {
      if (marcadores.length >= MAX_MARCADORES) break;
      if (typeof item !== "object" || item === null) continue;
      const m = item as Record<string, unknown>;
      if (typeof m.id !== "string" || typeof m.tipo !== "string" || !TIPOS.has(m.tipo)) continue;
      if (typeof m.x !== "number" || typeof m.y !== "number" || !Number.isFinite(m.x) || !Number.isFinite(m.y)) continue;
      marcadores.push({ id: m.id.slice(0, 40), tipo: m.tipo as TipoMarcador, x: acotar(m.x), y: acotar(m.y) });
    }
  }
  return { fondo, marcadores };
}

// ---------- Geometría de teselas (Web Mercator) ----------

const TAM_TESELA = 256;

function pixelMundo(latitud: number, longitud: number, zoom: number) {
  const n = 2 ** zoom * TAM_TESELA;
  const seno = Math.sin((latitud * Math.PI) / 180);
  return {
    x: ((longitud + 180) / 360) * n,
    y: (0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI)) * n,
  };
}

/** Metros por píxel de tesela a esa latitud y zoom. */
export const metrosPorPixel = (latitud: number, zoom: number) =>
  (156543.03392 * Math.cos((latitud * Math.PI) / 180)) / 2 ** zoom;

export type CapaBase = "satelite" | "mapa";

export function urlTesela(capa: CapaBase, zoom: number, x: number, y: number) {
  return capa === "satelite"
    ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${y}/${x}`
    : `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`;
}

export const ATRIBUCION: Record<CapaBase, string> = {
  satelite: "Imagery © Esri, Maxar, Earthstar Geographics",
  mapa: "© OpenStreetMap contributors",
};

export interface TeselaColocada {
  clave: string;
  url: string;
  /** Posición y tamaño como porcentaje del lienzo. */
  izquierda: number;
  arriba: number;
  ancho: number;
  alto: number;
}

/** Teselas necesarias para cubrir el lienzo centrado en la localización. */
export function mosaicoTeselas(latitud: number, longitud: number, capa: CapaBase, zoom = ZOOM_PLANTA): TeselaColocada[] {
  const centro = pixelMundo(latitud, longitud, zoom);
  const izquierda = centro.x - LIENZO.ancho / 2;
  const arriba = centro.y - LIENZO.alto / 2;
  const maximo = 2 ** zoom - 1;
  const teselas: TeselaColocada[] = [];
  for (let ty = Math.floor(arriba / TAM_TESELA); ty <= Math.floor((arriba + LIENZO.alto) / TAM_TESELA); ty += 1) {
    for (let tx = Math.floor(izquierda / TAM_TESELA); tx <= Math.floor((izquierda + LIENZO.ancho) / TAM_TESELA); tx += 1) {
      if (tx < 0 || ty < 0 || tx > maximo || ty > maximo) continue;
      teselas.push({
        clave: `${zoom}/${tx}/${ty}`,
        url: urlTesela(capa, zoom, tx, ty),
        izquierda: ((tx * TAM_TESELA - izquierda) / LIENZO.ancho) * 100,
        arriba: ((ty * TAM_TESELA - arriba) / LIENZO.alto) * 100,
        ancho: (TAM_TESELA / LIENZO.ancho) * 100,
        alto: (TAM_TESELA / LIENZO.alto) * 100,
      });
    }
  }
  return teselas;
}

/** Distancia en metros entre dos marcadores (solo con fondo cartográfico, que tiene escala real). */
export function distanciaMetros(a: { x: number; y: number }, b: { x: number; y: number }, latitud: number, zoom = ZOOM_PLANTA) {
  const dx = (a.x - b.x) * LIENZO.ancho;
  const dy = (a.y - b.y) * LIENZO.alto;
  return Math.hypot(dx, dy) * metrosPorPixel(latitud, zoom);
}

/** Longitud (en % del ancho del lienzo) de una barra de escala de `metros`. */
export const anchoEscalaPorcentaje = (metros: number, latitud: number, zoom = ZOOM_PLANTA) =>
  (metros / metrosPorPixel(latitud, zoom) / LIENZO.ancho) * 100;

export interface EnlaceGenerador {
  generador: MarcadorSet;
  set: MarcadorSet;
  metros: number;
}

/** Cada grupo electrógeno enlazado con el set principal más cercano. */
export function enlacesGenerador(planta: PlantaSet, latitud: number): EnlaceGenerador[] {
  const camaras = planta.marcadores.filter((m) => m.tipo === "camara");
  if (camaras.length === 0 || planta.fondo === "foto") return [];
  return planta.marcadores
    .filter((m) => m.tipo === "generador")
    .map((generador) => {
      let mejor = { set: camaras[0], metros: distanciaMetros(generador, camaras[0], latitud) };
      for (const camara of camaras.slice(1)) {
        const metros = distanciaMetros(generador, camara, latitud);
        if (metros < mejor.metros) mejor = { set: camara, metros };
      }
      return { generador, ...mejor };
    });
}

export const nuevoIdMarcador = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
