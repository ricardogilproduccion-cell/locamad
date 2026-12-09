// Asistente de Scouting Express en campo: comprobación de proximidad (ZBEDEP y base de producción) a partir del GPS del móvil y
// selectores de un toque (tipo de espacio, adecuación de época, acceso logístico) que se traducen en datos de la ficha. Lógica pura.
//
// INTERNO: la adecuación de época se guarda en gestion.anacronismos y el acceso en gestion.camionesOk / cargaDescarga, ninguna de
// ellas en la lista blanca de privacidad. La captura rápida solo la usa el equipo de gestión.
import { ANILLO_M30, PERIMETRO_ZBEDEP_CENTRO } from "./capas-madrid";
import { PLAZA_ELIPTICA, RADIO_PLAZA_ELIPTICA_M, distanciaMetros, evaluarNormativaMadrid, puntoEnPoligono } from "./madridNormativa";
import { cambiarNivel, leerRadar, type NivelAdecuacion, type RadarEpoca } from "./epoca-anacronismos";
import { formatoDistancia } from "./captura-campo";
import { territorioDe } from "./territorio";

export interface PuntoCampo {
  latitud: number;
  longitud: number;
}

const valido = (p: PuntoCampo | null | undefined): p is PuntoCampo => Boolean(p) && Number.isFinite(p?.latitud) && Number.isFinite(p?.longitud);

/** Distancia (m) de un punto a un segmento, en un plano local (suficiente a escala de ciudad). */
function distanciaASegmentoM(p: PuntoCampo, a: readonly [number, number], b: readonly [number, number]): number {
  const k = Math.cos((p.latitud * Math.PI) / 180);
  const x = (lng: number) => (lng - p.longitud) * 111320 * k;
  const y = (lat: number) => (lat - p.latitud) * 110540;
  const [ax, ay, bx, by] = [x(a[1]), y(a[0]), x(b[1]), y(b[0])];
  const dx = bx - ax;
  const dy = by - ay;
  const largo2 = dx * dx + dy * dy;
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Distancia (m) al perímetro aproximado de la ZBEDEP Distrito Centro; 0 si el punto está dentro. */
export function distanciaZbedepCentroM(p: PuntoCampo): number {
  if (puntoEnPoligono(p.latitud, p.longitud, PERIMETRO_ZBEDEP_CENTRO)) return 0;
  let menor = Infinity;
  for (let i = 0, j = PERIMETRO_ZBEDEP_CENTRO.length - 1; i < PERIMETRO_ZBEDEP_CENTRO.length; j = i, i += 1) {
    menor = Math.min(menor, distanciaASegmentoM(p, PERIMETRO_ZBEDEP_CENTRO[i], PERIMETRO_ZBEDEP_CENTRO[j]));
  }
  return menor;
}

/** Distancia (m) a la ZBEDEP Plaza Elíptica (radio de ~600 m); 0 si está dentro. */
export const distanciaZbedepEliptica = (p: PuntoCampo): number => Math.max(0, distanciaMetros(p.latitud, p.longitud, PLAZA_ELIPTICA.latitud, PLAZA_ELIPTICA.longitud) - RADIO_PLAZA_ELIPTICA_M);

/** Hasta qué distancia de una zona se avisa de que el punto queda «junto a» ella. */
export const UMBRAL_PROXIMIDAD_ZBEDEP_M = 400;
/** Radio en el que se considera que hay una base de producción «a mano». */
export const RADIO_BASE_CERCANA_M = 1500;

export interface ProximidadZbedep {
  /** El punto está dentro de alguna ZBEDEP (aproximada). */
  dentro: boolean;
  /** Zona más cercana y distancia en metros (0 si está dentro); null fuera del entorno de Madrid. */
  zona: "ZBEDEP Distrito Centro" | "ZBEDEP Plaza Elíptica" | null;
  metros: number | null;
  /** Junto a una ZBEDEP (sin estar dentro): conviene mirar el itinerario de acceso. */
  cerca: boolean;
  texto: string;
}

/** Proximidad a las ZBEDEP de Madrid. Fuera de la capital no hay zona: el texto lo dice. */
export function proximidadZbedep(punto: PuntoCampo | null | undefined, distrito = "", direccion = ""): ProximidadZbedep {
  if (!valido(punto)) return { dentro: false, zona: null, metros: null, cerca: false, texto: "Sin posición: no se puede comprobar la ZBEDEP." };
  const normativa = evaluarNormativaMadrid(punto.latitud, punto.longitud, distrito, direccion);
  if (normativa.enZbedep) {
    const zona = normativa.enZbedepCentro ? "ZBEDEP Distrito Centro" : "ZBEDEP Plaza Elíptica";
    return { dentro: true, zona, metros: 0, cerca: false, texto: `Dentro de la ${zona}: gestionar el acceso de los vehículos.` };
  }
  const centro = distanciaZbedepCentroM(punto);
  const eliptica = distanciaZbedepEliptica(punto);
  const [zona, metros] = centro <= eliptica ? (["ZBEDEP Distrito Centro", centro] as const) : (["ZBEDEP Plaza Elíptica", eliptica] as const);
  // Más allá de ~15 km no es Madrid: no se enseña una distancia sin sentido.
  if (metros > 15000) return { dentro: false, zona: null, metros: null, cerca: false, texto: "Fuera del entorno de las ZBEDEP de Madrid." };
  const cerca = metros <= UMBRAL_PROXIMIDAD_ZBEDEP_M;
  return { dentro: false, zona, metros, cerca, texto: cerca ? `A ${formatoDistancia(metros)} de la ${zona}: revisar el itinerario de acceso.` : `A ${formatoDistancia(metros)} de la ${zona}.` };
}

export interface BaseCandidata {
  id: string;
  nombre: string;
  latitud: number;
  longitud: number;
  sinUbicar?: boolean;
}

export interface ProximidadBase {
  base: BaseCandidata | null;
  metros: number | null;
  /** Dentro del radio de una base «a mano». */
  cerca: boolean;
  texto: string;
}

/** Base de producción más cercana al punto (entre las localizaciones marcadas como base). */
export function proximidadBase(punto: PuntoCampo | null | undefined, bases: readonly BaseCandidata[]): ProximidadBase {
  if (!valido(punto)) return { base: null, metros: null, cerca: false, texto: "Sin posición: no se puede medir hasta la base." };
  let mejor: BaseCandidata | null = null;
  let menor = Infinity;
  for (const base of bases) {
    if (base.sinUbicar || !Number.isFinite(base.latitud) || !Number.isFinite(base.longitud)) continue;
    const metros = distanciaMetros(punto.latitud, punto.longitud, base.latitud, base.longitud);
    if (metros < menor) {
      menor = metros;
      mejor = base;
    }
  }
  if (!mejor) return { base: null, metros: null, cerca: false, texto: "No hay bases de producción con ubicación en el catálogo." };
  const cerca = menor <= RADIO_BASE_CERCANA_M;
  return { base: mejor, metros: menor, cerca, texto: `Base más cercana: ${mejor.nombre}, a ${formatoDistancia(menor)}${cerca ? "" : " (lejos para una base a mano)"}.` };
}

/** Comunidad autónoma deducida del punto GPS y del municipio detectado; "" si no se reconoce. */
export function comunidadDe(punto: PuntoCampo | null | undefined, municipio = "", direccion = ""): string {
  const territorio = territorioDe({ municipio, direccion, latitud: valido(punto) ? punto.latitud : null, longitud: valido(punto) ? punto.longitud : null });
  return territorio ? territorio.comunidad.nombre : "";
}

/** Dentro de la M-30 (zona SER): útil como pista logística en la captura. */
export const dentroDeM30 = (punto: PuntoCampo | null | undefined): boolean => valido(punto) && puntoEnPoligono(punto.latitud, punto.longitud, ANILLO_M30);

// ---------------------------------------------------------------- Selectores de un toque
export type AccesoLogistico = "facil" | "justo" | "dificil";

export const OPCIONES_ACCESO: ReadonlyArray<{ id: AccesoLogistico; etiqueta: string; nota: string }> = [
  { id: "facil", etiqueta: "Acceso fácil", nota: "Acceso de camiones fácil" },
  { id: "justo", etiqueta: "Acceso justo", nota: "Acceso de camiones justo: confirmar giros y gálibo" },
  { id: "dificil", etiqueta: "Acceso difícil", nota: "Acceso de camiones difícil" },
];

export const OPCIONES_EPOCA_RAPIDA: ReadonlyArray<{ id: NivelAdecuacion; etiqueta: string }> = [
  { id: "adecuada", etiqueta: "Época limpia" },
  { id: "intervencion", etiqueta: "Requiere arte" },
  { id: "anacronismos", etiqueta: "Anacronismos" },
];

/** Selecciones de un toque hechas en la calle; todas opcionales y desmarcables. */
export interface SeleccionRapida {
  epoca: NivelAdecuacion | "";
  acceso: AccesoLogistico | "";
}

export const SELECCION_RAPIDA_VACIA: SeleccionRapida = { epoca: "", acceso: "" };

/** Vuelve a tocar la opción activa: la desmarca. */
export const alternarSeleccion = <K extends keyof SeleccionRapida>(actual: SeleccionRapida, campo: K, valor: SeleccionRapida[K]): SeleccionRapida => ({
  ...actual,
  [campo]: actual[campo] === valor ? "" : valor,
});

/** Datos de la ficha que producen las selecciones rápidas (solo los que se han tocado). */
export function gestionDeSeleccionRapida(seleccion: SeleccionRapida): { anacronismos?: RadarEpoca; camionesOk?: boolean; accesoNota?: string } {
  const salida: { anacronismos?: RadarEpoca; camionesOk?: boolean; accesoNota?: string } = {};
  if (seleccion.epoca) salida.anacronismos = cambiarNivel(leerRadar(undefined), seleccion.epoca);
  if (seleccion.acceso) {
    // «Justo» no es ni sí ni no: solo deja la nota para que producción lo confirme.
    if (seleccion.acceso !== "justo") salida.camionesOk = seleccion.acceso === "facil";
    salida.accesoNota = OPCIONES_ACCESO.find((o) => o.id === seleccion.acceso)?.nota;
  }
  return salida;
}
