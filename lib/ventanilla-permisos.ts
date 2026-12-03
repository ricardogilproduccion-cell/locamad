// Ventanilla de Permisos: directorio de tramitación de rodajes por Comunidad Autónoma y municipio (más organismos
// supramunicipales). Lógica y datos puros: sin red, sin base de datos, sin navegador.
//
// Es información INTERNA de producción. Ninguna superficie de cliente (?vista=cliente, invitados, Dossier de cliente)
// la importa; las pruebas lo comprueban.
//
// Honestidad de los datos
//  - Los enlaces se comprobaron con una petición real el día `FECHA_VERIFICACION` (campo `http`: código recibido; 302 = el
//    sitio redirige a su portada, 403 = el servidor rechaza clientes automáticos pero la web existe y abre en navegador).
//    Si de un municipio no se pudo comprobar una sede electrónica, no se inventa: se ofrece su web y la búsqueda de su sede.
//  - Cada plazo declara su `fiabilidad`:
//      · documentado: figura en la «Guía rápida para localizadores» de Film Madrid (Comunidad de Madrid).
//      · orientativo: criterio prudente de producción cuando el organismo no publica plazo (se indica el motivo).
//      · generico: perfil por defecto para un municipio sin ordenanza consultada. SIEMPRE confirmar con el Ayuntamiento.
//  - Plazos en días hábiles (el calendario laboral de Madrid está en lib/plazos-tramitacion.ts).
//  - Ampliar el catálogo = añadir una entrada a CATALOGO (otra comunidad autónoma = una entrada en COMUNIDADES y entradas con su `ccaa`).
import { restarDiasHabiles } from "./plazos-tramitacion";
import type { OrganismoTramite } from "./tramite-permiso";

export const FECHA_VERIFICACION = "2026-12-03";

export type Fiabilidad = "documentado" | "orientativo" | "generico";
export type TipoEntrada = "capital" | "municipio" | "organismo";
export type TipoEnlace = "sede" | "rodajes" | "web";

export interface EnlaceVentanilla {
  tipo: TipoEnlace;
  etiqueta: string;
  url: string;
  /** Código HTTP recibido al comprobarlo (200, 302 o 403 de servidor anti-bots). */
  http: 200 | 302 | 403;
}

export interface PlazoVentanilla {
  /** Días hábiles de antelación al rodaje. */
  dias: number;
  fiabilidad: Fiabilidad;
  /** De dónde sale la cifra. */
  fuente: string;
}

export interface EntradaVentanilla {
  id: string;
  nombre: string;
  tipo: TipoEntrada;
  /** Comunidad autónoma (id de COMUNIDADES). */
  ccaa: string;
  /** Órgano tramitador. */
  organo: string;
  enlaces: readonly EnlaceVentanilla[];
  plazos: { viaPublica: PlazoVentanilla; corteOEstacionamiento: PlazoVentanilla };
  requisitos: readonly string[];
  notas: readonly string[];
  /** Valor que se aplica al «organismo tramitador» de la ficha. */
  organismoTramite: OrganismoTramite;
  /** Otros nombres con los que puede aparecer el municipio en una ficha. */
  alias?: readonly string[];
  /** Provincia o isla (id de lib/territorio.ts) a la que pertenece. */
  unidad?: string;
}

export const COMUNIDADES = [
  { id: "madrid", nombre: "Comunidad de Madrid" },
  { id: "castilla-y-leon", nombre: "Castilla y León" },
  { id: "castilla-la-mancha", nombre: "Castilla-La Mancha" },
  { id: "canarias", nombre: "Canarias" },
  { id: "pais-vasco", nombre: "País Vasco" },
  { id: "estatal", nombre: "Organismos estatales y supramunicipales" },
] as const;

const CCAA = { cyl: "castilla-y-leon", clm: "castilla-la-mancha", can: "canarias", pv: "pais-vasco" } as const;
type ClaveCcaa = keyof typeof CCAA;

const ESTANDAR = ["Seguro de responsabilidad civil de la producción", "Plano de ocupación (vehículos, equipo, reservas de estacionamiento)", "Memoria del rodaje (fechas, horarios, equipo y vehículos)"] as const;

const GUIA = "Guía rápida para localizadores · Film Madrid";
const PERFIL = "Perfil genérico: confirma el plazo con el Ayuntamiento";

const plazoGenerico = (dias: number): PlazoVentanilla => ({ dias, fiabilidad: "generico", fuente: PERFIL });

const web = (url: string, http: EnlaceVentanilla["http"] = 200, etiqueta = "Web municipal"): EnlaceVentanilla => ({ tipo: "web", etiqueta, url, http });
const sede = (url: string, http: EnlaceVentanilla["http"] = 200): EnlaceVentanilla => ({ tipo: "sede", etiqueta: "Sede electrónica", url, http });

const rodajes = (url: string, etiqueta: string): EnlaceVentanilla => ({ tipo: "rodajes", etiqueta, url, http: 200 });

function municipio(id: string, nombre: string, enlaces: readonly EnlaceVentanilla[], alias: readonly string[] = [], notas: readonly string[] = [], donde: { ccaa: string; unidad: string; tipo?: TipoEntrada } = { ccaa: "madrid", unidad: "madrid" }): EntradaVentanilla {
  return {
    id,
    nombre,
    tipo: donde.tipo ?? "municipio",
    ccaa: donde.ccaa,
    unidad: donde.unidad,
    organo: `Ayuntamiento de ${nombre}: registro / sede electrónica (vía pública, Policía Local)`,
    enlaces,
    plazos: { viaPublica: plazoGenerico(10), corteOEstacionamiento: plazoGenerico(20) },
    requisitos: ESTANDAR,
    notas: [
      "Cada Ayuntamiento aplica su propia ordenanza, tasas y plazos: comprueba si cuenta días hábiles o naturales.",
      "Los plazos se alargan en agosto, puentes y vacaciones.",
      ...notas,
    ],
    organismoTramite: "otros",
    alias,
  };
}

/** Capital de provincia o isla fuera de la Comunidad de Madrid (perfil genérico). */
const capital = (clave: ClaveCcaa, id: string, unidad: string, nombre: string, enlaces: readonly EnlaceVentanilla[], alias: readonly string[] = [], notas: readonly string[] = []) =>
  municipio(id, nombre, enlaces, alias, notas, { ccaa: CCAA[clave], unidad });

const PLAZOS_ORIENTATIVOS = (fuente: string, via = 20, corte = 30) => ({
  viaPublica: { dias: via, fiabilidad: "orientativo" as const, fuente },
  corteOEstacionamiento: { dias: corte, fiabilidad: "orientativo" as const, fuente },
});
const FUENTE_CARRETERAS = `Sin plazo publicado: prudencia de 1 mes hábil (como las carreteras autonómicas en la ${GUIA}); más margen si hay cortes`;

function autonomico(clave: ClaveCcaa, id: string, nombre: string, organo: string, enlaces: readonly EnlaceVentanilla[], notas: readonly string[]): EntradaVentanilla {
  return { id, nombre, tipo: "organismo", ccaa: CCAA[clave], organo, enlaces, plazos: PLAZOS_ORIENTATIVOS(FUENTE_CARRETERAS), requisitos: ["Solicitud de autorización de rodaje (en línea o en registro)", "Seguro de responsabilidad civil", "Memoria del rodaje y plano de ocupación"], notas, organismoTramite: "otros" };
}

function diputaciones(clave: ClaveCcaa, id: string, nombre: string, organo: string, lista: readonly (readonly [string, string])[]): EntradaVentanilla {
  return {
    id, nombre, tipo: "organismo", ccaa: CCAA[clave], organo,
    enlaces: lista.map(([etiqueta, url]) => ({ tipo: "web" as const, etiqueta, url, http: 200 as const })),
    plazos: PLAZOS_ORIENTATIVOS(FUENTE_CARRETERAS),
    requisitos: ["Solicitud a la Diputación de la provincia de la carretera", "Seguro de responsabilidad civil", "Plano de ocupación y propuesta de horario con poco tráfico"],
    notas: ["Cada Diputación gestiona su propia red de carreteras: identifica el código de la vía antes de pedir el permiso."],
    organismoTramite: "otros",
  };
}

function cabildo(unidad: string, nombre: string, organo: string, enlaces: readonly EnlaceVentanilla[], notas: readonly string[] = []): EntradaVentanilla {
  return {
    id: `cabildo-${unidad}`, nombre, tipo: "organismo", ccaa: "canarias", unidad, organo, enlaces,
    plazos: PLAZOS_ORIENTATIVOS(`Sin plazo publicado: prudencia de 1 mes hábil; los espacios naturales y los cortes de carretera piden más margen`),
    requisitos: ["Solicitud al Cabildo según la localización (carreteras insulares, espacios naturales)", "Seguro de responsabilidad civil", "Memoria del rodaje y plano de ocupación"],
    notas: ["Cada isla gestiona sus permisos: el Cabildo interviene en carreteras insulares y espacios naturales; las calles y plazas, el Ayuntamiento.", ...notas],
    organismoTramite: "otros",
  };
}

function foral(unidad: string, nombre: string, organo: string, url: string): EntradaVentanilla {
  return {
    id: `diputacion-foral-${unidad}`, nombre, tipo: "organismo", ccaa: "pais-vasco", unidad, organo,
    enlaces: [{ tipo: "web", etiqueta: "Web de la Diputación Foral", url, http: 200 }],
    plazos: PLAZOS_ORIENTATIVOS(FUENTE_CARRETERAS),
    requisitos: ["Solicitud a la Diputación Foral para carreteras forales", "Seguro de responsabilidad civil", "Plano de ocupación y propuesta de horario"],
    notas: ["Las Diputaciones Forales tienen competencia fiscal propia (incentivos al audiovisual): consulta su Hacienda Foral o la film commission."],
    organismoTramite: "otros",
  };
}

export const CATALOGO: readonly EntradaVentanilla[] = [
  {
    id: "madrid",
    nombre: "Madrid",
    tipo: "capital",
    ccaa: "madrid",
    organo: "Oficina de Rodajes del Ayuntamiento de Madrid (Área de Medio Ambiente y Movilidad) · calle Albarracín, 33",
    enlaces: [
      { tipo: "sede", etiqueta: "Sede electrónica del Ayuntamiento de Madrid", url: "https://sede.madrid.es", http: 403 },
      { tipo: "rodajes", etiqueta: "Madrid Film Office", url: "https://madridfilmoffice.com", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 15, fiabilidad: "documentado", fuente: `${GUIA}: la autorización suele ser efectiva en 2-3 semanas (se toma el máximo)` },
      corteOEstacionamiento: { dias: 20, fiabilidad: "documentado", fuente: `${GUIA}: 4 semanas si hay que retirar o modificar mobiliario urbano; los parques suman 2 semanas` },
    },
    requisitos: [
      "Instancia general de la Oficina de Rodajes (en línea o presencial) con todas las actuaciones en vía pública",
      "Seguro de responsabilidad civil de la producción",
      "Plano de ocupación: vehículos, cortes de tráfico, elementos técnicos y reservas de estacionamiento",
      "Memoria del rodaje (fechas, horarios, equipo, vehículos)",
    ],
    notas: [
      "Dos rodajes al mes como máximo por zona y, salvo excepciones, sin pasar de 48 horas naturales.",
      "La autorización original debe estar en el set: la Policía Municipal puede pedirla.",
      "Parques y jardines tienen trámite propio (Parques y Jardines): presenta con 2 semanas más.",
      "Señaliza la reserva de estacionamiento con 48-72 horas de antelación.",
      "La M-30 se tramita por la misma Oficina de Rodajes (corte tarificado por m²).",
    ],
    organismoTramite: "ayuntamiento",
    alias: ["Madrid capital", "Ciudad de Madrid", "Villa de Madrid"],
  },
  municipio("alcala-de-henares", "Alcalá de Henares", [sede("https://sede.ayto-alcaladehenares.es"), web("https://www.ayto-alcaladehenares.es")], [], ["La Diócesis de Alcalá no suele autorizar grabaciones en sus templos."]),
  municipio("alcobendas", "Alcobendas", [sede("https://sede.alcobendas.org", 302), web("https://www.alcobendas.org", 403)], [], ["Gran parte de los terrenos junto al aeropuerto pertenecen a AENA, al Ministerio o a los Ayuntamientos de Alcobendas y Madrid."]),
  municipio("alcorcon", "Alcorcón", [web("https://www.ayto-alcorcon.es")]),
  municipio("aranjuez", "Aranjuez", [sede("https://sede.aranjuez.es"), web("https://www.aranjuez.es")], [], ["Parte del paisaje y los palacios son Patrimonio Nacional: trámite aparte."]),
  municipio("boadilla-del-monte", "Boadilla del Monte", [sede("https://carpetaciudadano.aytoboadilla.org"), web("https://ayuntamientoboadilladelmonte.org")]),
  municipio("chinchon", "Chinchón", [sede("https://chinchon.sedelectronica.es", 302), web("https://ciudad-chinchon.com")], ["Chinchon"]),
  municipio("colmenar-viejo", "Colmenar Viejo", [web("https://www.colmenarviejo.com")]),
  municipio("coslada", "Coslada", [web("https://www.coslada.es")]),
  municipio("el-escorial", "El Escorial", [web("https://www.elescorial.es")], ["Escorial"], ["El Real Monasterio es Patrimonio Nacional: trámite aparte."]),
  municipio("fuenlabrada", "Fuenlabrada", [sede("https://sede.ayto-fuenlabrada.es"), web("https://www.ayto-fuenlabrada.es")]),
  municipio("getafe", "Getafe", [sede("https://sede.getafe.es"), web("https://www.getafe.es")]),
  municipio("las-rozas", "Las Rozas de Madrid", [sede("https://sede.lasrozas.es", 302), web("https://www.lasrozas.es")], ["Las Rozas"]),
  municipio("leganes", "Leganés", [sede("https://sede.leganes.org"), web("https://www.leganes.org")]),
  municipio("majadahonda", "Majadahonda", [sede("https://sede.majadahonda.org"), web("https://www.majadahonda.org")]),
  municipio("manzanares-el-real", "Manzanares el Real", [web("https://manzanareselreal.es")], [], ["Dentro del Parque Regional de la Cuenca Alta del Manzanares y junto al embalse (Canal de Isabel II): suma esos trámites."]),
  municipio("mostoles", "Móstoles", [sede("https://sede.mostoles.es"), web("https://www.mostoles.es")]),
  municipio("navalcarnero", "Navalcarnero", [sede("https://sede.navalcarnero.es"), web("https://www.navalcarnero.es")]),
  municipio("parla", "Parla", [web("https://www.ayuntamientoparla.es")]),
  municipio("patones", "Patones", [sede("https://patones.sedelectronica.es", 302), web("https://www.patones.net")], ["Patones de Arriba", "Patones de Abajo"]),
  municipio("pinto", "Pinto", [web("https://www.ayto-pinto.es")]),
  municipio("pozuelo-de-alarcon", "Pozuelo de Alarcón", [sede("https://sede.pozuelodealarcon.es"), web("https://www.pozuelodealarcon.org")], ["Pozuelo"]),
  municipio("rascafria", "Rascafría", [web("https://www.rascafria.org")], [], ["Parque Natural de Peñalara y Monasterio de El Paular cercanos: puede intervenir Medio Ambiente."]),
  municipio("rivas-vaciamadrid", "Rivas-Vaciamadrid", [web("https://www.rivasciudad.es")], ["Rivas Vaciamadrid", "Rivas"], ["Parte del término está en el Parque Regional del Sureste (Medio Ambiente)."]),
  municipio("san-lorenzo-de-el-escorial", "San Lorenzo de El Escorial", [sede("https://sede.aytosanlorenzo.es"), web("https://www.aytosanlorenzo.es")], ["San Lorenzo de El Escorial", "San Lorenzo del Escorial", "San Lorenzo"], ["El Real Monasterio es Patrimonio Nacional: trámite aparte."]),
  municipio("san-sebastian-de-los-reyes", "San Sebastián de los Reyes", [sede("https://sede.ssreyes.es"), web("https://www.ssreyes.org")], ["Sanse"]),
  municipio("torrejon-de-ardoz", "Torrejón de Ardoz", [sede("https://sede.ayto-torrejon.es"), web("https://www.ayto-torrejon.es")], ["Torrejon"]),
  municipio("tres-cantos", "Tres Cantos", [sede("https://sede.trescantos.es"), web("https://web.trescantos.es")]),
  municipio("valdemoro", "Valdemoro", [web("https://www.valdemoro.es")]),
  municipio("villaviciosa-de-odon", "Villaviciosa de Odón", [web("https://www.villaviciosadeodon.es")], ["Villaviciosa"]),


  // =====================================================================================================================
  // Mejora 10: capitales de provincia e islas principales de Castilla y León, Castilla-La Mancha, Canarias y País Vasco
  // (perfil genérico: confirmar siempre con el Ayuntamiento) y organismos autonómicos, insulares, forales y estatales.
  // =====================================================================================================================

  // ---- Castilla y León ----
  capital("cyl", "avila", "avila", "Ávila", [sede("https://sede.avila.es"), rodajes("https://www.avilaturismo.com/informacion/profesionales", "Ávila Film Office (turismo)"), web("https://www.avila.es")]),
  capital("cyl", "burgos", "burgos", "Burgos", [sede("https://sede.aytoburgos.es"), rodajes("https://burgosfilmcommission.org", "Burgos Film Commission"), web("https://www.aytoburgos.es")]),
  capital("cyl", "leon", "leon", "León", [sede("https://sede.aytoleon.es"), web("https://www.aytoleon.es")]),
  capital("cyl", "palencia", "palencia", "Palencia", [sede("https://sede.aytopalencia.es"), web("https://www.aytopalencia.es")]),
  capital("cyl", "salamanca", "salamanca", "Salamanca", [rodajes("https://salamancafilmcommission.com", "Salamanca Film Commission"), web("https://www.salamanca.es")], [], ["Casco histórico declarado Patrimonio de la Humanidad: más restricciones de ocupación y de mobiliario."]),
  capital("cyl", "segovia", "segovia", "Segovia", [sede("https://sede.segovia.es"), rodajes("https://www.prodestursegovia.es/prodestur", "Segovia Film Office (Prodestur)"), web("https://www.segovia.es")], [], ["Acueducto y casco histórico Patrimonio de la Humanidad: consulta también al Ayuntamiento y a Patrimonio."]),
  capital("cyl", "soria", "soria", "Soria", [web("https://www.soria.es")]),
  capital("cyl", "valladolid", "valladolid", "Valladolid", [sede("https://sede.valladolid.es"), rodajes("https://castillayleonfilm.com/en/network-of-film-offices/", "Red de oficinas de CyL (incluye Valladolid)"), web("https://www.valladolid.es")]),
  capital("cyl", "zamora", "zamora", "Zamora", [web("https://www.zamora.es")]),
  autonomico("cyl", "junta-castilla-y-leon", "Junta de Castilla y León", "Castilla y León Film Commission (Consejería de Cultura, Turismo y Deporte) y Dirección General de Carreteras para la red autonómica", [
    { tipo: "rodajes", etiqueta: "Castilla y León Film Commission", url: "https://castillayleonfilm.com", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica de la Junta", url: "https://www.tramitacastillayleon.jcyl.es/web/es/sede-electronica.html", http: 200 },
  ], ["Su Film Commission publica las condiciones generales de rodaje por provincia (permisos).", "Autovías estatales: Dirección General de Carreteras del Ministerio; red provincial: cada Diputación."]),
  diputaciones("cyl", "diputaciones-castilla-y-leon", "Diputaciones provinciales de Castilla y León", "Carreteras de la red provincial (AV-P, BU-P…) y patronatos de turismo provinciales", [
    ["Diputación de Ávila", "https://www.diputacionavila.es"], ["Diputación de Burgos", "https://www.burgos.es"], ["Diputación de León", "https://www.dipuleon.es"],
    ["Diputación de Palencia", "https://www.diputaciondepalencia.es"], ["Diputación de Salamanca", "https://www.lasalina.es"], ["Diputación de Segovia", "https://www.dipsegovia.es"],
    ["Diputación de Soria", "https://www.dipsoria.es"], ["Diputación de Valladolid", "https://www.diputaciondevalladolid.es"], ["Diputación de Zamora", "https://www.diputaciondezamora.es"],
  ]),

  // ---- Castilla-La Mancha ----
  capital("clm", "albacete", "albacete", "Albacete", [web("https://www.albacete.es/es")]),
  capital("clm", "ciudad-real", "ciudad-real", "Ciudad Real", [sede("https://www.ciudadreal.es/sede-electronica.html"), web("https://www.ciudadreal.es")]),
  capital("clm", "cuenca", "cuenca", "Cuenca", [sede("https://sede.cuenca.es"), web("https://www.cuenca.es")], [], ["Ciudad Histórica Patrimonio de la Humanidad: consulta ocupación y mobiliario con el Ayuntamiento."]),
  capital("clm", "guadalajara", "guadalajara", "Guadalajara", [web("https://www.guadalajara.es/es/")]),
  capital("clm", "toledo", "toledo", "Toledo", [sede("https://sede.toledo.es"), web("https://www.toledo.es")], [], ["Casco histórico Patrimonio de la Humanidad: restricciones de acceso de vehículos y de ocupación."]),
  autonomico("clm", "junta-castilla-la-mancha", "Junta de Comunidades de Castilla-La Mancha", "Castilla-La Mancha Film Commission (ventanilla única de rodajes del Gobierno regional)", [
    { tipo: "rodajes", etiqueta: "Castilla-La Mancha Film Commission", url: "https://www.filmclm.com", http: 200 },
    { tipo: "web", etiqueta: "Portal del Gobierno regional", url: "https://www.castillalamancha.es", http: 200 },
  ], ["La Film Commission tramita permisos y coordina visitas a localizaciones en las cinco provincias (Albacete, Ciudad Real, Cuenca, Guadalajara y Toledo).", "Mantiene una Red de Municipios de Cine y un catálogo en línea de localizaciones."]),
  diputaciones("clm", "diputaciones-castilla-la-mancha", "Diputaciones provinciales de Castilla-La Mancha", "Carreteras de la red provincial y servicios provinciales de turismo y cultura", [
    ["Diputación de Albacete", "https://web.dipualba.es"], ["Diputación de Ciudad Real", "https://www.dipucr.es"], ["Diputación de Cuenca", "https://www.dipucuenca.es"],
    ["Diputación de Guadalajara", "https://www.dguadalajara.es"], ["Diputación de Toledo", "https://www.diputoledo.es"],
  ]),

  // ---- Canarias ----
  capital("can", "las-palmas-de-gran-canaria", "gran-canaria", "Las Palmas de Gran Canaria", [rodajes("https://www.grancanariafilm.com", "Gran Canaria Film Commission"), web("https://www.laspalmasgc.es/es/")], ["Las Palmas"]),
  capital("can", "santa-cruz-de-tenerife", "tenerife", "Santa Cruz de Tenerife", [sede("https://sede.santacruzdetenerife.es"), rodajes("https://www.webtenerife.com/tenerifefilm/", "Tenerife Film Commission"), web("https://www.santacruzdetenerife.es")], ["Santa Cruz"]),
  capital("can", "san-cristobal-de-la-laguna", "tenerife", "San Cristóbal de La Laguna", [web("https://www.aytolalaguna.es")], ["La Laguna"], ["Casco histórico Patrimonio de la Humanidad."]),
  capital("can", "arrecife", "lanzarote", "Arrecife", [rodajes("https://film.turismolanzarote.com/es/", "Lanzarote Film Commission"), web("https://www.arrecife.es")]),
  capital("can", "puerto-del-rosario", "fuerteventura", "Puerto del Rosario", [rodajes("https://fuerteventurafilmcommission.es", "Fuerteventura Film Commission"), web("https://www.puertodelrosario.org")]),
  capital("can", "santa-cruz-de-la-palma", "la-palma", "Santa Cruz de La Palma", [rodajes("https://lapalmafilmcommission.com", "La Palma Film Commission"), web("https://www.santacruzdelapalma.es/web/sclapalma/")]),
  autonomico("can", "gobierno-de-canarias", "Gobierno de Canarias", "Canary Islands Film (Departamento Audiovisual del Gobierno de Canarias), Medio Ambiente y Transición Ecológica para espacios naturales", [
    { tipo: "rodajes", etiqueta: "Canary Islands Film", url: "https://canaryislandsfilm.com", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica del Gobierno de Canarias", url: "https://sede.gobiernodecanarias.org/sede/", http: 200 },
  ], ["No hay una autoridad única de permisos: cada isla (Film Commission y Cabildo) y cada municipio gestiona los suyos.", "Espacios naturales protegidos: autorización de Medio Ambiente / Transición Ecológica; los Parques Nacionales, aparte.", "Drones: requieren permisos de AESA y de la administración competente además de los de rodaje."]),
  cabildo("tenerife", "Cabildo de Tenerife", "Cabildo Insular de Tenerife: carreteras insulares y espacios naturales (Medio Ambiente)", [
    { tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.tenerife.es", http: 200 },
    { tipo: "rodajes", etiqueta: "Tenerife Film Commission", url: "https://www.webtenerife.com/tenerifefilm/", http: 200 },
  ], ["Su Film Commission publica una guía fiscal y de incentivos para producciones nacionales e internacionales (consulta vigencia)."]),
  cabildo("gran-canaria", "Cabildo de Gran Canaria", "Cabildo de Gran Canaria: carreteras insulares y espacios naturales", [
    { tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.grancanaria.com", http: 200 },
    { tipo: "rodajes", etiqueta: "Gran Canaria Film Commission", url: "https://www.grancanariafilm.com", http: 200 },
  ], ["Gran Canaria Film Commission asesora gratis, orienta sobre el régimen fiscal de Canarias y ayuda a buscar localizaciones."]),
  cabildo("lanzarote", "Cabildo de Lanzarote", "Cabildo de Lanzarote: Medio Ambiente, carreteras insulares y espacios naturales", [
    { tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.cabildodelanzarote.com", http: 200 },
    { tipo: "rodajes", etiqueta: "Guía de permisos de Lanzarote Film Commission", url: "https://film.turismolanzarote.com/en/filming-in-lanzarote/permits-to-film-in-lanzarote/", http: 200 },
  ], ["El permiso depende de la localización: Cabildo, Parques Nacionales, Gobierno de Canarias, DGT, ayuntamientos…", "Las solicitudes en sede electrónica piden firma digital (si no la tienes, una productora de servicios local puede agilizarlo)."]),
  cabildo("fuerteventura", "Cabildo de Fuerteventura", "Cabildo de Fuerteventura (Consejería de Cultura gestiona la marca Fuerteventura Film Commission)", [
    { tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.cabildofuer.es/cabildo/", http: 200 },
    { tipo: "rodajes", etiqueta: "Fuerteventura Film Commission", url: "https://fuerteventurafilmcommission.es", http: 200 },
  ], ["Las dunas y espacios naturales pueden requerir Medio Ambiente además del Ayuntamiento (Pájara, La Oliva…)."]),
  cabildo("la-palma", "Cabildo de La Palma", "Cabildo de La Palma; La Palma Film Commission depende de SODEPAL", [
    { tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.cabildodelapalma.es", http: 200 },
    { tipo: "rodajes", etiqueta: "La Palma Film Commission", url: "https://lapalmafilmcommission.com", http: 200 },
  ], ["Su web incluye una sección de permisos de rodaje y de incentivos fiscales."]),
  cabildo("la-gomera", "Cabildo de La Gomera", "Cabildo Insular de La Gomera", [{ tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.lagomera.es", http: 200 }], ["Parque Nacional de Garajonay: la autorización de rodaje es del propio Parque Nacional."]),
  cabildo("el-hierro", "Cabildo de El Hierro", "Cabildo Insular de El Hierro", [{ tipo: "web", etiqueta: "Web del Cabildo", url: "https://www.elhierro.es/es", http: 200 }]),

  // ---- País Vasco ----
  capital("pv", "bilbao", "bizkaia", "Bilbao", [rodajes("https://bifilmcommission.com", "Bilbao Bizkaia Film Commission"), web("https://www.bilbao.eus")], [], ["Bilbao Bizkaia Film Commission es un servicio público y gratuito del Ayuntamiento y la Diputación Foral."]),
  capital("pv", "donostia-san-sebastian", "gipuzkoa", "San Sebastián", [rodajes("https://sansebastian-gipuzkoafilmcommission.eus/es/", "San Sebastián-Gipuzkoa Film Commission"), web("https://www.donostia.eus")], ["Donostia", "Donostia San Sebastián"], ["San Sebastián-Gipuzkoa Film Commission tramita los permisos de rodaje y ofrece servicios personalizados gratuitos."]),
  capital("pv", "vitoria-gasteiz", "alava", "Vitoria-Gasteiz", [rodajes("https://vgafilmcommission.eus", "Vitoria-Gasteiz Araba Film Commission"), web("https://www.vitoria-gasteiz.org")], ["Vitoria", "Gasteiz"], ["Vitoria-Gasteiz Araba Film Commission es un servicio público y gratuito: asesoramiento y gestión de permisos."]),
  autonomico("pv", "gobierno-vasco", "Gobierno Vasco", "Basque Audiovisual (marca de internacionalización del sector) y Departamento de Cultura; Basque Green Film (rodaje sostenible)", [
    { tipo: "rodajes", etiqueta: "Basque Audiovisual", url: "https://www.basqueaudiovisual.eus/en/home", http: 200 },
    { tipo: "web", etiqueta: "Basque Green Film", url: "https://www.euskadi.eus/basque-green-film-bgf/web01-a2kulsus/es/", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica de Euskadi", url: "https://www.euskadi.eus/sede-electronica/", http: 200 },
  ], ["Las tres film commissions (Bilbao, San Sebastián y Vitoria-Gasteiz) trabajan con el Gobierno Vasco en rodaje sostenible."]),
  foral("bizkaia", "Diputación Foral de Bizkaia", "Diputación Foral de Bizkaia: carreteras forales, Hacienda Foral (incentivos fiscales al audiovisual)", "https://www.bizkaia.eus"),
  foral("gipuzkoa", "Diputación Foral de Gipuzkoa", "Diputación Foral de Gipuzkoa: carreteras forales y Hacienda Foral", "https://www.gipuzkoa.eus"),
  foral("alava", "Diputación Foral de Álava", "Diputación Foral de Álava (Araba): carreteras forales y Hacienda Foral", "https://web.araba.eus"),

  // ---- Organismos estatales de interés territorial ----
  {
    id: "demarcacion-de-costas",
    nombre: "Demarcación de Costas",
    tipo: "organismo",
    ccaa: "estatal",
    organo: "Demarcaciones y Servicios Periféricos de Costas (MITECO): dominio público marítimo-terrestre (playas, rocas, paseos marítimos)",
    enlaces: [{ tipo: "web", etiqueta: "Costas (MITECO)", url: "https://www.miteco.gob.es/es/costas/", http: 200 }],
    plazos: {
      viaPublica: { dias: 20, fiabilidad: "orientativo", fuente: "Costas no publica un plazo único: se aplica la prudencia de 1 mes hábil que piden otras administraciones" },
      corteOEstacionamiento: { dias: 20, fiabilidad: "orientativo", fuente: "Igual que el trámite general" },
    },
    requisitos: ["Solicitud de autorización de uso del dominio público marítimo-terrestre", "Seguro de responsabilidad civil", "Plano de ocupación y memoria del rodaje"],
    notas: ["Aplica en toda la costa: Canarias, Cantábrico (País Vasco) y cualquier rodaje en playa.", "Los ayuntamientos costeros pueden gestionar además la ocupación de paseos y accesos."],
    organismoTramite: "otros",
  },
  {
    id: "parques-nacionales",
    nombre: "Parques Nacionales",
    tipo: "organismo",
    ccaa: "estatal",
    organo: "Organismo Autónomo Parques Nacionales y dirección de cada Parque Nacional",
    enlaces: [{ tipo: "web", etiqueta: "Parques Nacionales (MITECO)", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/", http: 200 }],
    plazos: {
      viaPublica: { dias: 25, fiabilidad: "orientativo", fuente: `Sin plazo único publicado: se toman las 5 semanas que ${GUIA} recomienda para espacios protegidos` },
      corteOEstacionamiento: { dias: 25, fiabilidad: "orientativo", fuente: "Igual que el trámite general" },
    },
    requisitos: ["Solicitud de autorización de filmación al Parque Nacional", "Seguro de responsabilidad civil", "Memoria con zonas, horarios, equipo y vehículos"],
    notas: ["Red cercana a estas comunidades: Teide, Timanfaya, Garajonay y Caldera de Taburiente (Canarias), Picos de Europa y Sierra de Guadarrama (Castilla y León), Cabañeros y Tablas de Daimiel (Castilla-La Mancha).", "Cada parque aplica sus condiciones según época, flora y fauna."],
    organismoTramite: "otros",
  },

  // ---- Organismos supramunicipales de Madrid ----
  {
    id: "madrid-film-office",
    nombre: "Madrid Film Office",
    tipo: "organismo",
    ccaa: "madrid",
    organo: "Oficina de Rodajes de la ciudad de Madrid (Ayuntamiento de Madrid)",
    enlaces: [{ tipo: "rodajes", etiqueta: "Portal de rodajes", url: "https://madridfilmoffice.com", http: 200 }],
    plazos: {
      viaPublica: { dias: 15, fiabilidad: "documentado", fuente: `${GUIA}: autorización efectiva en 2-3 semanas` },
      corteOEstacionamiento: { dias: 20, fiabilidad: "documentado", fuente: `${GUIA}: 4 semanas con mobiliario urbano` },
    },
    requisitos: ["Instancia general de rodaje (formularios de acto comunicado o de permiso de ocupación según el caso)", "Seguro de responsabilidad civil", "Plano de ocupación"],
    notas: ["Canal único para rodar en la vía pública de la capital, incluida la M-30."],
    organismoTramite: "ayuntamiento",
  },
  {
    id: "film-madrid",
    nombre: "Film Madrid",
    tipo: "organismo",
    ccaa: "madrid",
    organo: "Oficina de Promoción de Rodajes de la Comunidad de Madrid",
    enlaces: [{ tipo: "rodajes", etiqueta: "Portal de rodajes", url: "https://filmmadrid.com", http: 200 }],
    plazos: {
      viaPublica: { dias: 0, fiabilidad: "documentado", fuente: "No tramita permisos: orienta y enlaza con cada administración" },
      corteOEstacionamiento: { dias: 0, fiabilidad: "documentado", fuente: "No tramita permisos: orienta y enlaza con cada administración" },
    },
    requisitos: ["Registrar el proyecto para recibir asesoramiento y contactos de cada municipio"],
    notas: ["Reúne los enlaces a los Ayuntamientos de la Comunidad y a los registros en línea de las consejerías.", "Asesora y media, pero el permiso lo concede cada propietario o administración."],
    organismoTramite: "comunidad",
  },
  {
    id: "comunidad-medio-ambiente-carreteras",
    nombre: "Comunidad de Madrid · Medio Ambiente / Carreteras",
    tipo: "organismo",
    ccaa: "madrid",
    organo: "Consejería de Medio Ambiente (espacios protegidos) y Dirección General de Carreteras (Consejería de Transportes e Infraestructuras)",
    enlaces: [
      { tipo: "sede", etiqueta: "Sede electrónica de la Comunidad de Madrid", url: "https://sede.comunidad.madrid", http: 200 },
      { tipo: "web", etiqueta: "Medio Ambiente", url: "https://www.comunidad.madrid/medio-ambiente", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 25, fiabilidad: "documentado", fuente: `${GUIA}: espacios protegidos, nunca menos de 5 semanas` },
      corteOEstacionamiento: { dias: 20, fiabilidad: "documentado", fuente: `${GUIA}: carreteras autonómicas, mínimo 1 mes hábil; añade tasa y fianza y coordinación con la DGT` },
    },
    requisitos: ["Instancia en línea o en cualquier oficina de registro de la Comunidad", "Seguro de responsabilidad civil y posible fianza", "Plano y memoria con la afección al tráfico o al espacio natural"],
    notas: ["Parques y espacios naturales protegidos de la región: 10 espacios más el Parque Nacional de la Sierra de Guadarrama.", "La M-45 y el resto de carreteras autonómicas se tramitan en la Dirección General de Carreteras.", "Las autovías radiales, M-40 y M-50 son estatales (Demarcación de Carreteras del Estado, unos 3 meses)."],
    organismoTramite: "comunidad",
  },
  {
    id: "patrimonio-nacional",
    nombre: "Patrimonio Nacional",
    tipo: "organismo",
    ccaa: "estatal",
    organo: "Patrimonio Nacional: solicitud de filmación en palacios, monasterios y reales sitios",
    enlaces: [{ tipo: "web", etiqueta: "Web oficial", url: "https://www.patrimonionacional.es", http: 200 }],
    plazos: {
      viaPublica: { dias: 30, fiabilidad: "orientativo", fuente: "Plazo de 30 días hábiles que Patrimonio Nacional indica para el Palacio Real; otros reales sitios pueden diferir" },
      corteOEstacionamiento: { dias: 30, fiabilidad: "orientativo", fuente: "Igual que el trámite general de filmación" },
    },
    requisitos: ["Formulario de solicitud en línea", "Seguro de responsabilidad civil", "Plan de rodaje y listado de equipo"],
    notas: ["Aplica tarifas y condiciones de conservación estrictas.", "Cubre Palacio Real, Real Monasterio de El Escorial, Aranjuez y otros reales sitios."],
    organismoTramite: "patrimonio",
  },
  {
    id: "adif",
    nombre: "ADIF",
    tipo: "organismo",
    ccaa: "estatal",
    organo: "ADIF: gestor de estaciones y vías (acreditación del equipo y acceso de camiones)",
    enlaces: [{ tipo: "web", etiqueta: "Web oficial", url: "https://www.adif.es", http: 403 }],
    plazos: {
      viaPublica: { dias: 40, fiabilidad: "orientativo", fuente: "ADIF no publica plazo: se aplica la prudencia de 2 meses que piden otros operadores de transporte" },
      corteOEstacionamiento: { dias: 40, fiabilidad: "orientativo", fuente: "ADIF no publica plazo: se aplica la prudencia de 2 meses" },
    },
    requisitos: ["Carta de solicitud con descripción del rodaje", "Listado de personal para la acreditación", "Seguro de responsabilidad civil"],
    notas: ["Si ruedas dentro de un tren, el vehículo se gestiona con Renfe; el acceso y la logística en la estación, con ADIF.", "Genera costes de seguridad y logística por el tránsito de personal."],
    organismoTramite: "otros",
  },
  {
    id: "metro-de-madrid",
    nombre: "Metro de Madrid",
    tipo: "organismo",
    ccaa: "madrid",
    organo: "Departamento Comercial de Metro de Madrid",
    enlaces: [{ tipo: "web", etiqueta: "Web oficial", url: "https://www.metromadrid.es", http: 200 }],
    plazos: {
      viaPublica: { dias: 40, fiabilidad: "orientativo", fuente: `Metro no publica plazo; Metro Ligero pide 2 meses (${GUIA})` },
      corteOEstacionamiento: { dias: 40, fiabilidad: "orientativo", fuente: `Metro no publica plazo; Metro Ligero pide 2 meses (${GUIA})` },
    },
    requisitos: ["Solicitud al Departamento Comercial", "Seguro de responsabilidad civil", "Acordar franja horaria y número de personas del equipo"],
    notas: ["Solo se rueda con las instalaciones fuera de servicio: aproximadamente de 01:00 a 06:00.", "Tarifas según franja y volumen; los coches parados en cocheras salen más baratos.", "Comunícalo aunque la cámara esté en la calle y los actores solo entren o salgan de la estación."],
    organismoTramite: "comunidad",
  },
  {
    id: "confederacion-hidrografica-del-tajo",
    nombre: "Confederación Hidrográfica del Tajo",
    tipo: "organismo",
    ccaa: "estatal",
    organo: "Confederación Hidrográfica del Tajo (dominio público hidráulico: ríos, riberas y cauces)",
    enlaces: [
      { tipo: "web", etiqueta: "Web oficial", url: "https://www.chtajo.es", http: 200 },
      { tipo: "sede", etiqueta: "Sede electrónica (MITECO)", url: "https://sede.miteco.gob.es", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 20, fiabilidad: "documentado", fuente: `${GUIA}: al menos 1 mes con intervención mínima` },
      corteOEstacionamiento: { dias: 40, fiabilidad: "documentado", fuente: `${GUIA}: 2 meses con pantalanes, vehículos al agua e informes técnicos` },
    },
    requisitos: ["Instancia con modelo propio (en línea o en sus oficinas), sin coste", "Informes técnicos si hay pantalanes o vehículos al agua", "Normativa ambiental y de preservación de especies"],
    notas: ["Suele convivir con el permiso de Medio Ambiente y el del Ayuntamiento si el terreno es público."],
    organismoTramite: "otros",
  },
];

// ---------- Búsqueda y resolución ----------

/** Minúsculas, sin acentos ni signos, con espacios simples: para comparar nombres de municipio. */
export function normalizarNombre(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const porNombre = new Map<string, EntradaVentanilla>();
for (const entrada of CATALOGO) {
  if (entrada.tipo === "organismo") continue;
  for (const nombre of [entrada.nombre, ...(entrada.alias ?? [])]) porNombre.set(normalizarNombre(nombre), entrada);
}

export const entradaPorId = (id: string) => CATALOGO.find((entrada) => entrada.id === id) ?? null;

export const municipiosDelCatalogo = () => CATALOGO.filter((entrada) => entrada.tipo !== "organismo");
export const organismosDelCatalogo = () => CATALOGO.filter((entrada) => entrada.tipo === "organismo");

/** Entradas agrupadas por comunidad autónoma, municipios primero y por orden alfabético. */
export function entradasPorComunidad(): { comunidad: (typeof COMUNIDADES)[number]; entradas: EntradaVentanilla[] }[] {
  const rango = (e: EntradaVentanilla) => (e.tipo === "capital" ? 0 : e.tipo === "municipio" ? 1 : 2);
  return COMUNIDADES.map((comunidad) => ({
    comunidad,
    entradas: CATALOGO.filter((entrada) => entrada.ccaa === comunidad.id).sort((a, b) => rango(a) - rango(b) || a.nombre.localeCompare(b.nombre, "es")),
  })).filter((grupo) => grupo.entradas.length > 0);
}

const coincidencia = (texto: string) => porNombre.get(normalizarNombre(texto)) ?? null;

/**
 * Municipio de una ficha. Se prueba el campo municipio (por trozos: «Alcalá de Henares, Madrid») y, como respaldo, los
 * trozos de la dirección (el valor por defecto del geocodificador es «Madrid» aunque la calle sea de otro municipio).
 * Un municipio concreto gana siempre a «Madrid»; sin coincidencia devuelve null.
 */
export function resolverMunicipio(municipioFicha: string | null | undefined, direccion?: string | null): EntradaVentanilla | null {
  const trozos = (texto: string | null | undefined) => (texto ?? "").split(/[,/;()]/).map((parte) => parte.trim()).filter(Boolean);
  const candidatos = [...trozos(municipioFicha), ...trozos(direccion)].map(coincidencia).filter((entrada): entrada is EntradaVentanilla => entrada !== null);
  return candidatos.find((entrada) => entrada.tipo !== "capital") ?? candidatos[0] ?? null;
}

/** Nombre del municipio para el botón cuando no está en el catálogo (el de la ficha, tal cual). */
export function nombreMunicipioFicha(municipioFicha: string | null | undefined): string {
  return (municipioFicha ?? "").trim().slice(0, 80);
}

/** Búsqueda de la sede electrónica de un municipio que aún no está en el catálogo. */
export function enlaceBusquedaSede(nombreMunicipio: string): string {
  const nombre = nombreMunicipio.trim().slice(0, 80) || "Madrid";
  return `https://www.google.com/search?q=${encodeURIComponent(`sede electrónica Ayuntamiento de ${nombre} permiso rodaje ocupación vía pública`)}`;
}

/** Perfil genérico para un municipio que aún no está en el catálogo (sin enlaces propios: se ofrece la búsqueda de su sede). */
export function entradaGenerica(nombreMunicipio: string): EntradaVentanilla {
  const nombre = nombreMunicipioFicha(nombreMunicipio) || "este municipio";
  return {
    id: "generico",
    nombre,
    tipo: "municipio",
    ccaa: "madrid",
    organo: `Ayuntamiento de ${nombre}: registro / sede electrónica`,
    enlaces: [],
    plazos: { viaPublica: plazoGenerico(10), corteOEstacionamiento: plazoGenerico(20) },
    requisitos: ESTANDAR,
    notas: ["Municipio todavía sin ficha en la Ventanilla: confirma plazos, tasas y requisitos con su Ayuntamiento."],
    organismoTramite: "otros",
  };
}

/** Enlace principal de una entrada: sede electrónica, si no portal de rodajes, si no web. */
export function enlacePrincipal(entrada: EntradaVentanilla): EnlaceVentanilla | null {
  return entrada.enlaces.find((e) => e.tipo === "sede") ?? entrada.enlaces.find((e) => e.tipo === "rodajes") ?? entrada.enlaces[0] ?? null;
}

// ---------- Sugerencia de trámite ----------

export interface SugerenciaTramite {
  organismo: OrganismoTramite;
  /** Fecha límite sugerida (YYYY-MM-DD); null si no hay fecha de rodaje. */
  fechaLimite: string | null;
  dias: number;
  fiabilidad: Fiabilidad;
  fuente: string;
  /** Tipo de trámite elegido. */
  caso: "viaPublica" | "corteOEstacionamiento";
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Organismo y fecha límite que se proponen para una ficha: el organismo de la entrada y la fecha de rodaje menos el plazo
 * (corte de calle / estacionamiento o vía pública básica). Sin fecha de rodaje solo se propone el organismo.
 */
export function sugerirTramite(entrada: EntradaVentanilla, opciones: { fechaRodaje?: string | null; corteOEstacionamiento?: boolean } = {}): SugerenciaTramite {
  const caso = opciones.corteOEstacionamiento ? "corteOEstacionamiento" : "viaPublica";
  const plazo = entrada.plazos[caso];
  const fecha = opciones.fechaRodaje && FECHA.test(opciones.fechaRodaje) ? opciones.fechaRodaje : null;
  return {
    organismo: entrada.organismoTramite,
    fechaLimite: fecha ? restarDiasHabiles(fecha, plazo.dias) : null,
    dias: plazo.dias,
    fiabilidad: plazo.fiabilidad,
    fuente: plazo.fuente,
    caso,
  };
}

/** Cambios para `conTramite`: organismo y, si hay fecha de rodaje, fecha límite. No toca el estado ni el expediente. */
export function cambiosDeSugerencia(sugerencia: SugerenciaTramite): { organismo: string; fechaLimite?: string } {
  // Sin fecha de rodaje no se incluye la clave: un valor vacío borraría la fecha límite que ya hubiera.
  return sugerencia.fechaLimite ? { organismo: sugerencia.organismo, fechaLimite: sugerencia.fechaLimite } : { organismo: sugerencia.organismo };
}

export const ETIQUETA_FIABILIDAD: Record<Fiabilidad, string> = {
  documentado: "Documentado",
  orientativo: "Orientativo",
  generico: "Genérico: confirmar",
};
