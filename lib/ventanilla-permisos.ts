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
import { oficinaMadridPorId } from "./oficinas-rodaje-madrid";
import { restarDiasHabiles } from "./plazos-tramitacion";
import type { OrganismoTramite } from "./tramite-permiso";

export const FECHA_VERIFICACION = "2026-12-03";

export type Fiabilidad = "documentado" | "orientativo" | "generico";
export type TipoEntrada = "capital" | "municipio" | "organismo";
export type TipoEnlace = "sede" | "rodajes" | "web";

/** Tipos de titular singular: organismos que mandan sobre un espacio concreto por encima del Ayuntamiento. */
export type Titular = "patrimonio" | "ferroviario" | "metro" | "aeropuerto" | "naturaleza" | "costas" | "cuencas";

export const ETIQUETA_TITULAR: Record<Titular, string> = {
  patrimonio: "Patrimonio Nacional y reales sitios",
  ferroviario: "ADIF / Renfe (estaciones y vías)",
  metro: "Metro de Madrid / CRTM",
  aeropuerto: "AENA (aeropuertos y helipuertos)",
  naturaleza: "Parques Nacionales y espacios naturales",
  costas: "Costas (dominio público marítimo-terrestre)",
  cuencas: "Confederaciones Hidrográficas",
};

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
  /** Si es un organismo especial (titular singular), de qué tipo: se agrupa en «Organismos Especiales y Titulares Singulares». */
  titular?: Titular;
  /** Servicio municipal que atiende los rodajes (solo municipios con datos de Film Madrid o del Ayuntamiento). */
  atencion?: { nombre: string; filmOffice: boolean; departamento: string; telefono: string; email?: string; antelacion: string; como: string };
}

export const COMUNIDADES = [
  { id: "madrid", nombre: "Comunidad de Madrid" },
  { id: "castilla-y-leon", nombre: "Castilla y León" },
  { id: "castilla-la-mancha", nombre: "Castilla-La Mancha" },
  { id: "canarias", nombre: "Canarias" },
  { id: "pais-vasco", nombre: "País Vasco" },
  { id: "estatal", nombre: "Organismos Especiales y Titulares Singulares" },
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

/**
 * Municipio de la Comunidad de Madrid con servicio de rodajes: sede electrónica (Formulario / Sede de Permisos), oficina de rodajes si
 * la hay y contacto, todo desde lib/oficinas-rodaje-madrid.ts (la misma fuente que el directorio de Film Commissions).
 */
function municipioMadrid(id: string, notasExtra: readonly string[] = []): EntradaVentanilla {
  const oficina = oficinaMadridPorId(id);
  if (!oficina) throw new Error(`Falta la oficina de rodajes de ${id}`);
  const enlaceAtencion = oficina.atencion ?? (oficina.filmOffice ? oficina.web : null);
  const enlaces: EnlaceVentanilla[] = [
    { tipo: "sede", etiqueta: oficina.sede.etiqueta, url: oficina.sede.url, http: oficina.sede.http },
    ...(enlaceAtencion ? [{ tipo: "rodajes" as const, etiqueta: oficina.nombreOficina, url: enlaceAtencion.url, http: enlaceAtencion.http }] : []),
    ...(enlaceAtencion && enlaceAtencion.url === oficina.web.url ? [] : [{ tipo: "web" as const, etiqueta: oficina.web.etiqueta, url: oficina.web.url, http: oficina.web.http }]),
    ...(oficina.normativa ? [{ tipo: "web" as const, etiqueta: oficina.normativa.etiqueta, url: oficina.normativa.url, http: oficina.normativa.http }] : []),
  ];
  const base = municipio(id, oficina.nombre, enlaces, oficina.alias, [`Plazo que publica el Ayuntamiento: ${oficina.antelacion}`, ...oficina.notas, ...notasExtra]);
  return {
    ...base,
    atencion: { nombre: oficina.nombreOficina, filmOffice: oficina.filmOffice, departamento: oficina.departamento, telefono: oficina.telefono, ...(oficina.email ? { email: oficina.email } : {}), antelacion: oficina.antelacion, como: oficina.como },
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

const FUENTE_CUENCA = `Sin plazo publicado: se toma como referencia el criterio de la ${GUIA} para la Confederación del Tajo (1 mes; 2 meses con pantalanes o vehículos al agua)`;

/** Confederación Hidrográfica (dominio público hidráulico: ríos, embalses y riberas). */
function cuenca(id: string, nombre: string, organo: string, enlaces: readonly EnlaceVentanilla[], notas: readonly string[]): EntradaVentanilla {
  return {
    id, nombre, tipo: "organismo", ccaa: "estatal", titular: "cuencas", organo, enlaces,
    plazos: {
      viaPublica: { dias: 20, fiabilidad: "orientativo", fuente: FUENTE_CUENCA },
      corteOEstacionamiento: { dias: 40, fiabilidad: "orientativo", fuente: FUENTE_CUENCA },
    },
    requisitos: ["Solicitud de autorización de uso del dominio público hidráulico (en línea o en sus oficinas)", "Informes técnicos si hay pantalanes o vehículos al agua", "Seguro de responsabilidad civil y memoria del rodaje"],
    notas: [...notas, "Suele convivir con el permiso de Medio Ambiente y el del Ayuntamiento si el terreno es público."],
    organismoTramite: "naturaleza",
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
  municipioMadrid("alcala-de-henares"),
  municipioMadrid("alcobendas", ["Gran parte de los terrenos junto al aeropuerto pertenecen a AENA, al Ministerio o a los Ayuntamientos de Alcobendas y Madrid."]),
  municipio("alcorcon", "Alcorcón", [web("https://www.ayto-alcorcon.es")]),
  municipioMadrid("aranjuez"),
  municipioMadrid("boadilla-del-monte"),
  municipioMadrid("chinchon"),
  municipioMadrid("colmenar-viejo"),
  municipio("coslada", "Coslada", [web("https://www.coslada.es")]),
  municipioMadrid("el-escorial"),
  municipio("fuenlabrada", "Fuenlabrada", [sede("https://sede.ayto-fuenlabrada.es"), web("https://www.ayto-fuenlabrada.es")]),
  municipioMadrid("getafe"),
  municipioMadrid("las-rozas"),
  municipioMadrid("leganes"),
  municipio("majadahonda", "Majadahonda", [sede("https://sede.majadahonda.org"), web("https://www.majadahonda.org")]),
  municipio("manzanares-el-real", "Manzanares el Real", [web("https://manzanareselreal.es")], [], ["Dentro del Parque Regional de la Cuenca Alta del Manzanares y junto al embalse (Canal de Isabel II): suma esos trámites."]),
  municipioMadrid("mostoles"),
  municipio("navalcarnero", "Navalcarnero", [sede("https://sede.navalcarnero.es"), web("https://www.navalcarnero.es")]),
  municipio("parla", "Parla", [web("https://www.ayuntamientoparla.es")]),
  municipioMadrid("patones"),
  municipio("pinto", "Pinto", [web("https://www.ayto-pinto.es")]),
  municipioMadrid("pozuelo-de-alarcon"),
  municipio("rascafria", "Rascafría", [web("https://www.rascafria.org")], [], ["Parque Natural de Peñalara y Monasterio de El Paular cercanos: puede intervenir Medio Ambiente."]),
  municipioMadrid("rivas-vaciamadrid", ["Parte del término está en el Parque Regional del Sureste (Medio Ambiente)."]),
  municipioMadrid("san-lorenzo-de-el-escorial"),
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

  // Los organismos especiales (titulares singulares) están al final de la lista, tras los de Madrid.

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
    titular: "patrimonio",
    organo: "Patrimonio Nacional (departamento de Comunicación): solicitud de rodaje en palacios, monasterios y reales sitios",
    enlaces: [
      { tipo: "rodajes", etiqueta: "Solicitud de rodaje en espacios de Patrimonio Nacional", url: "https://www.patrimonionacional.es/rodajes-en-espacios-de-patrimonio-nacional", http: 200 },
      { tipo: "web", etiqueta: "Web oficial", url: "https://www.patrimonionacional.es", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 30, fiabilidad: "orientativo", fuente: "Plazo de 30 días hábiles que Patrimonio Nacional indica para el Palacio Real; otros reales sitios pueden diferir" },
      corteOEstacionamiento: { dias: 30, fiabilidad: "orientativo", fuente: "Igual que el trámite general de filmación" },
    },
    requisitos: ["Formulario de solicitud de rodaje (en su portal): el departamento de Comunicación valora la solicitud y responde", "Leer las bases de rodaje que publica el propio portal", "Seguro de responsabilidad civil", "Plan de rodaje y listado de equipo"],
    notas: [
      "Cubre el Palacio Real de Madrid, el Palacio Real de El Pardo, los Reales Sitios de Aranjuez, San Lorenzo de El Escorial y La Granja de San Ildefonso, y otros monasterios y palacios que gestiona.",
      "Contacto para dudas de autorizaciones audiovisuales: comunicacion@patrimonionacional.es.",
      "Aplica tarifas y condiciones de conservación estrictas.",
      "El Ayuntamiento del municipio sigue mandando sobre la vía pública de los alrededores (aparcamiento, cortes).",
    ],
    organismoTramite: "patrimonio",
  },
  {
    id: "adif",
    nombre: "ADIF",
    tipo: "organismo",
    ccaa: "estatal",
    titular: "ferroviario",
    organo: "ADIF (estaciones, vías e instalaciones: acreditación del equipo y acceso de camiones) y Renfe (trenes y Cercanías)",
    enlaces: [
      { tipo: "web", etiqueta: "ADIF · web oficial", url: "https://www.adif.es", http: 403 },
      { tipo: "web", etiqueta: "Renfe · web oficial", url: "https://www.renfe.com/es/es", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 40, fiabilidad: "orientativo", fuente: "ADIF no publica plazo: se aplica la prudencia de 2 meses que piden otros operadores de transporte" },
      corteOEstacionamiento: { dias: 40, fiabilidad: "orientativo", fuente: "ADIF no publica plazo: se aplica la prudencia de 2 meses" },
    },
    requisitos: ["Carta de solicitud con descripción del rodaje", "Listado de personal para la acreditación", "Seguro de responsabilidad civil"],
    notas: [
      "Estaciones, andenes, vías e instalaciones ferroviarias: ADIF. Si ruedas dentro de un tren o en Cercanías, el material móvil se gestiona con Renfe.",
      "Genera costes de seguridad y logística por el tránsito de personal.",
      "No hay un formulario público único comprobado: pregunta por el canal de solicitudes audiovisuales en la web de cada operador.",
    ],
    organismoTramite: "transporte",
  },
  {
    id: "metro-de-madrid",
    nombre: "Metro de Madrid",
    tipo: "organismo",
    ccaa: "madrid",
    titular: "metro",
    organo: "Departamento Comercial de Metro de Madrid; el Consorcio Regional de Transportes (CRTM) coordina intercambiadores y red de transporte público",
    enlaces: [
      { tipo: "web", etiqueta: "Metro de Madrid · web oficial", url: "https://www.metromadrid.es", http: 200 },
      { tipo: "web", etiqueta: "CRTM · Consorcio Regional de Transportes", url: "https://www.crtm.es", http: 200 },
      { tipo: "rodajes", etiqueta: "Film Madrid: orientación sobre rodajes en el Metro", url: "https://filmmadrid.com", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 40, fiabilidad: "orientativo", fuente: `Metro no publica plazo; Metro Ligero pide 2 meses (${GUIA})` },
      corteOEstacionamiento: { dias: 40, fiabilidad: "orientativo", fuente: `Metro no publica plazo; Metro Ligero pide 2 meses (${GUIA})` },
    },
    requisitos: ["Solicitud al Departamento Comercial", "Seguro de responsabilidad civil", "Acordar franja horaria y número de personas del equipo"],
    notas: [
      "Cubre estaciones, andenes, trenes y cocheras de Metro; los intercambiadores de transporte los coordina el CRTM.",
      "Solo se rueda con las instalaciones fuera de servicio: aproximadamente de 01:00 a 06:00.",
      "Tarifas según franja y volumen; los coches parados en cocheras salen más baratos.",
      "Comunícalo aunque la cámara esté en la calle y los actores solo entren o salgan de la estación.",
      "El portal de Metro no publica un formulario de rodajes comprobable: pide el canal al Departamento Comercial o a Film Madrid.",
    ],
    organismoTramite: "transporte",
  },
  {
    id: "aena",
    nombre: "AENA",
    tipo: "organismo",
    ccaa: "estatal",
    titular: "aeropuerto",
    organo: "AENA: aeropuertos y helipuertos de su red (autorización de rodajes y acreditación de equipo y vehículos en zona aeroportuaria)",
    enlaces: [{ tipo: "web", etiqueta: "AENA · web oficial", url: "https://www.aena.es", http: 200 }],
    plazos: {
      viaPublica: { dias: 40, fiabilidad: "orientativo", fuente: "AENA no publica plazo comprobado: se aplica la prudencia de 2 meses que piden otros operadores de transporte (ADIF, Metro)" },
      corteOEstacionamiento: { dias: 40, fiabilidad: "orientativo", fuente: "AENA no publica plazo comprobado: se aplica la prudencia de 2 meses" },
    },
    requisitos: ["Solicitud al aeropuerto o helipuerto concreto con descripción del rodaje y fechas", "Listado de personas y vehículos para la acreditación de seguridad", "Seguro de responsabilidad civil"],
    notas: [
      "Cubre los terminales, plataformas y accesos de los aeropuertos de AENA (Adolfo Suárez Madrid-Barajas y los de Canarias y País Vasco) y sus helipuertos.",
      "Parte de los terrenos de alrededor son de AENA, del Ministerio o del Ayuntamiento: identifica el titular antes de pedir.",
      "Los drones necesitan además permisos de AESA y no se pueden volar cerca de un aeropuerto sin autorización.",
    ],
    organismoTramite: "transporte",
  },
  {
    id: "parques-nacionales",
    nombre: "Parques Nacionales",
    tipo: "organismo",
    ccaa: "estatal",
    titular: "naturaleza",
    organo: "Organismo Autónomo Parques Nacionales y dirección de cada Parque Nacional; espacios naturales protegidos autonómicos: su consejería de Medio Ambiente",
    enlaces: [
      { tipo: "web", etiqueta: "Parques Nacionales (MITECO)", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/", http: 200 },
      { tipo: "web", etiqueta: "Sierra de Guadarrama", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/guadarrama.html", http: 200 },
      { tipo: "web", etiqueta: "Picos de Europa", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/picos-europa.html", http: 200 },
      { tipo: "web", etiqueta: "Teide", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/teide.html", http: 200 },
      { tipo: "web", etiqueta: "Timanfaya", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/timanfaya.html", http: 200 },
      { tipo: "web", etiqueta: "Garajonay", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/garajonay.html", http: 200 },
      { tipo: "web", etiqueta: "Tablas de Daimiel", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/daimiel.html", http: 200 },
      { tipo: "web", etiqueta: "Cabañeros", url: "https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/cabaneros.html", http: 200 },
      { tipo: "web", etiqueta: "Urdaibai (Reserva de la Biosfera, Gobierno Vasco)", url: "https://www.euskadi.eus/urdaibai/", http: 200 },
    ],
    plazos: {
      viaPublica: { dias: 25, fiabilidad: "orientativo", fuente: `Sin plazo único publicado: se toman las 5 semanas que ${GUIA} recomienda para espacios protegidos` },
      corteOEstacionamiento: { dias: 25, fiabilidad: "orientativo", fuente: "Igual que el trámite general" },
    },
    requisitos: ["Solicitud de autorización de filmación al Parque Nacional (o a la consejería de Medio Ambiente si es un espacio autonómico)", "Seguro de responsabilidad civil", "Memoria con zonas, horarios, equipo y vehículos"],
    notas: [
      "Parques de la lista: Sierra de Guadarrama (Madrid y Segovia), Picos de Europa (León, Asturias y Cantabria), Teide, Garajonay y Timanfaya (Canarias), Tablas de Daimiel y Cabañeros (Castilla-La Mancha).",
      "Urdaibai es Reserva de la Biosfera (no Parque Nacional): la autorización depende del Gobierno Vasco (su web explica el espacio y a quién dirigirse).",
      "Cada parque aplica sus condiciones según época, flora y fauna: pregunta a la dirección del parque por el canal de solicitudes de filmación.",
      "En la Comunidad de Madrid, los demás espacios protegidos se tramitan en Medio Ambiente (ver «Comunidad de Madrid · Medio Ambiente / Carreteras»).",
    ],
    organismoTramite: "naturaleza",
  },
  {
    id: "demarcacion-de-costas",
    nombre: "Demarcación de Costas",
    tipo: "organismo",
    ccaa: "estatal",
    titular: "costas",
    organo: "Dirección General de la Costa y el Mar (MITECO) y sus Demarcaciones y Servicios Periféricos de Costas: dominio público marítimo-terrestre (playas, acantilados, paseos marítimos)",
    enlaces: [
      { tipo: "web", etiqueta: "Costas · DG de la Costa y el Mar (MITECO)", url: "https://www.miteco.gob.es/es/costas/", http: 200 },
      { tipo: "sede", etiqueta: "Sede electrónica del MITECO", url: "https://sede.miteco.gob.es", http: 302 },
    ],
    plazos: {
      viaPublica: { dias: 20, fiabilidad: "orientativo", fuente: "Costas no publica un plazo único: se aplica la prudencia de 1 mes hábil que piden otras administraciones" },
      corteOEstacionamiento: { dias: 20, fiabilidad: "orientativo", fuente: "Igual que el trámite general" },
    },
    requisitos: ["Solicitud de autorización de uso del dominio público marítimo-terrestre", "Seguro de responsabilidad civil", "Plano de ocupación y memoria del rodaje"],
    notas: [
      "Aplica en toda la costa: Canarias, Cantábrico (País Vasco) y cualquier rodaje en playa, acantilado o paseo marítimo.",
      "Los puertos deportivos y de interés general son de la autoridad portuaria o de la comunidad autónoma: confirma el titular.",
      "Los ayuntamientos costeros pueden gestionar además la ocupación de paseos y accesos.",
    ],
    organismoTramite: "naturaleza",
  },
  {
    id: "confederacion-hidrografica-del-tajo",
    nombre: "Confederación Hidrográfica del Tajo",
    tipo: "organismo",
    ccaa: "estatal",
    titular: "cuencas",
    organo: "Confederación Hidrográfica del Tajo (dominio público hidráulico: ríos, embalses, riberas y cauces)",
    enlaces: [
      { tipo: "web", etiqueta: "Web oficial", url: "https://www.chtajo.es", http: 200 },
      { tipo: "sede", etiqueta: "Sede electrónica (MITECO)", url: "https://sede.miteco.gob.es", http: 302 },
    ],
    plazos: {
      viaPublica: { dias: 20, fiabilidad: "documentado", fuente: `${GUIA}: al menos 1 mes con intervención mínima` },
      corteOEstacionamiento: { dias: 40, fiabilidad: "documentado", fuente: `${GUIA}: 2 meses con pantalanes, vehículos al agua e informes técnicos` },
    },
    requisitos: ["Instancia con modelo propio (en línea o en sus oficinas), sin coste", "Informes técnicos si hay pantalanes o vehículos al agua", "Normativa ambiental y de preservación de especies"],
    notas: ["Suele convivir con el permiso de Medio Ambiente y el del Ayuntamiento si el terreno es público."],
    organismoTramite: "naturaleza",
  },
  cuenca("confederacion-hidrografica-del-duero", "Confederación Hidrográfica del Duero", "Confederación Hidrográfica del Duero (ríos, embalses y riberas de la cuenca del Duero: Castilla y León)", [
    { tipo: "web", etiqueta: "Web oficial", url: "https://www.chduero.es", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica (MITECO)", url: "https://sede.miteco.gob.es", http: 302 },
  ], ["Cubre la mayor parte de Castilla y León; el norte de León es de otras demarcaciones y partes de Ávila y Segovia son del Tajo."]),
  cuenca("confederacion-hidrografica-del-guadiana", "Confederación Hidrográfica del Guadiana", "Confederación Hidrográfica del Guadiana (ríos, embalses y humedales de la cuenca del Guadiana: Ciudad Real y su entorno)", [
    { tipo: "web", etiqueta: "Web oficial", url: "https://www.chguadiana.es", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica (MITECO)", url: "https://sede.miteco.gob.es", http: 302 },
  ], ["Tablas de Daimiel y Cabañeros están en su cuenca: además del dominio hidráulico, el Parque Nacional exige su propia autorización."]),
  cuenca("confederacion-hidrografica-del-ebro", "Confederación Hidrográfica del Ebro", "Confederación Hidrográfica del Ebro (ríos, embalses y riberas de la cuenca del Ebro: Álava, La Rioja, Navarra, Aragón y partes de Burgos y Soria)", [
    { tipo: "web", etiqueta: "Web oficial", url: "https://www.chebro.es", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica (MITECO)", url: "https://sede.miteco.gob.es", http: 302 },
  ], ["En el País Vasco cubre sobre todo Álava; Bizkaia y Gipuzkoa son de la Confederación del Cantábrico."]),
  cuenca("confederacion-hidrografica-del-cantabrico", "Confederación Hidrográfica del Cantábrico", "Confederación Hidrográfica del Cantábrico (ríos y riberas de la vertiente cantábrica: Bizkaia, Gipuzkoa y norte de Castilla y León)", [
    { tipo: "web", etiqueta: "Dominio público hidráulico (MITECO)", url: "https://www.miteco.gob.es/es/agua/temas/delimitacion-y-restauracion-del-dominio-publico-hidraulico.html", http: 200 },
    { tipo: "sede", etiqueta: "Sede electrónica (MITECO)", url: "https://sede.miteco.gob.es", http: 302 },
  ], ["Su web propia no respondió en la última comprobación: se enlaza la información de dominio público hidráulico del MITECO y su sede. Busca el portal del organismo antes de presentar.", "En las cuencas internas del País Vasco el titular puede ser la Agencia Vasca del Agua (URA): confirma el titular del tramo."]),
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

/** Organismos Especiales y Titulares Singulares, agrupados por tipo de titular (en el orden de ETIQUETA_TITULAR). */
export function organismosEspeciales(): { titular: Titular; etiqueta: string; entradas: EntradaVentanilla[] }[] {
  return (Object.keys(ETIQUETA_TITULAR) as Titular[])
    .map((titular) => ({ titular, etiqueta: ETIQUETA_TITULAR[titular], entradas: CATALOGO.filter((entrada) => entrada.titular === titular).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")) }))
    .filter((grupo) => grupo.entradas.length > 0);
}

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

/** Enlace directo de solicitud de un organismo especial: su portal de rodajes, si no su sede electrónica, si no su web. */
export function enlaceSolicitud(entrada: EntradaVentanilla): EnlaceVentanilla | null {
  return entrada.enlaces.find((e) => e.tipo === "rodajes") ?? entrada.enlaces.find((e) => e.tipo === "sede") ?? entrada.enlaces[0] ?? null;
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

// ---------- Accesos de la ficha ----------

export interface AccesosEntrada {
  /** «Film Office / Atención a rodajes»: la oficina que asesora. `propia` = hay una film office o servicio de rodajes declarado. */
  filmOffice: { etiqueta: string; url: string; propia: boolean } | null;
  /** «Formulario / Sede Electrónica de Permisos»: dónde se presenta la solicitud. */
  sede: EnlaceVentanilla | null;
  /** Servicio municipal que atiende los rodajes (departamento y contacto), si se conoce. */
  contacto: { departamento: string; telefono: string; email?: string } | null;
}

/** Los dos accesos que se muestran siempre juntos en el bloque de Permisos de una ficha. */
export function accesosDeEntrada(entrada: EntradaVentanilla): AccesosEntrada {
  const rodajes = entrada.enlaces.find((enlace) => enlace.tipo === "rodajes");
  const web = entrada.enlaces.find((enlace) => enlace.tipo === "web");
  const filmOffice = rodajes
    ? { etiqueta: rodajes.etiqueta, url: rodajes.url, propia: true }
    : entrada.atencion && web
      ? { etiqueta: entrada.atencion.nombre, url: web.url, propia: false }
      : null;
  const contacto = entrada.atencion ? { departamento: entrada.atencion.departamento, telefono: entrada.atencion.telefono, ...(entrada.atencion.email ? { email: entrada.atencion.email } : {}) } : null;
  return { filmOffice, sede: entrada.enlaces.find((enlace) => enlace.tipo === "sede") ?? null, contacto };
}

// ---------- Detección de organismos especiales (titulares singulares) ----------

/** Palabras (ya sin acentos ni signos, en minúsculas) que delatan un titular singular en el título, el tipo de espacio o las notas. */
const REGLAS_TITULAR: readonly { titular: Titular; patron: RegExp }[] = [
  { titular: "patrimonio", patron: /\b(patrimonio nacional|patrimonio historico|patrimonio real|real sitio|reales sitios|palacio real|real monasterio|monasterio|el pardo|la granja de san ildefonso)\b/ },
  { titular: "ferroviario", patron: /\b(adif|renfe|ferrocarril|ferroviari[oa]s?|cercanias|apeadero|estacion de (tren|trenes|ferrocarril|cercanias|atocha|chamartin)|estacion ferroviaria|via del tren|vias del tren|atocha|chamartin)\b/ },
  { titular: "metro", patron: /\b(metro|metro ligero|crtm|intercambiador|intercambiadores|anden|andenes|tranvia)\b/ },
  { titular: "aeropuerto", patron: /\b(aeropuerto|aeropuertos|helipuerto|helipuertos|aena|barajas)\b/ },
  { titular: "naturaleza", patron: /\b(parque nacional|parque natural|parque regional|espacio natural|espacios naturales|reserva natural|reserva de la biosfera|sierra de guadarrama|guadarrama|picos de europa|teide|timanfaya|garajonay|tablas de daimiel|cabaneros|urdaibai|penalara|monfrague)\b/ },
  { titular: "costas", patron: /\b(playa|playas|acantilado|acantilados|costa|costas|puerto deportivo|paseo maritimo|cala|calas|faro|dunas|dominio publico maritimo)\b/ },
  { titular: "cuencas", patron: /\b(rio|rios|embalse|embalses|pantano|riberas|cauce|presa|humedal|laguna|lagunas|arroyo|confederacion hidrografica)\b/ },
];

/** Tipo de organismo elegido en el selector del gestor de permisos → titulares que sugiere. */
const SELECTOR_A_TITULARES: Record<string, readonly Titular[]> = {
  patrimonio: ["patrimonio"],
  transporte: ["ferroviario", "metro", "aeropuerto"],
  naturaleza: ["naturaleza", "costas", "cuencas"],
};

const CUENCA = (nombre: string) => `confederacion-hidrografica-del-${nombre}`;
/** Confederaciones por provincia (id de lib/territorio.ts). Canarias no tiene: sus aguas las llevan los Consejos Insulares. */
const CUENCAS_POR_UNIDAD: Record<string, readonly string[]> = {
  madrid: [CUENCA("tajo")],
  toledo: [CUENCA("tajo")],
  guadalajara: [CUENCA("tajo")],
  cuenca: [CUENCA("tajo")],
  "ciudad-real": [CUENCA("guadiana")],
  avila: [CUENCA("duero"), CUENCA("tajo")],
  segovia: [CUENCA("duero"), CUENCA("tajo")],
  salamanca: [CUENCA("duero"), CUENCA("tajo")],
  valladolid: [CUENCA("duero")],
  zamora: [CUENCA("duero")],
  soria: [CUENCA("duero"), CUENCA("ebro")],
  palencia: [CUENCA("duero"), CUENCA("cantabrico")],
  leon: [CUENCA("duero"), CUENCA("cantabrico")],
  burgos: [CUENCA("duero"), CUENCA("ebro"), CUENCA("cantabrico")],
  alava: [CUENCA("ebro"), CUENCA("cantabrico")],
  bizkaia: [CUENCA("cantabrico")],
  gipuzkoa: [CUENCA("cantabrico")],
  "gran-canaria": [],
  lanzarote: [],
  fuerteventura: [],
  tenerife: [],
  "la-palma": [],
  "la-gomera": [],
  "el-hierro": [],
};

/** La palabra detectada tal como se escribió en la ficha (con sus acentos), para citarla al usuario. */
function palabraOriginal(texto: string, normalizada: string): string {
  const trozos = texto.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const n = normalizada.split(" ").length;
  for (let i = 0; i + n <= trozos.length; i++) {
    const candidata = trozos.slice(i, i + n).join(" ");
    if (normalizarNombre(candidata) === normalizada) return candidata.toLowerCase();
  }
  return normalizada;
}

export interface SugerenciaOrganismoEspecial {
  titular: Titular;
  etiqueta: string;
  /** Organismos concretos que se sugieren (para ríos y embalses, las confederaciones de su provincia). */
  entradas: EntradaVentanilla[];
  /** Por qué se sugiere: palabra detectada en la ficha o tipo elegido en el selector de organismo. */
  origen: "ficha" | "selector";
  palabra?: string;
}

/**
 * Organismos especiales que conviene consultar para una ficha: los que delatan su título, tipo de espacio o notas
 * (patrimonio histórico / real sitio, estación o metro, aeropuerto, parque natural, río o embalse, costa o playa) y los que
 * corresponden al tipo de organismo elegido en el selector. Sin red ni estado: solo reglas sobre texto.
 */
export function organismosEspecialesSugeridos(opciones: { texto?: string | null; organismoElegido?: string | null; comunidad?: string | null; unidad?: string | null }): SugerenciaOrganismoEspecial[] {
  const texto = normalizarNombre(opciones.texto ?? "");
  const encontrados = new Map<Titular, { origen: "ficha" | "selector"; palabra?: string }>();
  for (const regla of REGLAS_TITULAR) {
    const coincidencia = regla.patron.exec(texto);
    if (coincidencia) encontrados.set(regla.titular, { origen: "ficha", palabra: palabraOriginal(opciones.texto ?? "", coincidencia[0]) });
  }
  for (const titular of SELECTOR_A_TITULARES[opciones.organismoElegido ?? ""] ?? []) {
    if (!encontrados.has(titular)) encontrados.set(titular, { origen: "selector" });
  }
  const sugerencias: SugerenciaOrganismoEspecial[] = [];
  for (const titular of Object.keys(ETIQUETA_TITULAR) as Titular[]) {
    const motivo = encontrados.get(titular);
    if (!motivo) continue;
    // Metro de Madrid solo opera en la Comunidad de Madrid.
    if (titular === "metro" && opciones.comunidad && opciones.comunidad !== "madrid") continue;
    const cuencas = titular === "cuencas" && opciones.unidad ? CUENCAS_POR_UNIDAD[opciones.unidad] : undefined;
    const entradas = CATALOGO.filter((entrada) => entrada.titular === titular && (!cuencas || cuencas.includes(entrada.id)));
    if (entradas.length === 0) continue;
    sugerencias.push({ titular, etiqueta: ETIQUETA_TITULAR[titular], entradas, ...motivo });
  }
  return sugerencias;
}


export const ETIQUETA_FIABILIDAD: Record<Fiabilidad, string> = {
  documentado: "Documentado",
  orientativo: "Orientativo",
  generico: "Genérico: confirmar",
};
