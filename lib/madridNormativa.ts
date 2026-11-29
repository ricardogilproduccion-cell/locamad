import { ANILLO_M30, PERIMETRO_ZBEDEP_CENTRO, ZONAS_VERDES, type PuntoMapa } from "./capas-madrid";

/**
 * Diagnóstico normativo y logístico de un punto de Madrid para rodajes.
 * Usa geometrías APROXIMADAS (las mismas de las capas del mapa): sirve para planificar, no sustituye
 * a la cartografía ni a la información oficial del Ayuntamiento de Madrid.
 */

export type NivelRestriccion = "ALTA (ZBEDEP)" | "MEDIA (SER / M-30)" | "ESTÁNDAR";
export type TonoNormativa = "zbedep" | "ser" | "estandar";

export interface EvaluacionNormativaMadrid {
  /** Dentro del perímetro de Distrito Centro (polígono aproximado) o distrito "Centro". */
  enZbedepCentro: boolean;
  /** En el entorno de Plaza Elíptica (radio de ~600 m). */
  enZbedepPlazaEliptica: boolean;
  /** Dentro del anillo de la M-30 (zona de estacionamiento regulado SER). */
  enInteriorM30: boolean;
  /** Conveniencia: cualquiera de las dos ZBEDEP. */
  enZbedep: boolean;
  nivelRestriccion: NivelRestriccion;
  tono: TonoNormativa;
  permisosRequeridos: string[];
  /** Restricciones de acceso por tonelaje y etiqueta ambiental. */
  restricciones: string[];
  /** Antelación recomendada para presentar el trámite principal, en días hábiles (null si no hay un plazo fijo). */
  antelacionDiasHabiles: number | null;
  recomendacionBasecamp: string;
}

export const PLAZA_ELIPTICA = { latitud: 40.3846, longitud: -3.7176 } as const;
export const RADIO_PLAZA_ELIPTICA_M = 600;

const CODIGOS_POSTALES_CENTRO = ["28004", "28005", "28012", "28013", "28014"];
// Cajón generoso del municipio: evita que un distrito llamado "Centro" de otra localidad se tome por el de Madrid.
const CAJON_MADRID = { latMin: 40.31, latMax: 40.57, lngMin: -3.9, lngMax: -3.52 };

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Punto dentro de un polígono (trazado de rayos). Los puntos son [latitud, longitud]. */
export function puntoEnPoligono(lat: number, lng: number, poligono: readonly PuntoMapa[]): boolean {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i, i += 1) {
    const [latI, lngI] = poligono[i];
    const [latJ, lngJ] = poligono[j];
    if (lngI > lng !== lngJ > lng && lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI) + latI) dentro = !dentro;
  }
  return dentro;
}

/** Distancia en metros entre dos puntos (haversine). */
export function distanciaMetros(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

const PERMISOS_ZBEDEP = [
  "Autorización de acceso ZBEDEP para matrículas de vehículos técnicos (Cámara/Eléctricos/Arte)",
  "Solicitud de Ocupación de Vía Pública con antelación recomendada de 15 días hábiles",
  "Restricción de camiones >3.500 kg en calles peatonales sin permiso especial",
];

const PERMISOS_SER = [
  "Reserva de estacionamiento en zona SER (vallas y señalización con 48-72h de antelación)",
  "Permiso de corte o estrechamiento de carril si hay grupo electrógeno en calzada",
];

const PERMISOS_ESTANDAR = ["Comunicación de rodaje / Reserva de espacio municipal estándar"];

const RESTRICCIONES_ZBEDEP = [
  "Camiones de más de 3.500 kg: no pueden circular por calles peatonales ni zonas restringidas sin permiso especial.",
  "El acceso a la ZBEDEP está condicionado a la autorización previa de las matrículas y a la etiqueta ambiental del vehículo.",
];

const RESTRICCIONES_ZBEDEP_ELIPTICA = [
  "El acceso a la ZBEDEP Plaza Elíptica está condicionado a la etiqueta ambiental del vehículo: consulta las condiciones vigentes y autoriza las matrículas antes del rodaje.",
];

const RESTRICCIONES_SER = [
  "Zona de estacionamiento regulado: la reserva de plazas para camiones y grupo exige señalización previa.",
  "Etiqueta ambiental: confirma con el Ayuntamiento si los vehículos técnicos tienen restricciones en la fecha del rodaje.",
];

const RESTRICCIONES_ESTANDAR = ["Sin restricciones de acceso específicas conocidas; confirma tonelaje y gálibo en el entorno inmediato."];

/**
 * Evalúa un punto de Madrid. Función pura: sin acceso a red ni a estado.
 * @param lat latitud (WGS84)
 * @param lng longitud (WGS84)
 * @param district distrito o barrio, si se conoce (p. ej. "Centro")
 * @param address dirección, si se conoce (el código postal también se tiene en cuenta)
 */
export function evaluarNormativaMadrid(lat: number, lng: number, district?: string, address?: string): EvaluacionNormativaMadrid {
  const coordenadasValidas = Number.isFinite(lat) && Number.isFinite(lng);
  const enCajonMadrid =
    coordenadasValidas && lat >= CAJON_MADRID.latMin && lat <= CAJON_MADRID.latMax && lng >= CAJON_MADRID.lngMin && lng <= CAJON_MADRID.lngMax;

  const distrito = normalizar(district ?? "").trim();
  const distritoCentro = enCajonMadrid && (distrito === "centro" || /^centro\s*[/,\-]/.test(distrito));
  const codigoPostalCentro = enCajonMadrid && CODIGOS_POSTALES_CENTRO.some((codigo) => (address ?? "").includes(codigo));

  const enZbedepCentro = enCajonMadrid && (puntoEnPoligono(lat, lng, PERIMETRO_ZBEDEP_CENTRO) || distritoCentro || codigoPostalCentro);
  const enZbedepPlazaEliptica = enCajonMadrid && distanciaMetros(lat, lng, PLAZA_ELIPTICA.latitud, PLAZA_ELIPTICA.longitud) <= RADIO_PLAZA_ELIPTICA_M;
  const enZbedep = enZbedepCentro || enZbedepPlazaEliptica;
  // Distrito Centro y Plaza Elíptica están dentro de la M-30, aunque el polígono aproximado del anillo no los cubra al milímetro.
  const enInteriorM30 = enCajonMadrid && (puntoEnPoligono(lat, lng, ANILLO_M30) || enZbedep);

  const nivelRestriccion: NivelRestriccion = enZbedep ? "ALTA (ZBEDEP)" : enInteriorM30 ? "MEDIA (SER / M-30)" : "ESTÁNDAR";
  const tono: TonoNormativa = enZbedep ? "zbedep" : enInteriorM30 ? "ser" : "estandar";

  const permisosRequeridos: string[] = [];
  if (enZbedepCentro) permisosRequeridos.push(...PERMISOS_ZBEDEP);
  else if (enZbedepPlazaEliptica) permisosRequeridos.push(PERMISOS_ZBEDEP[0], PERMISOS_ZBEDEP[1]);
  if (enInteriorM30) permisosRequeridos.push(...PERMISOS_SER);
  if (permisosRequeridos.length === 0) permisosRequeridos.push(...PERMISOS_ESTANDAR);

  const restricciones: string[] = [];
  if (enZbedepCentro) restricciones.push(...RESTRICCIONES_ZBEDEP);
  if (enZbedepPlazaEliptica) restricciones.push(...RESTRICCIONES_ZBEDEP_ELIPTICA);
  if (enInteriorM30) restricciones.push(...RESTRICCIONES_SER);
  if (restricciones.length === 0) restricciones.push(...RESTRICCIONES_ESTANDAR);

  const antelacionDiasHabiles = enZbedep ? 15 : enInteriorM30 ? 3 : null;

  const recomendacionBasecamp = enZbedep
    ? "Acceso muy limitado para camiones pesados: calles estrechas, zonas peatonales y control de matrículas. Plantea un basecamp satélite fuera del perímetro (parking o exterior de la M-30) y lanzaderas con furgonetas hasta el set."
    : enInteriorM30
      ? "Los camiones caben con reserva SER y señalización previa, pero las plazas son escasas: confirma el gálibo y el número de plazas de cordón, y estudia un basecamp en un aparcamiento cercano con lanzadera."
      : "Normalmente es viable aparcar camiones y montar el basecamp en el propio entorno: confirma gálibo, acceso y zona de descarga durante la visita técnica.";

  return {
    enZbedepCentro,
    enZbedepPlazaEliptica,
    enInteriorM30,
    enZbedep,
    nivelRestriccion,
    tono,
    permisosRequeridos,
    restricciones,
    antelacionDiasHabiles,
    recomendacionBasecamp,
  };
}

/** Margen alrededor de las zonas verdes lineales (p. ej. Madrid Río). */
const MARGEN_ZONA_LINEAL_M = 90;

/** Distancia aproximada en metros de un punto a un segmento (proyección plana, válida a escala de ciudad). */
function distanciaASegmento(lat: number, lng: number, [latA, lngA]: PuntoMapa, [latB, lngB]: PuntoMapa): number {
  const escala = Math.cos((lat * Math.PI) / 180);
  const ax = (lngA - lng) * escala;
  const ay = latA - lat;
  const dx = (lngB - lngA) * escala;
  const dy = latB - latA;
  const largo = dx * dx + dy * dy;
  const t = largo === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / largo));
  return Math.hypot(ax + t * dx, ay + t * dy) * 111_320;
}

/** Parque o jardín (geometría aproximada de las capas del mapa) en el que cae el punto, o null. */
export function zonaVerdeEn(lat: number, lng: number): string | null {
  const zona = ZONAS_VERDES.find((z) => {
    if (z.tipo === "poligono") return Boolean(z.puntos) && puntoEnPoligono(lat, lng, z.puntos!);
    if (z.tipo === "circulo") return Boolean(z.centro) && distanciaMetros(lat, lng, z.centro![0], z.centro![1]) <= (z.radioM ?? 0);
    return (z.puntos ?? []).some((punto, i, puntos) => i > 0 && distanciaASegmento(lat, lng, puntos[i - 1], punto) <= MARGEN_ZONA_LINEAL_M);
  });
  return zona?.nombre ?? null;
}
