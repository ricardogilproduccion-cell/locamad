// Directorio de Film Commissions oficiales por comunidad autónoma: territorio, ámbito, puntos clave y enlace oficial.
// Datos y lógica puros. Es información INTERNA de producción: ninguna superficie de cliente la importa (hay una prueba).
//
// Honestidad de los datos
//  - Cada enlace se comprobó con una petición real el día `FECHA_VERIFICACION_FC` (`http`: código recibido).
//  - Los «puntos clave» son los que la propia film commission publica en su web (permisos, catálogo, incentivos). No se
//    inventan cifras: los porcentajes de incentivos se citan «según su web» y cambian con las leyes, así que hay que confirmar
//    su vigencia con la oficina antes de presupuestar.
import { OFICINAS_RODAJE_MADRID, type OficinaRodajeMadrid } from "./oficinas-rodaje-madrid";
import { comunidadPorId, esMadridCapital, normalizarTerritorio, territorioDe, type ComunidadId, type DatosTerritorio } from "./territorio";

export const FECHA_VERIFICACION_FC = "2026-12-03";

export type AmbitoFilmCommission = "autonomico" | "provincial" | "insular" | "municipal";
export type TipoPunto = "permisos" | "catalogo" | "incentivos" | "servicios";

export interface PuntoClave {
  tipo: TipoPunto;
  texto: string;
}

export interface FilmCommission {
  id: string;
  nombre: string;
  comunidad: ComunidadId;
  /** Provincia o isla (id de lib/territorio.ts) si el ámbito es menor que la comunidad. */
  unidad?: string;
  ambito: AmbitoFilmCommission;
  /** Territorio que cubre, en texto. */
  territorio: string;
  puntos: readonly PuntoClave[];
  enlace: { url: string; http: 200 | 302 | 403 };
  /** El enlace es la página de la red regional (no una web propia de la oficina). */
  enlaceDeRed?: boolean;
  /** Municipios que cubre (solo las oficinas municipales de la Comunidad de Madrid, que comparten provincia). */
  municipios?: readonly string[];
  /** Acción «Film Office / Atención a rodajes»: true si hay oficina de rodajes municipal propia; false si el Ayuntamiento atiende por un departamento. */
  filmOffice?: boolean;
  /** Contacto del servicio municipal que atiende los rodajes. */
  contacto?: { departamento: string; telefono: string; email?: string };
  /** Acción «Formulario / Sede Electrónica de Permisos»: enlace directo a la sede oficial del trámite. */
  permisos?: { etiqueta: string; url: string; http: 200 | 302 | 403 };
  /** Normativa específica (ordenanza de rodajes). */
  normativa?: { etiqueta: string; url: string; http: 200 | 302 | 403 };
}

const f = (
  id: string,
  nombre: string,
  comunidad: ComunidadId,
  ambito: AmbitoFilmCommission,
  territorio: string,
  url: string,
  puntos: readonly PuntoClave[],
  extra: Partial<Pick<FilmCommission, "unidad" | "enlaceDeRed" | "filmOffice" | "permisos">> = {},
): FilmCommission => ({ id, nombre, comunidad, ambito, territorio, puntos, enlace: { url, http: 200 }, ...extra });

const p = (tipo: TipoPunto, texto: string): PuntoClave => ({ tipo, texto });

/** Oficina municipal de rodajes de la Comunidad de Madrid, a partir de los datos compartidos con la Ventanilla de Permisos. */
function oficinaMunicipalMadrid(o: OficinaRodajeMadrid): FilmCommission {
  const enlace = o.atencion ?? o.web;
  return {
    id: `oficina-${o.id}`,
    nombre: o.nombreOficina,
    comunidad: "madrid",
    unidad: "madrid",
    ambito: "municipal",
    territorio: o.nombre,
    puntos: [
      p("permisos", `${o.como} ${o.antelacion}`),
      p("servicios", o.filmOffice ? "Oficina o servicio de rodajes del propio Ayuntamiento: asesora y atiende al equipo de producción." : o.notas[0]),
      ...o.notas.slice(o.filmOffice ? 0 : 1).map((nota) => p("servicios", nota)),
    ],
    enlace: { url: enlace.url, http: enlace.http },
    municipios: o.alias,
    filmOffice: o.filmOffice,
    contacto: { departamento: o.departamento, telefono: o.telefono, ...(o.email ? { email: o.email } : {}) },
    permisos: { etiqueta: o.sede.etiqueta, url: o.sede.url, http: o.sede.http },
    ...(o.normativa ? { normativa: o.normativa } : {}),
  };
}

export const FILM_COMMISSIONS: readonly FilmCommission[] = [
  // ---- Comunidad de Madrid ----
  f("madrid-film-office", "Madrid Film Office", "madrid", "municipal", "Ciudad de Madrid", "https://madridfilmoffice.com", [
    p("permisos", "Oficina de Rodajes del Ayuntamiento: canal único para los permisos de rodaje en la vía pública de la capital."),
    p("servicios", "Gestiona también la M-30 y coordina parques, mobiliario urbano y Policía Municipal."),
  ], { unidad: "madrid", filmOffice: true, permisos: { etiqueta: "Sede electrónica del Ayuntamiento de Madrid", url: "https://sede.madrid.es", http: 403 } }),
  f("film-madrid", "Film Madrid", "madrid", "autonomico", "Comunidad de Madrid", "https://filmmadrid.com", [
    p("catalogo", "Catálogo en línea de localizaciones y empresas de la región, con alta de nuevas localizaciones."),
    p("permisos", "Reúne los enlaces a los Ayuntamientos y a los registros en línea de las consejerías; asesora, pero el permiso lo concede cada administración."),
    p("servicios", "Oficina de Promoción de Rodajes de la Comunidad de Madrid: registro de proyectos y acompañamiento."),
  ], { unidad: "madrid" }),
  // Oficinas y servicios municipales de rodajes de la Comunidad de Madrid, tras Film Madrid y Madrid Film Office. El orden es el
  // del directorio: Alcalá, Aranjuez, Las Rozas, Pozuelo, Boadilla, Colmenar Viejo, San Lorenzo, El Escorial, Chinchón, Patones,
  // Rivas, Alcobendas, Getafe, Leganés y Móstoles.
  ...OFICINAS_RODAJE_MADRID.map(oficinaMunicipalMadrid),

  // ---- Castilla y León ----
  f("castilla-y-leon-film-commission", "Castilla y León Film Commission", "castilla-y-leon", "autonomico", "Castilla y León (nueve provincias)", "https://castillayleonfilm.com", [
    p("permisos", "Publica las condiciones generales de rodaje por provincia y cómo pedir autorización en carreteras estatales y de la red provincial."),
    p("catalogo", "Catálogo de localizaciones de la región y formulario para dar de alta nuevas."),
    p("incentivos", "Explica las deducciones fiscales estatales para producciones nacionales e internacionales y las ayudas autonómicas que la Consejería convoca cada año."),
    p("servicios", "Coordina la red de film offices provinciales y locales; depende de la Consejería de Cultura, Turismo y Deporte."),
  ]),
  f("salamanca-film-commission", "Salamanca Film Commission", "castilla-y-leon", "provincial", "Salamanca (ciudad y provincia)", "https://salamancafilmcommission.com", [
    p("catalogo", "Localizaciones únicas, mapa y buscador."),
    p("servicios", "Oficina en la Plaza Mayor: presentación de servicios, preguntas frecuentes y red de film commissions de España."),
  ], { unidad: "salamanca" }),
  f("burgos-film-commission", "Burgos Film Commission", "castilla-y-leon", "provincial", "Burgos (ciudad y provincia)", "https://burgosfilmcommission.org", [
    p("catalogo", "Localizaciones de Burgos ciudad y lugares únicos, con opción de proponer una localización."),
    p("servicios", "Directorio de profesionales y rutas de turismo de cine."),
  ], { unidad: "burgos" }),
  f("segovia-film-office", "Segovia Film Office (Prodestur)", "castilla-y-leon", "provincial", "Segovia (ciudad y provincia)", "https://www.prodestursegovia.es/prodestur", [
    p("servicios", "La Film Commission de Castilla y León la incluye en su red de oficinas; el enlace es la web de Prodestur Segovia."),
  ], { unidad: "segovia" }),
  f("valladolid-film-office", "Valladolid Film Office", "castilla-y-leon", "municipal", "Valladolid", "https://castillayleonfilm.com/en/network-of-film-offices/", [
    p("servicios", "Figura en la red oficial de oficinas de Castilla y León (el enlace es esa página de red, que lista las oficinas y sus contactos)."),
  ], { unidad: "valladolid", enlaceDeRed: true }),
  f("avila-film-office", "Ávila Film Office", "castilla-y-leon", "municipal", "Ávila", "https://www.avilaturismo.com/informacion/profesionales", [
    p("servicios", "Área profesional del portal de turismo de Ávila, con la oficina de rodajes de la ciudad."),
  ], { unidad: "avila" }),

  // ---- Castilla-La Mancha ----
  f("castilla-la-mancha-film-commission", "Castilla-La Mancha Film Commission", "castilla-la-mancha", "autonomico", "Castilla-La Mancha (Toledo, Cuenca, Guadalajara, Albacete y Ciudad Real)", "https://www.filmclm.com", [
    p("permisos", "Ventanilla única del Gobierno regional: tramita permisos y autorizaciones y coordina visitas a localizaciones."),
    p("catalogo", "Catálogo en línea de localizaciones, equipo, empresas y trabajos, con Red de Municipios de Cine."),
    p("servicios", "Cubre las cinco provincias: no hay oficinas provinciales propias que figuren en su web."),
  ]),

  // ---- Canarias ----
  f("canary-islands-film", "Canary Islands Film", "canarias", "autonomico", "Archipiélago canario", "https://canaryislandsfilm.com", [
    p("incentivos", "Sección de incentivos fiscales del Gobierno de Canarias para producciones audiovisuales (consulta la vigencia y los porcentajes)."),
    p("catalogo", "Localizaciones, platós de cine y directorio profesional de todo el archipiélago."),
    p("servicios", "Departamento audiovisual del Gobierno de Canarias: paraguas de las oficinas insulares y ayudas al audiovisual canario."),
  ]),
  f("tenerife-film-commission", "Tenerife Film Commission", "canarias", "insular", "Tenerife", "https://www.webtenerife.com/tenerifefilm/", [
    p("incentivos", "Publica guías fiscales (nacional e internacional) y, según su web, una deducción de hasta el 54 % en producciones internacionales: confirma la vigencia antes de presupuestar."),
    p("permisos", "Sección «Cómo rodar» con los permisos de la isla."),
    p("servicios", "Servicio a medida para proyectos concretos."),
  ], { unidad: "tenerife" }),
  f("gran-canaria-film-commission", "Gran Canaria Film Commission", "canarias", "insular", "Gran Canaria", "https://www.grancanariafilm.com", [
    p("servicios", "Oficina pública con asesoramiento gratuito a productoras."),
    p("incentivos", "Orienta sobre el régimen fiscal de Canarias y sobre los incentivos específicos a la animación."),
    p("catalogo", "Localizaciones y platós; búsqueda de localizaciones."),
  ], { unidad: "gran-canaria" }),
  f("lanzarote-film-commission", "Lanzarote Film Commission", "canarias", "insular", "Lanzarote", "https://film.turismolanzarote.com/es/", [
    p("permisos", "Guía de permisos: según la localización intervienen Cabildo, Parques Nacionales, Gobierno de Canarias, DGT y ayuntamientos; la sede pide firma digital; los drones necesitan además permisos de AESA."),
    p("incentivos", "Páginas de incentivos fiscales, ayudas al audiovisual y visados."),
    p("catalogo", "Localizaciones por tipo: arquitectura, pueblos, rural, infraestructuras y paisaje."),
  ], { unidad: "lanzarote" }),
  f("fuerteventura-film-commission", "Fuerteventura Film Commission", "canarias", "insular", "Fuerteventura", "https://fuerteventurafilmcommission.es", [
    p("catalogo", "Localizaciones: carreteras, dunas, infraestructuras, naturaleza, playas y pueblos."),
    p("servicios", "Marca del Cabildo gestionada por su Consejería de Cultura, orientada a fomentar el empleo local en los rodajes."),
  ], { unidad: "fuerteventura" }),
  f("la-palma-film-commission", "La Palma Film Commission", "canarias", "insular", "La Palma", "https://lapalmafilmcommission.com", [
    p("permisos", "Sección de permisos de rodaje."),
    p("incentivos", "Sección de incentivos fiscales."),
    p("catalogo", "Localizaciones: paisajes, interiores, infraestructuras, costas, pueblos y carreteras."),
    p("servicios", "Depende de la Sociedad de Promoción y Desarrollo Económico de La Palma (SODEPAL)."),
  ], { unidad: "la-palma" }),

  // ---- País Vasco ----
  f("basque-audiovisual", "Basque Audiovisual (Euskadi)", "pais-vasco", "autonomico", "Euskadi (Álava, Bizkaia y Gipuzkoa)", "https://www.basqueaudiovisual.eus/en/home", [
    p("servicios", "Marca de internacionalización del sector audiovisual vasco; catálogo de producciones y productoras. El Gobierno Vasco impulsa además Basque Green Film (rodaje sostenible)."),
    p("permisos", "No concede permisos: los gestionan las tres film commissions de Bilbao, San Sebastián y Vitoria-Gasteiz."),
  ]),
  f("bilbao-bizkaia-film-commission", "Bilbao Bizkaia Film Commission", "pais-vasco", "municipal", "Bilbao y Bizkaia", "https://bifilmcommission.com", [
    p("servicios", "Servicio público y gratuito del Ayuntamiento de Bilbao y la Diputación Foral de Bizkaia."),
    p("incentivos", "Según su web, crédito fiscal de hasta el 70 %: confirma la vigencia con la oficina."),
    p("catalogo", "Buscador de localizaciones, instalaciones y guía de producción."),
  ], { unidad: "bizkaia" }),
  f("san-sebastian-gipuzkoa-film-commission", "San Sebastián-Gipuzkoa Film Commission", "pais-vasco", "municipal", "San Sebastián y Gipuzkoa", "https://sansebastian-gipuzkoafilmcommission.eus/es/", [
    p("permisos", "Se encarga de tramitar los permisos de rodaje necesarios."),
    p("incentivos", "Sección propia de incentivos para el audiovisual."),
    p("servicios", "Servicios personalizados y gratuitos, guía de producción y directorio de empresas y profesionales."),
  ], { unidad: "gipuzkoa" }),
  f("vitoria-gasteiz-film-office", "Vitoria-Gasteiz Film Office (Araba Film Commission)", "pais-vasco", "municipal", "Vitoria-Gasteiz y Álava", "https://vgafilmcommission.eus", [
    p("permisos", "Asesoramiento y gestión de permisos."),
    p("incentivos", "Sección de incentivos fiscales."),
    p("servicios", "Servicio público y gratuito; guía de producción y rodaje sostenible (green shooting)."),
  ], { unidad: "alava" }),
];

export const ETIQUETA_AMBITO: Record<AmbitoFilmCommission, string> = {
  autonomico: "Autonómico",
  provincial: "Provincial",
  insular: "Insular",
  municipal: "Municipal",
};

export const ETIQUETA_PUNTO: Record<TipoPunto, string> = {
  permisos: "Permisos",
  catalogo: "Catálogo de localizaciones",
  incentivos: "Incentivos fiscales",
  servicios: "Servicios",
};

/** Trozos normalizados de un texto libre de municipio o dirección («Calle Mayor, 4, Alcobendas, Madrid»). */
const trozos = (texto?: string | null) => (texto ?? "").split(/[,/;()]/).map(normalizarTerritorio).filter(Boolean);

function coincideMunicipio(datos: DatosTerritorio, municipios: readonly string[]): boolean {
  const buscados = new Set(municipios.map(normalizarTerritorio));
  return [...trozos(datos.municipio), ...trozos(datos.direccion)].some((trozo) => buscados.has(trozo));
}

export const filmCommissionPorId = (id: string) => FILM_COMMISSIONS.find((fc) => fc.id === id) ?? null;

/** Film commissions agrupadas por comunidad, en el orden de las comunidades, con el ámbito mayor primero. */
export function filmCommissionsPorComunidad(): { comunidad: NonNullable<ReturnType<typeof comunidadPorId>>; entradas: FilmCommission[] }[] {
  const rango: Record<AmbitoFilmCommission, number> = { autonomico: 0, insular: 1, provincial: 1, municipal: 2 };
  const grupos: { comunidad: NonNullable<ReturnType<typeof comunidadPorId>>; entradas: FilmCommission[] }[] = [];
  for (const id of ["madrid", "castilla-y-leon", "castilla-la-mancha", "canarias", "pais-vasco"] as const) {
    const comunidad = comunidadPorId(id);
    if (!comunidad) continue;
    const entradas = FILM_COMMISSIONS.filter((fc) => fc.comunidad === id).sort((a, b) => rango[a.ambito] - rango[b.ambito]);
    if (entradas.length > 0) grupos.push({ comunidad, entradas });
  }
  return grupos;
}

/**
 * Film commissions que corresponden a una ficha según su territorio: primero las de su provincia o isla y municipio, luego la de
 * su comunidad. Vacío si la ficha está fuera de las cinco comunidades.
 */
export function filmCommissionsDeFicha(datos: DatosTerritorio): FilmCommission[] {
  const territorio = territorioDe(datos);
  if (!territorio) return [];
  const delaComunidad = FILM_COMMISSIONS.filter((fc) => fc.comunidad === territorio.comunidad.id);
  // Madrid Film Office solo cubre la capital; las oficinas municipales de Madrid, solo su municipio; las demás, su provincia o isla.
  const propias = delaComunidad.filter(
    (fc) => fc.unidad === territorio.unidad.id && (fc.id !== "madrid-film-office" || esMadridCapital(datos)) && (!fc.municipios || coincideMunicipio(datos, fc.municipios)),
  );
  // Si la dirección nombra otro municipio con oficina (el geocodificador pone «Madrid» por defecto), la oficina de la capital no aplica.
  if (propias.some((fc) => fc.municipios)) propias.splice(0, propias.length, ...propias.filter((fc) => fc.id !== "madrid-film-office"));
  // La oficina de su municipio, más específica, va antes que la de su provincia.
  propias.sort((x, y) => Number(Boolean(y.municipios)) - Number(Boolean(x.municipios)));
  const generales = delaComunidad.filter((fc) => !propias.includes(fc) && fc.ambito === "autonomico");
  // Las de la misma comunidad con otra provincia o isla no se sugieren: no cubren esta ficha.
  return [...propias, ...generales];
}
