// Ámbito territorial de LocaMAD: comunidades autónomas, provincias e islas, encuadre del mapa y resolución del territorio de
// una localización. Lógica pura (sin red ni base de datos), con pruebas.
//
// El territorio NO se guarda: se deriva de las coordenadas de la ficha (y, si faltan, del nombre del municipio). Así nunca puede
// contradecir al mapa y no hace falta tocar la base de datos ni las políticas RLS de Supabase.
//
// Qué es de Madrid y qué no: ZBEDEP, ZBE, SER, M-30, tasas y plazos del Ayuntamiento de Madrid solo existen en Madrid capital
// (y los plazos del semáforo, en la Comunidad de Madrid). `esMadridCapital` y `esComunidadDeMadrid` son la única puerta.

export type ComunidadId = "madrid" | "castilla-y-leon" | "castilla-la-mancha" | "canarias" | "pais-vasco";

export interface UnidadTerritorial {
  id: string;
  nombre: string;
  comunidad: ComunidadId;
  tipo: "provincia" | "isla";
  /** Provincia a la que pertenece una isla (Canarias). */
  provincia?: string;
  /** Centro y zoom del Mapa Pro al elegirla. */
  centro: readonly [number, number];
  zoom: number;
}

export interface Comunidad {
  id: ComunidadId;
  nombre: string;
  corto: string;
  centro: readonly [number, number];
  zoom: number;
  /** Rectángulo (oeste,norte,este,sur) para acotar la búsqueda en internet. */
  viewbox: string;
}

export const COMUNIDADES_TERRITORIO: readonly Comunidad[] = [
  { id: "madrid", nombre: "Comunidad de Madrid", corto: "Madrid", centro: [40.4168, -3.7038], zoom: 9.5, viewbox: "-4.58,41.17,-3.05,39.88" },
  { id: "castilla-y-leon", nombre: "Castilla y León", corto: "Castilla y León", centro: [41.65, -4.75], zoom: 7, viewbox: "-7.0,43.2,-1.7,40.0" },
  { id: "castilla-la-mancha", nombre: "Castilla-La Mancha", corto: "Castilla-La Mancha", centro: [39.55, -3.0], zoom: 7, viewbox: "-5.4,41.4,-0.9,38.0" },
  { id: "canarias", nombre: "Canarias", corto: "Canarias", centro: [28.3, -15.9], zoom: 7, viewbox: "-18.3,29.5,-13.2,27.5" },
  { id: "pais-vasco", nombre: "País Vasco", corto: "País Vasco", centro: [43.0, -2.6], zoom: 9, viewbox: "-3.5,43.5,-1.7,42.4" },
];

const u = (id: string, nombre: string, comunidad: ComunidadId, tipo: "provincia" | "isla", centro: readonly [number, number], zoom: number, provincia?: string): UnidadTerritorial => ({ id, nombre, comunidad, tipo, centro, zoom, ...(provincia ? { provincia } : {}) });

export const UNIDADES: readonly UnidadTerritorial[] = [
  u("madrid", "Madrid", "madrid", "provincia", [40.4168, -3.7038], 9.5),
  u("avila", "Ávila", "castilla-y-leon", "provincia", [40.6, -5.0], 8.5),
  u("burgos", "Burgos", "castilla-y-leon", "provincia", [42.3, -3.7], 8.5),
  u("leon", "León", "castilla-y-leon", "provincia", [42.6, -5.9], 8.5),
  u("palencia", "Palencia", "castilla-y-leon", "provincia", [42.4, -4.5], 8.5),
  u("salamanca", "Salamanca", "castilla-y-leon", "provincia", [40.85, -5.9], 8.5),
  u("segovia", "Segovia", "castilla-y-leon", "provincia", [41.1, -4.0], 9),
  u("soria", "Soria", "castilla-y-leon", "provincia", [41.65, -2.6], 8.5),
  u("valladolid", "Valladolid", "castilla-y-leon", "provincia", [41.6, -4.7], 9),
  u("zamora", "Zamora", "castilla-y-leon", "provincia", [41.6, -6.0], 8.5),
  u("albacete", "Albacete", "castilla-la-mancha", "provincia", [38.9, -1.9], 8.5),
  u("ciudad-real", "Ciudad Real", "castilla-la-mancha", "provincia", [38.95, -3.9], 8.5),
  u("cuenca", "Cuenca", "castilla-la-mancha", "provincia", [40.1, -2.2], 8.5),
  u("guadalajara", "Guadalajara", "castilla-la-mancha", "provincia", [40.85, -2.7], 8.5),
  u("toledo", "Toledo", "castilla-la-mancha", "provincia", [39.8, -4.1], 8.5),
  u("gran-canaria", "Gran Canaria", "canarias", "isla", [27.96, -15.6], 10, "Las Palmas"),
  u("lanzarote", "Lanzarote", "canarias", "isla", [29.03, -13.63], 10, "Las Palmas"),
  u("fuerteventura", "Fuerteventura", "canarias", "isla", [28.35, -14.0], 9, "Las Palmas"),
  u("tenerife", "Tenerife", "canarias", "isla", [28.29, -16.55], 10, "Santa Cruz de Tenerife"),
  u("la-palma", "La Palma", "canarias", "isla", [28.68, -17.85], 10.5, "Santa Cruz de Tenerife"),
  u("la-gomera", "La Gomera", "canarias", "isla", [28.1, -17.2], 11, "Santa Cruz de Tenerife"),
  u("el-hierro", "El Hierro", "canarias", "isla", [27.75, -18.0], 11, "Santa Cruz de Tenerife"),
  u("alava", "Álava / Araba", "pais-vasco", "provincia", [42.85, -2.7], 9.5),
  u("bizkaia", "Bizkaia", "pais-vasco", "provincia", [43.27, -2.93], 10),
  u("gipuzkoa", "Gipuzkoa", "pais-vasco", "provincia", [43.2, -2.1], 10),
];

export const comunidadPorId = (id: string) => COMUNIDADES_TERRITORIO.find((c) => c.id === id) ?? null;
export const unidadPorId = (id: string) => UNIDADES.find((unidad) => unidad.id === id) ?? null;
export const unidadesDe = (comunidad: string) => UNIDADES.filter((unidad) => unidad.comunidad === comunidad);

/** Etiqueta de «provincia / isla» según la comunidad: Canarias se elige por islas. */
export const ETIQUETA_UNIDAD: Record<ComunidadId, string> = {
  madrid: "Provincia",
  "castilla-y-leon": "Provincia",
  "castilla-la-mancha": "Provincia",
  canarias: "Isla",
  "pais-vasco": "Territorio histórico",
};

/** Saltos rápidos de Canarias (islas principales) para el Mapa Pro. */
export const SALTOS_CANARIAS: readonly UnidadTerritorial[] = UNIDADES.filter((unidad) => unidad.comunidad === "canarias");

// ---------- Nombres ----------

/** Minúsculas, sin acentos ni signos, con espacios simples. */
export function normalizarTerritorio(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// ---------- Localidades de referencia ----------
// [nombre, unidad, latitud, longitud]. Sirven para asignar un punto a su provincia/isla por la localidad más cercana y para
// reconocer el municipio escrito en la ficha. Son aproximadas (centro urbano): bastan para clasificar, no para medir.
type Ref = readonly [string, string, number, number];

const REFERENCIAS: readonly Ref[] = [
  // Comunidad de Madrid
  ["Madrid", "madrid", 40.4168, -3.7038], ["Alcalá de Henares", "madrid", 40.4818, -3.3643], ["Alcobendas", "madrid", 40.5475, -3.6419],
  ["Alcorcón", "madrid", 40.3458, -3.8249], ["Aranjuez", "madrid", 40.031, -3.602], ["Boadilla del Monte", "madrid", 40.4053, -3.8777],
  ["Chinchón", "madrid", 40.1417, -3.4231], ["Colmenar Viejo", "madrid", 40.659, -3.765], ["Coslada", "madrid", 40.4238, -3.5613],
  ["El Escorial", "madrid", 40.5836, -4.1281], ["Fuenlabrada", "madrid", 40.2842, -3.7942], ["Getafe", "madrid", 40.3083, -3.7329],
  ["Las Rozas de Madrid", "madrid", 40.4929, -3.8738], ["Leganés", "madrid", 40.3281, -3.7635], ["Majadahonda", "madrid", 40.4736, -3.8721],
  ["Manzanares el Real", "madrid", 40.7294, -3.8611], ["Móstoles", "madrid", 40.3223, -3.865], ["Navalcarnero", "madrid", 40.2891, -4.015],
  ["Parla", "madrid", 40.236, -3.7676], ["Patones", "madrid", 40.8003, -3.4469], ["Pinto", "madrid", 40.241, -3.699],
  ["Pozuelo de Alarcón", "madrid", 40.435, -3.813], ["Rascafría", "madrid", 40.9133, -3.8767], ["Rivas-Vaciamadrid", "madrid", 40.326, -3.518],
  ["San Lorenzo de El Escorial", "madrid", 40.5895, -4.1473], ["San Sebastián de los Reyes", "madrid", 40.5496, -3.627],
  ["Torrejón de Ardoz", "madrid", 40.4553, -3.4787], ["Tres Cantos", "madrid", 40.6, -3.707], ["Valdemoro", "madrid", 40.1906, -3.6786],
  ["Villaviciosa de Odón", "madrid", 40.3578, -3.9005], ["Torrelodones", "madrid", 40.5766, -3.9266], ["Collado Villalba", "madrid", 40.635, -4.0053],
  ["Guadarrama", "madrid", 40.6731, -4.0885], ["Navacerrada", "madrid", 40.728, -4.009], ["Buitrago del Lozoya", "madrid", 40.993, -3.634],
  ["San Fernando de Henares", "madrid", 40.4244, -3.532], ["Arganda del Rey", "madrid", 40.3007, -3.4378], ["Valdemorillo", "madrid", 40.506, -4.068],
  ["Robledo de Chavela", "madrid", 40.513, -4.246], ["Cercedilla", "madrid", 40.74, -4.06], ["Villa del Prado", "madrid", 40.2527, -4.2989],
  ["Morata de Tajuña", "madrid", 40.232, -3.451], ["Miraflores de la Sierra", "madrid", 40.811, -3.774],
  // Castilla y León
  ["Ávila", "avila", 40.6565, -4.7], ["Arévalo", "avila", 41.061, -4.716], ["El Barco de Ávila", "avila", 40.3558, -5.52], ["Arenas de San Pedro", "avila", 40.2, -5.083],
  ["Burgos", "burgos", 42.3439, -3.6969], ["Aranda de Duero", "burgos", 41.6704, -3.6892], ["Miranda de Ebro", "burgos", 42.686, -2.9475],
  ["Lerma", "burgos", 42.02, -3.758], ["Santo Domingo de Silos", "burgos", 41.96, -3.417], ["Frías", "burgos", 42.8, -3.5],
  ["León", "leon", 42.5987, -5.5671], ["Ponferrada", "leon", 42.546, -6.5906], ["Astorga", "leon", 42.458, -6.056], ["Villafranca del Bierzo", "leon", 42.605, -6.81],
  ["Palencia", "palencia", 42.0096, -4.5288], ["Aguilar de Campoo", "palencia", 42.79, -4.257], ["Guardo", "palencia", 42.79, -4.845],
  ["Salamanca", "salamanca", 40.9701, -5.6635], ["Ciudad Rodrigo", "salamanca", 40.5993, -6.533], ["Béjar", "salamanca", 40.388, -5.764], ["Candelario", "salamanca", 40.36, -5.75],
  ["Segovia", "segovia", 40.9429, -4.1088], ["La Granja de San Ildefonso", "segovia", 40.896, -4.01], ["Cuéllar", "segovia", 41.401, -4.315],
  ["Riaza", "segovia", 41.282, -3.477], ["Sepúlveda", "segovia", 41.299, -3.751],
  ["Soria", "soria", 41.764, -2.4688], ["Almazán", "soria", 41.487, -2.534], ["El Burgo de Osma", "soria", 41.587, -3.069],
  ["Valladolid", "valladolid", 41.6523, -4.7245], ["Medina del Campo", "valladolid", 41.3135, -4.9144], ["Tordesillas", "valladolid", 41.503, -5.001], ["Medina de Rioseco", "valladolid", 41.883, -5.04],
  ["Zamora", "zamora", 41.5033, -5.7446], ["Benavente", "zamora", 42.003, -5.6773],
  // Castilla-La Mancha
  ["Toledo", "toledo", 39.8628, -4.0273], ["Talavera de la Reina", "toledo", 39.9635, -4.8308], ["Illescas", "toledo", 40.119, -3.842], ["Seseña", "toledo", 40.107, -3.698],
  ["Consuegra", "toledo", 39.461, -3.605], ["Orgaz", "toledo", 39.652, -3.882], ["Esquivias", "toledo", 40.052, -3.744],
  ["Cuenca", "cuenca", 40.0704, -2.1374], ["Tarancón", "cuenca", 40.01, -3.002], ["San Clemente", "cuenca", 39.4, -2.426], ["Alarcón", "cuenca", 39.547, -2.091],
  ["Guadalajara", "guadalajara", 40.6329, -3.1669], ["Sigüenza", "guadalajara", 41.069, -2.64], ["Molina de Aragón", "guadalajara", 40.844, -1.887], ["Pastrana", "guadalajara", 40.413, -2.919],
  ["Albacete", "albacete", 38.9943, -1.8585], ["Hellín", "albacete", 38.51, -1.704], ["Almansa", "albacete", 38.869, -1.097], ["Alcaraz", "albacete", 38.669, -2.488],
  ["Ciudad Real", "ciudad-real", 38.9863, -3.9291], ["Puertollano", "ciudad-real", 38.687, -4.107], ["Alcázar de San Juan", "ciudad-real", 39.391, -3.209],
  ["Almagro", "ciudad-real", 38.887, -3.711], ["Valdepeñas", "ciudad-real", 38.762, -3.385], ["Almadén", "ciudad-real", 38.776, -4.839],
  ["Campo de Criptana", "ciudad-real", 39.403, -3.125], ["Tomelloso", "ciudad-real", 39.158, -3.025],
  // País Vasco
  ["Bilbao", "bizkaia", 43.263, -2.935], ["Barakaldo", "bizkaia", 43.297, -2.989], ["Getxo", "bizkaia", 43.357, -3.011], ["Gernika", "bizkaia", 43.317, -2.68],
  ["Durango", "bizkaia", 43.168, -2.633], ["Bermeo", "bizkaia", 43.421, -2.722],
  ["San Sebastián", "gipuzkoa", 43.3183, -1.9812], ["Irun", "gipuzkoa", 43.339, -1.789], ["Hondarribia", "gipuzkoa", 43.365, -1.794], ["Zarautz", "gipuzkoa", 43.284, -2.172],
  ["Tolosa", "gipuzkoa", 43.135, -2.075], ["Eibar", "gipuzkoa", 43.184, -2.472], ["Oñati", "gipuzkoa", 42.903, -2.413], ["Mondragón", "gipuzkoa", 43.065, -2.489], ["Getaria", "gipuzkoa", 43.303, -2.203],
  ["Vitoria-Gasteiz", "alava", 42.8467, -2.6716], ["Laguardia", "alava", 42.551, -2.585], ["Llodio", "alava", 43.143, -2.964], ["Salvatierra", "alava", 42.859, -2.3], ["Amurrio", "alava", 43.053, -3.0],
  // Canarias
  ["Las Palmas de Gran Canaria", "gran-canaria", 28.1235, -15.4363], ["Telde", "gran-canaria", 27.992, -15.419], ["Maspalomas", "gran-canaria", 27.76, -15.586], ["Agaete", "gran-canaria", 28.1, -15.701],
  ["Santa Cruz de Tenerife", "tenerife", 28.4636, -16.2518], ["San Cristóbal de La Laguna", "tenerife", 28.4874, -16.3159], ["Adeje", "tenerife", 28.1227, -16.726],
  ["Puerto de la Cruz", "tenerife", 28.414, -16.545], ["Granadilla de Abona", "tenerife", 28.12, -16.576], ["Los Realejos", "tenerife", 28.38, -16.58],
  ["Arrecife", "lanzarote", 28.963, -13.5477], ["Teguise", "lanzarote", 29.06, -13.564], ["Yaiza", "lanzarote", 28.95, -13.766], ["Haría", "lanzarote", 29.139, -13.503],
  ["Puerto del Rosario", "fuerteventura", 28.5004, -13.8627], ["La Oliva", "fuerteventura", 28.61, -13.93], ["Corralejo", "fuerteventura", 28.729, -13.866], ["Pájara", "fuerteventura", 28.351, -14.108],
  ["Morro Jable", "fuerteventura", 28.05, -14.35], ["Antigua", "fuerteventura", 28.417, -14.013],
  ["Santa Cruz de La Palma", "la-palma", 28.6835, -17.7642], ["Los Llanos de Aridane", "la-palma", 28.658, -17.917],
  ["San Sebastián de La Gomera", "la-gomera", 28.0916, -17.1133], ["Valle Gran Rey", "la-gomera", 28.11, -17.338],
  ["Valverde", "el-hierro", 27.8063, -17.9158], ["La Restinga", "el-hierro", 27.644, -17.981],
];

/** Otros nombres con los que aparece un municipio o una unidad en una ficha. */
const ALIAS: Record<string, string> = {
  "madrid capital": "Madrid", "ciudad de madrid": "Madrid", "las rozas": "Las Rozas de Madrid", pozuelo: "Pozuelo de Alarcón",
  "rivas vaciamadrid": "Rivas-Vaciamadrid", rivas: "Rivas-Vaciamadrid", sanse: "San Sebastián de los Reyes", escorial: "El Escorial",
  "san lorenzo del escorial": "San Lorenzo de El Escorial", donostia: "San Sebastián", "donostia san sebastian": "San Sebastián",
  gasteiz: "Vitoria-Gasteiz", vitoria: "Vitoria-Gasteiz", "las palmas": "Las Palmas de Gran Canaria", "las palmas de gc": "Las Palmas de Gran Canaria",
  "santa cruz": "Santa Cruz de Tenerife", "la laguna": "San Cristóbal de La Laguna", "san sebastian de la gomera": "San Sebastián de La Gomera",
  "mondragon arrasate": "Mondragón", arrasate: "Mondragón", "vitoria gasteiz": "Vitoria-Gasteiz",
};

const REF_POR_NOMBRE = new Map<string, Ref>();
for (const ref of REFERENCIAS) REF_POR_NOMBRE.set(normalizarTerritorio(ref[0]), ref);
for (const [alias, nombre] of Object.entries(ALIAS)) {
  const ref = REF_POR_NOMBRE.get(normalizarTerritorio(nombre));
  if (ref) REF_POR_NOMBRE.set(normalizarTerritorio(alias), ref);
}
// Nombres de provincia o isla escritos tal cual («Tenerife», «Álava»): sin localidad exacta, valen para la unidad.
const UNIDAD_POR_NOMBRE = new Map<string, UnidadTerritorial>();
for (const unidad of UNIDADES) UNIDAD_POR_NOMBRE.set(normalizarTerritorio(unidad.nombre), unidad);
for (const [alias, id] of [["alava", "alava"], ["araba", "alava"], ["vizcaya", "bizkaia"], ["guipuzcoa", "gipuzkoa"], ["la palma isla", "la-palma"]] as const) {
  const unidad = unidadPorId(id);
  if (unidad) UNIDAD_POR_NOMBRE.set(alias, unidad);
}

// ---------- Resolución ----------

export interface Territorio {
  comunidad: Comunidad;
  unidad: UnidadTerritorial;
  /** De dónde sale: coordenadas de la ficha, nombre del municipio, o texto de la dirección. */
  origen: "coordenadas" | "municipio" | "direccion";
}

export interface DatosTerritorio {
  municipio?: string | null;
  direccion?: string | null;
  latitud?: number | null;
  longitud?: number | null;
}

/** Distancia máxima a una localidad de referencia para dar por buena la asignación por coordenadas. */
const RADIO_MAX_KM = 70;
const RADIO_ISLAS_KM = 45;

function distanciaKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

const conUnidad = (unidad: UnidadTerritorial | null, origen: Territorio["origen"]): Territorio | null => {
  if (!unidad) return null;
  const comunidad = comunidadPorId(unidad.comunidad);
  return comunidad ? { comunidad, unidad, origen } : null;
};

/** Provincia o isla por la localidad de referencia más cercana (solo si hay una a distancia razonable). */
export function unidadPorCoordenadas(latitud: number, longitud: number): UnidadTerritorial | null {
  if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || Math.abs(latitud) > 90 || Math.abs(longitud) > 180) return null;
  let mejor: { ref: Ref; km: number } | null = null;
  for (const ref of REFERENCIAS) {
    const km = distanciaKm(latitud, longitud, ref[2], ref[3]);
    if (!mejor || km < mejor.km) mejor = { ref, km };
  }
  if (!mejor) return null;
  const unidad = unidadPorId(mejor.ref[1]);
  if (!unidad) return null;
  return mejor.km <= (unidad.tipo === "isla" ? RADIO_ISLAS_KM : RADIO_MAX_KM) ? unidad : null;
}

const trozos = (texto: string | null | undefined) => (texto ?? "").split(/[,/;()]/).map((parte) => parte.trim()).filter(Boolean);

/**
 * Territorio de una localización. Primero las coordenadas (el mapa manda); si no hay localidad cerca, el municipio escrito y,
 * por último, los trozos de la dirección. null = fuera de las cinco comunidades o sin datos.
 */
export function territorioDe(datos: DatosTerritorio): Territorio | null {
  const { latitud, longitud } = datos;
  if (typeof latitud === "number" && typeof longitud === "number") {
    const porCoordenadas = conUnidad(unidadPorCoordenadas(latitud, longitud), "coordenadas");
    if (porCoordenadas) return porCoordenadas;
  }
  const buscar = (lista: string[], origen: Territorio["origen"]): Territorio | null => {
    for (const trozo of lista) {
      const clave = normalizarTerritorio(trozo);
      const ref = REF_POR_NOMBRE.get(clave);
      if (ref) return conUnidad(unidadPorId(ref[1]), origen);
      const unidad = UNIDAD_POR_NOMBRE.get(clave);
      if (unidad) return conUnidad(unidad, origen);
    }
    return null;
  };
  return buscar(trozos(datos.municipio), "municipio") ?? buscar(trozos(datos.direccion), "direccion");
}

/** ¿El municipio de la ficha es la capital? Vacío cuenta como Madrid (compatibilidad), salvo que el mapa diga otra cosa. */
export function esMadridCapital(datos: DatosTerritorio): boolean {
  const municipio = normalizarTerritorio(datos.municipio ?? "");
  const territorio = territorioDe(datos);
  if (territorio && territorio.comunidad.id !== "madrid") return false;
  return municipio === "" || municipio === "madrid" || municipio === "madrid capital";
}

/** Comunidad de Madrid (capital o municipios). Sin datos de territorio cuenta como Madrid (compatibilidad). */
export function esComunidadDeMadrid(datos: DatosTerritorio): boolean {
  const territorio = territorioDe(datos);
  return territorio ? territorio.comunidad.id === "madrid" : true;
}

/** Municipios de referencia de una provincia o isla (el primero es la capital o la localidad principal). */
export const municipiosDeUnidad = (unidadId: string): string[] => REFERENCIAS.filter((ref) => ref[1] === unidadId).map((ref) => ref[0]);

/** Capital (o localidad principal) de una provincia o isla, para proponer el municipio al elegirla. */
export const capitalDeUnidad = (unidadId: string): string | null => municipiosDeUnidad(unidadId)[0] ?? null;

// ---------- Filtros ----------

export interface FiltroTerritorio {
  comunidad: ComunidadId | "";
  unidad: string;
}

export const SIN_FILTRO_TERRITORIO: FiltroTerritorio = { comunidad: "", unidad: "" };

export function cumpleTerritorio(datos: DatosTerritorio, filtro: FiltroTerritorio): boolean {
  if (!filtro.comunidad && !filtro.unidad) return true;
  const territorio = territorioDe(datos);
  if (!territorio) return false;
  if (filtro.comunidad && territorio.comunidad.id !== filtro.comunidad) return false;
  if (filtro.unidad && territorio.unidad.id !== filtro.unidad) return false;
  return true;
}

/** Encuadre del mapa para un filtro: la unidad si la hay, si no la comunidad; null sin filtro. */
export function encuadreDeFiltro(filtro: FiltroTerritorio): { centro: readonly [number, number]; zoom: number } | null {
  const unidad = filtro.unidad ? unidadPorId(filtro.unidad) : null;
  if (unidad) return { centro: unidad.centro, zoom: unidad.zoom };
  const comunidad = filtro.comunidad ? comunidadPorId(filtro.comunidad) : null;
  return comunidad ? { centro: comunidad.centro, zoom: comunidad.zoom } : null;
}

export function etiquetaTerritorio(t: Territorio | null): string {
  if (!t) return "";
  if (t.comunidad.id === "madrid") return t.comunidad.nombre;
  return `${t.comunidad.nombre} · ${t.unidad.nombre}`;
}
