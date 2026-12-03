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
}

export const COMUNIDADES = [
  { id: "madrid", nombre: "Comunidad de Madrid" },
  { id: "estatal", nombre: "Organismos estatales y supramunicipales" },
] as const;

const ESTANDAR = ["Seguro de responsabilidad civil de la producción", "Plano de ocupación (vehículos, equipo, reservas de estacionamiento)", "Memoria del rodaje (fechas, horarios, equipo y vehículos)"] as const;

const GUIA = "Guía rápida para localizadores · Film Madrid";
const PERFIL = "Perfil genérico: confirma el plazo con el Ayuntamiento";

const plazoGenerico = (dias: number): PlazoVentanilla => ({ dias, fiabilidad: "generico", fuente: PERFIL });

const web = (url: string, http: EnlaceVentanilla["http"] = 200, etiqueta = "Web municipal"): EnlaceVentanilla => ({ tipo: "web", etiqueta, url, http });
const sede = (url: string, http: EnlaceVentanilla["http"] = 200): EnlaceVentanilla => ({ tipo: "sede", etiqueta: "Sede electrónica", url, http });

function municipio(id: string, nombre: string, enlaces: readonly EnlaceVentanilla[], alias: readonly string[] = [], notas: readonly string[] = []): EntradaVentanilla {
  return {
    id,
    nombre,
    tipo: "municipio",
    ccaa: "madrid",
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

  // ---- Organismos supramunicipales ----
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
