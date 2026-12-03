// Oficinas y trámite de rodajes de los Ayuntamientos de la Comunidad de Madrid más activos. Datos puros, compartidos por el directorio
// de Film Commissions (el directorio) y la Ventanilla de Permisos (la Ventanilla de Permisos): una sola fuente.
// Es información INTERNA de producción: ninguna superficie de cliente la importa (hay una prueba).
//
// Honestidad de los datos
//  - Contacto, departamento y antelación proceden de la base de municipios de Film Madrid (la «Guía rápida para localizadores») y
//    de la web del propio Ayuntamiento. Nada se inventa: lo que un municipio no publica queda vacío.
//  - `filmOffice` es true SOLO si el Ayuntamiento tiene oficina o servicio de rodajes propio y declarado (Alcalá, Las Rozas y
//    Alcobendas). En el resto la solicitud entra por el departamento que se indica o por la sede electrónica: se rotula
//    «Atención a rodajes» y nunca «Film Office».
//  - Los enlaces se comprobaron con una petición real el 2026-12-03 (`http`: 200, 302 si redirige a su portada, 403 si el servidor
//    rechaza clientes automáticos pero la web abre en navegador). Los trámites concretos (modelos, instancias) cuelgan de la sede.

export interface EnlaceOficina {
  etiqueta: string;
  url: string;
  http: 200 | 302 | 403;
}

export interface OficinaRodajeMadrid {
  /** Id de la entrada de la Ventanilla (la Ventanilla de Permisos). */
  id: string;
  nombre: string;
  /** Otros nombres con los que puede aparecer el municipio en una ficha. */
  alias: readonly string[];
  /** Oficina o servicio de rodajes municipal propio y declarado. */
  filmOffice: boolean;
  /** Nombre de la oficina (Film Office) o rótulo «Atención a rodajes» si no hay oficina propia. */
  nombreOficina: string;
  departamento: string;
  telefono: string;
  email?: string;
  /** Antelación que el Ayuntamiento publica o recomienda, en sus palabras. */
  antelacion: string;
  /** Cómo se presenta la solicitud. */
  como: string;
  web: EnlaceOficina;
  /** Formulario / Sede Electrónica de Permisos: la sede oficial donde se presenta la instancia o la solicitud de rodaje. */
  sede: EnlaceOficina;
  /** Página de la propia oficina de rodajes, si la hay. */
  atencion?: EnlaceOficina;
  /** Normativa específica (ordenanza de rodajes), si la hay. */
  normativa?: EnlaceOficina;
  /** Observaciones del municipio. */
  notas: readonly string[];
}

const web = (url: string, http: EnlaceOficina["http"] = 200): EnlaceOficina => ({ etiqueta: "Web municipal", url, http });
const sede = (url: string, http: EnlaceOficina["http"] = 200, etiqueta = "Sede electrónica"): EnlaceOficina => ({ etiqueta, url, http });

const SIN_FILM_OFFICE = "No consta una film office municipal propia: la solicitud entra por el departamento indicado o por la sede electrónica.";

export const OFICINAS_RODAJE_MADRID: readonly OficinaRodajeMadrid[] = [
  {
    id: "alcala-de-henares",
    nombre: "Alcalá de Henares",
    alias: ["Alcalá de Henares", "Alcala de Henares"],
    filmOffice: true,
    nombreOficina: "Alcalá Film Office (Turismo y Eventos)",
    departamento: "Concejalía de Turismo y Eventos (C/ San Juan, s/n)",
    telefono: "91 888 33 00",
    email: "congresos.rodajes@ayto-alcaladehenares.es",
    antelacion: "Se recomienda una antelación de 2 o 3 semanas.",
    como: "Contacta primero con Turismo y Eventos (en persona, por correo o por teléfono); el trámite posterior va por la sede electrónica. Cada caso se estudia, también la tasa.",
    web: web("https://www.ayto-alcaladehenares.es"),
    sede: sede("https://sede.ayto-alcaladehenares.es"),
    notas: ["Piden seguro de responsabilidad civil con el recibo en vigor.", "La Diócesis de Alcalá no suele autorizar grabaciones en sus templos."],
  },
  {
    id: "aranjuez",
    nombre: "Aranjuez",
    alias: ["Aranjuez"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Aranjuez",
    departamento: "Registro General / Oficina de Atención al Ciudadano (OAC)",
    telefono: "918 09 03 60",
    email: "oac@aranjuez.es",
    antelacion: "Se recomienda una antelación de 15 días.",
    como: "Solicitud por modelo oficial con todos los detalles al Registro General o a la OAC por correo.",
    web: web("https://www.aranjuez.es"),
    sede: sede("https://sede.aranjuez.es"),
    notas: [SIN_FILM_OFFICE, "Los palacios y jardines históricos son de Patrimonio Nacional: trámite aparte."],
  },
  {
    id: "las-rozas",
    nombre: "Las Rozas de Madrid",
    alias: ["Las Rozas de Madrid", "Las Rozas"],
    filmOffice: true,
    nombreOficina: "Las Rozas Film Office (Oficina de Rodajes)",
    departamento: "Oficina de rodajes del Ayuntamiento de Las Rozas",
    telefono: "91 757 99 99",
    email: "rodajeslasrozas@lasrozas.es",
    antelacion: "10 días hábiles de antelación (según su ordenanza).",
    como: "Modelo normalizado por sede electrónica, ORVE o presencialmente en las oficinas de registro. Si el solicitante es persona jurídica, la presentación debe ser telemática por la sede.",
    web: web("https://www.lasrozas.es"),
    sede: sede("https://sede.lasrozas.es", 302),
    normativa: { etiqueta: "Ordenanza de rodajes (BOCM, 23/12/2024)", url: "https://www.bocm.es/boletin/CM_Orden_BOCM/2024/12/23/BOCM-20241223-68.PDF", http: 200 },
    notas: ["La ordenanza regula también las autorizaciones complementarias (ocupación de espacio y prestación de servicios).", "Tasas municipales."],
  },
  {
    id: "pozuelo-de-alarcon",
    nombre: "Pozuelo de Alarcón",
    alias: ["Pozuelo de Alarcón", "Pozuelo de Alarcon", "Pozuelo"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Pozuelo de Alarcón",
    departamento: "Patrimonio",
    telefono: "91 452 27 00",
    email: "patrimonio@pozuelodealarcon.org",
    antelacion: "Se requiere una antelación de 15 días hábiles.",
    como: "Solicitud de ocupación de espacio público con detalles, plano de la zona a ocupar, justificante de pago de la tasa y seguro de responsabilidad civil con el último recibo.",
    web: web("https://www.pozuelodealarcon.org"),
    sede: sede("https://sede.pozuelodealarcon.es"),
    notas: [SIN_FILM_OFFICE],
  },
  {
    id: "boadilla-del-monte",
    nombre: "Boadilla del Monte",
    alias: ["Boadilla del Monte", "Boadilla"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Boadilla del Monte",
    departamento: "Concejalía de Economía, Hacienda y Patrimonio",
    telefono: "91 634 93 00",
    antelacion: "Mínimo de 8 días (en trámite su ampliación); se recomiendan 15 días según la complejidad.",
    como: "Solicitud por la sede electrónica (carpeta ciudadana).",
    web: web("https://ayuntamientoboadilladelmonte.org"),
    sede: sede("https://carpetaciudadano.aytoboadilla.org", 200, "Sede electrónica (carpeta ciudadana)"),
    notas: [SIN_FILM_OFFICE, "No se contempla la exención de tasas."],
  },
  {
    id: "colmenar-viejo",
    nombre: "Colmenar Viejo",
    alias: ["Colmenar Viejo"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Colmenar Viejo",
    departamento: "Gabinete de Alcaldía",
    telefono: "91 845 00 53",
    email: "alcaldia@colmenarviejo.com",
    antelacion: "Unos 15 días hábiles (aproximado; depende de la complejidad).",
    como: "Presentación por registro a través de la sede electrónica.",
    web: web("https://www.colmenarviejo.com"),
    sede: sede("https://colmenarviejo.com/tramites/sede-electronica"),
    notas: [SIN_FILM_OFFICE],
  },
  {
    id: "san-lorenzo-de-el-escorial",
    nombre: "San Lorenzo de El Escorial",
    alias: ["San Lorenzo de El Escorial", "San Lorenzo del Escorial", "San Lorenzo"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de San Lorenzo de El Escorial",
    departamento: "Alcaldía / Información municipal",
    telefono: "91 890 36 44",
    email: "informacion@aytosanlorenzo.es",
    antelacion: "Se recomienda una antelación de 15 días.",
    como: "Instancia general con todos los detalles por sede electrónica, ORVE o presencial; también admiten la solicitud por correo a alcaldia@aytosanlorenzo.es.",
    web: web("https://www.aytosanlorenzo.es"),
    sede: sede("https://sede.aytosanlorenzo.es"),
    notas: [SIN_FILM_OFFICE, "El Real Monasterio es Patrimonio Nacional: trámite aparte."],
  },
  {
    id: "el-escorial",
    nombre: "El Escorial",
    alias: ["El Escorial", "Escorial"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de El Escorial",
    departamento: "Alcaldía",
    telefono: "91 890 10 80",
    email: "equipodegobierno@aytoescorial.org",
    antelacion: "Se recomienda una antelación de 15 días.",
    como: "Solicitud con los detalles por sede electrónica, ORVE, presencial o por correo a equipodegobierno@aytoescorial.org.",
    web: web("https://www.elescorial.es"),
    sede: sede("https://elescorial.sedelectronica.es", 302),
    notas: [SIN_FILM_OFFICE, "El Real Monasterio es Patrimonio Nacional: trámite aparte."],
  },
  {
    id: "chinchon",
    nombre: "Chinchón",
    alias: ["Chinchón", "Chinchon"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Chinchón",
    departamento: "Administración municipal",
    telefono: "91 894 00 84",
    email: "administracion@ciudad-chinchon.com",
    antelacion: "Máximo 10 días de respuesta.",
    como: "Instancia general por registro de entrada o sede electrónica.",
    web: web("https://www.ciudad-chinchon.com/ayuntamiento/index.php"),
    sede: sede("https://chinchon.sedelectronica.es", 302),
    notas: [SIN_FILM_OFFICE],
  },
  {
    id: "patones",
    nombre: "Patones",
    alias: ["Patones", "Patones de Arriba", "Patones de Abajo"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Patones (Sierra Norte)",
    departamento: "Ayuntamiento de Patones",
    telefono: "91 843 20 26",
    email: "ayuntamiento@patones.net",
    antelacion: "Unos 20 días desde la recepción de la solicitud.",
    como: "Solicitud genérica del Ayuntamiento, rellenada con los datos del rodaje.",
    web: web("https://www.patones.net/ayto"),
    sede: sede("https://patones.sedelectronica.es", 302),
    notas: [SIN_FILM_OFFICE, "Para otros pueblos de la Sierra Norte consulta a su Ayuntamiento o a Film Madrid: no tienen oficina propia en este directorio."],
  },
  {
    id: "rivas-vaciamadrid",
    nombre: "Rivas-Vaciamadrid",
    alias: ["Rivas-Vaciamadrid", "Rivas Vaciamadrid", "Rivas"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Rivas-Vaciamadrid",
    departamento: "Atención presencial y Registro",
    telefono: "91 670 00 00",
    antelacion: "No publica un plazo concreto: confírmalo con el Ayuntamiento.",
    como: "Se recomienda acudir presencialmente para informarte, solicitar las tasas y hacer la autoliquidación antes de presentar la solicitud en el registro.",
    web: web("https://www.rivasciudad.es"),
    sede: sede("https://rivas.sedelectronica.es"),
    notas: [SIN_FILM_OFFICE, "Tasas según ordenanzas."],
  },
  {
    id: "alcobendas",
    nombre: "Alcobendas",
    alias: ["Alcobendas"],
    filmOffice: true,
    nombreOficina: "Alcobendas Film Office (Oficina de Rodajes)",
    departamento: "Oficina de Rodajes (extensión 2410)",
    telefono: "916 59 76 00",
    email: "rodajes@aytoalcobendas.org",
    antelacion: "Vía pública: 48 horas. Espacios e instalaciones municipales: 30 días.",
    como: "Hay una solicitud para rodaje exterior (vía pública, parques y jardines) y otra para el interior de espacios municipales.",
    web: web("https://www.alcobendas.org", 403),
    sede: sede("https://sede.alcobendas.org", 302),
    atencion: { etiqueta: "Oficina de Rodajes de Alcobendas", url: "https://www.alcobendas.org/es/temas/empresas-comercio-empleo/rodajes", http: 403 },
    notas: ["Tasa según la Ordenanza Fiscal n.º 3.6 (utilización privativa del dominio público local)."],
  },
  {
    id: "getafe",
    nombre: "Getafe",
    alias: ["Getafe"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Getafe",
    departamento: "Registro / sede electrónica",
    telefono: "91 202 79 00",
    antelacion: "Se recomienda una antelación de 10 a 15 días.",
    como: "Solicitud con los detalles y el plano por sede electrónica, ORVE o presencialmente en registro.",
    web: web("https://www.getafe.es"),
    sede: sede("https://sede.getafe.es"),
    notas: [SIN_FILM_OFFICE],
  },
  {
    id: "leganes",
    nombre: "Leganés",
    alias: ["Leganés", "Leganes"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Leganés",
    departamento: "Seguridad Ciudadana",
    telefono: "91 248 90 10",
    antelacion: "Antelación mínima de 15 días.",
    como: "Solicitud con los detalles y el plano por sede electrónica o por la Red SARA (empresas); los particulares pueden presentarla presencialmente.",
    web: web("https://www.leganes.org"),
    sede: sede("https://sede.leganes.org"),
    notas: [SIN_FILM_OFFICE, "Piden seguro de responsabilidad civil con el recibo en vigor. Tasas por módulos según el rodaje (Ordenanza n.º 14)."],
  },
  {
    id: "mostoles",
    nombre: "Móstoles",
    alias: ["Móstoles", "Mostoles"],
    filmOffice: false,
    nombreOficina: "Atención a rodajes · Ayuntamiento de Móstoles",
    departamento: "Registro / sede electrónica",
    telefono: "91 664 75 00",
    antelacion: "Se recomienda una antelación de un mes.",
    como: "Solicitud con los detalles por sede electrónica, ORVE o presencialmente en registro.",
    web: web("https://www.mostoles.es"),
    sede: sede("https://sede.mostoles.es"),
    notas: [SIN_FILM_OFFICE],
  },
];

export const oficinaMadridPorId = (id: string) => OFICINAS_RODAJE_MADRID.find((oficina) => oficina.id === id) ?? null;
