// Contenido de la documentación de rodaje: aviso a vecinos (cartel A4) y memoria técnica para el Ayuntamiento.
// Funciones puras: las usan a la vez la vista previa, la impresión y el "Copiar texto".

import { fechaLarga, PASO_PEATONAL_MIN_M } from "./documentacion-operativa";
import type { EvaluacionNormativaMadrid } from "./madridNormativa";

export const CLAVE_PRODUCTORA = "locamad_productora_config";

export interface ConfigProductora {
  nombre: string;
  cif: string;
  titulo: string;
  jefatura: string;
  telefono24h: string;
  email: string;
}

export const CONFIG_PRODUCTORA_VACIA: ConfigProductora = { nombre: "", cif: "", titulo: "", jefatura: "", telefono24h: "", email: "" };

const texto = (valor: unknown) => (typeof valor === "string" ? valor.slice(0, 300) : "");

/** Lee la configuración guardada (y, si no existe, el contacto antiguo de la jefatura). Solo en el navegador. */
export function leerConfigProductora(): ConfigProductora {
  try {
    const bruto = window.localStorage.getItem(CLAVE_PRODUCTORA);
    if (bruto) {
      const d = JSON.parse(bruto) as Record<string, unknown>;
      return {
        nombre: texto(d.nombre),
        cif: texto(d.cif),
        titulo: texto(d.titulo),
        jefatura: texto(d.jefatura),
        telefono24h: texto(d.telefono24h),
        email: texto(d.email),
      };
    }
    const antiguo = window.localStorage.getItem("locamad-jefatura-v1");
    if (antiguo) {
      const d = JSON.parse(antiguo) as Record<string, unknown>;
      return { ...CONFIG_PRODUCTORA_VACIA, jefatura: texto(d.nombre), telefono24h: texto(d.telefono) };
    }
  } catch {
    // Almacenamiento no disponible o JSON corrupto: se parte de cero.
  }
  return { ...CONFIG_PRODUCTORA_VACIA };
}

export function guardarConfigProductora(config: ConfigProductora) {
  try {
    window.localStorage.setItem(CLAVE_PRODUCTORA, JSON.stringify(config));
  } catch {
    // Sin almacenamiento: se mantiene solo en esta sesión.
  }
}

export interface DatosLocalizacionDoc {
  nombre: string;
  direccion: string;
  distrito: string;
  municipio: string;
  latitud: number;
  longitud: number;
  potenciaKw: number | null;
  galiboM: number | null;
  baseEnSet: boolean;
  metrosReserva: number;
  /** La ficha prevé reserva de estacionamiento / ocupación de vía pública. */
  reservaEstacionamiento: boolean;
  vehiculos: string[];
  notasScouting: string;
  /** Valores por defecto procedentes del proyecto activo. */
  proyectoActivo: string;
  productoraProyecto: string;
  fechaRodaje: string;
  horario: string;
  jornadas: number;
  /** Organismo ante el que se tramita (si la ficha lo indica); si no, se deduce del municipio. */
  organismo?: string;
  /** Logística escrita en la ficha: vehículos técnicos y base de producción / parking. */
  vehiculosTecnicos?: string;
  parkingBase?: string;
  /** Puntos marcados en el croquis logístico: sus metros de reserva y una línea por punto. */
  croquis?: { total: number; metrosReserva: number; lineas: string[] };
}

/** Tipo de actuación: adapta el objeto, la operativa y las medidas del texto administrativo. */
export type TipoActuacion = "camara" | "ocupacion" | "corte";

export const TIPOS_ACTUACION: ReadonlyArray<{ id: TipoActuacion; etiqueta: string; titulo: string }> = [
  { id: "camara", etiqueta: "Cámara en mano / trípode (sin corte)", titulo: "Solicitud de autorización de rodaje con equipo ligero" },
  { id: "ocupacion", etiqueta: "Ocupación de vía pública / reserva de estacionamiento", titulo: "Solicitud de ocupación de vía pública y reserva de estacionamiento" },
  { id: "corte", etiqueta: "Corte puntual de tráfico / peatones", titulo: "Solicitud de corte puntual de tráfico y paso de peatones" },
];

export const esTipoActuacion = (valor: unknown): valor is TipoActuacion => TIPOS_ACTUACION.some((tipo) => tipo.id === valor);

export interface ExtrasRodaje {
  fechaInicio: string;
  fechaFin: string;
  horario: string;
  secuencia: string;
  seguridad: string;
  /** Sin tipo, la memoria es la clásica de ocupación en vía pública (compatibilidad). */
  tipo?: TipoActuacion;
  /** Metros lineales de ocupación estimados (texto libre: "18", "18 m"…). */
  metrosOcupacion?: string;
  /** Solo en cortes: duración y frecuencia ("máximo 3 minutos por corte, intermitente"). */
  duracionCorte?: string;
  /** Compañía y número de póliza de Responsabilidad Civil (opcional). */
  polizaRC?: string;
}

export const SEGURIDAD_POR_DEFECTO = `- Se mantendrá un paso peatonal libre y señalizado de al menos ${String(PASO_PEATONAL_MIN_M).replace(".", ",")} m de ancho en todo momento, con itinerario accesible.
- Personal de seguridad vial en los extremos de la zona de rodaje para ordenar el tránsito peatonal y de vehículos.
- Cableado protegido con pasacables en los cruces de acera y calzada; sin cables sueltos a la altura del tobillo.
- Vehículos técnicos estacionados únicamente dentro de la reserva autorizada, con balizamiento y señalización previa.
- Acceso permanente garantizado a portales, vados, comercios y servicios de emergencia.`;

const SEGURIDAD_CAMARA = `- Equipo ligero (cámara en mano o trípode) sin invadir la calzada ni cortar el tráfico; el tránsito peatonal y rodado no se interrumpe.
- Trípodes y equipos fuera del itinerario peatonal accesible (mínimo ${String(PASO_PEATONAL_MIN_M).replace(".", ",")} m libres); sin cables en el suelo de la acera.
- Un responsable de producción identificado en el lugar, con copia de la autorización, para atender cualquier requerimiento de la autoridad.
- Se suspenderá la toma si una persona precisa pasar por el encuadre o el equipo dificulta el paso.`;

const SEGURIDAD_CORTE = `- Cortes puntuales e intermitentes, solo durante la toma y con el aviso previo de personal de seguridad vial de la producción.
- Coordinación con la Policía Local para el desvío del tráfico y del paso de peatones; los cortes se levantan de inmediato si lo indica la autoridad.
- Itinerario alternativo peatonal señalizado y accesible, y paso libre inmediato para vehículos de emergencia.
- Acceso permanente garantizado a portales, vados, comercios y servicios de emergencia entre tomas.
- Señalización y balizamiento previos de la zona afectada, retirados al terminar cada toma.`;

/** Medidas de seguridad por defecto según el tipo de actuación (la de ocupación es la clásica). */
export const SEGURIDAD_POR_TIPO: Record<TipoActuacion, string> = {
  camara: SEGURIDAD_CAMARA,
  ocupacion: SEGURIDAD_POR_DEFECTO,
  corte: SEGURIDAD_CORTE,
};

/** True si el texto es una de las medidas por defecto sin tocar (se puede sustituir al cambiar de tipo). */
export const esSeguridadPorDefecto = (texto: string) => Object.values(SEGURIDAD_POR_TIPO).some((valor) => valor === texto);

/** Cláusula estándar de Seguro de Responsabilidad Civil de la productora. */
export function clausulaSeguroRC(polizaRC?: string): string {
  const poliza = (polizaRC ?? "").trim();
  return [
    `La productora declara tener suscrita y en vigor una póliza de Seguro de Responsabilidad Civil que cubre los daños personales, materiales y los perjuicios consecuentes que pudieran derivarse de la actividad de rodaje, incluida la ocupación de la vía pública, durante todo el periodo solicitado.`,
    `Póliza: ${poliza || "(compañía aseguradora, número de póliza y capital asegurado)"}.`,
    "Se compromete a aportar el certificado de la aseguradora y el justificante de pago de la prima cuando la Administración lo requiera, y a responder de los daños que pudieran causarse a bienes de dominio público.",
  ].join("\n");
}

const horarioDe = (extras: ExtrasRodaje) => extras.horario.trim() || "(por confirmar)";

const fechaCorta = (iso: string) => fechaLarga(iso);

/** "martes, 3 de marzo de 2026" o "del martes… al jueves…". */
export function periodoRodaje(extras: ExtrasRodaje): string {
  const inicio = extras.fechaInicio;
  const fin = extras.fechaFin;
  if (!inicio) return "(por confirmar)";
  if (!fin || fin === inicio || fin < inicio) return fechaCorta(inicio);
  return `del ${fechaCorta(inicio)} al ${fechaCorta(fin)}`;
}

const metros = (valor: number) => String(Math.round(valor * 10) / 10).replace(".", ",");

// ---------------------------------------------------------------- A) Aviso a vecinos (cartel)
export interface AvisoVecinos {
  produccion: string;
  productora: string;
  cif: string;
  direccion: string;
  barrio: string;
  periodo: string;
  horario: string;
  reserva: string | null;
  contacto: { jefatura: string; telefono: string; email: string };
}

export function construirAviso(config: ConfigProductora, loc: DatosLocalizacionDoc, extras: ExtrasRodaje): AvisoVecinos {
  return {
    produccion: config.titulo.trim() || loc.proyectoActivo || "(título de la producción)",
    productora: config.nombre.trim() || loc.productoraProyecto || "(productora)",
    cif: config.cif.trim(),
    direccion: loc.direccion,
    barrio: loc.distrito || loc.municipio,
    periodo: periodoRodaje(extras),
    horario: horarioDe(extras),
    reserva: loc.reservaEstacionamiento
      ? loc.metrosReserva > 0
        ? `Reserva de estacionamiento y ocupación de la vía pública (${metros(loc.metrosReserva)} metros lineales)`
        : "Reserva de estacionamiento y ocupación de la vía pública"
      : null,
    contacto: { jefatura: config.jefatura.trim(), telefono: config.telefono24h.trim(), email: config.email.trim() },
  };
}

export function textoAvisoVecinos(aviso: AvisoVecinos): string {
  const lineas = [
    "AVISO A VECINOS Y COMERCIOS · RODAJE EN SU CALLE",
    "",
    `Producción: ${aviso.produccion}`,
    `Productora: ${aviso.productora}${aviso.cif ? ` (CIF ${aviso.cif})` : ""}`,
    `Lugar: ${aviso.direccion} (${aviso.barrio})`,
    `Fechas: ${aviso.periodo}`,
    `Horario previsto: ${aviso.horario}`,
  ];
  if (aviso.reserva) lineas.push(`Estacionamiento: ${aviso.reserva}`);
  lineas.push(
    "",
    "Esta actividad cuenta con la tramitación correspondiente ante el Ayuntamiento de Madrid. Lamentamos las molestias que pueda ocasionar y agradecemos su comprensión y colaboración.",
    "",
    "Para cualquier incidencia, contacte con el departamento de Localizaciones:",
    `${aviso.contacto.jefatura || "(responsable de localizaciones)"}`,
    `Teléfono de guardia 24 h: ${aviso.contacto.telefono || "(teléfono)"}`,
  );
  if (aviso.contacto.email) lineas.push(`Email: ${aviso.contacto.email}`);
  return lineas.join("\n");
}

// ---------------------------------------------------------------- B) Memoria técnica de rodaje
export interface SeccionMemoria {
  titulo: string;
  filas?: Array<[string, string]>;
  avisos?: string[];
  parrafos?: string[];
}

export interface MemoriaTecnica {
  titulo: string;
  destinatario: string;
  secciones: SeccionMemoria[];
  firma: string;
  /** Línea de lugar y fecha al pie ("En Madrid, a la fecha de la solicitud."). */
  lugar?: string;
  /** Si hay varias partes firmantes (contrato), se rotulan aquí en lugar de la firma única. */
  firmas?: string[];
  /** Nota al pie (p. ej. "borrador para revisión"). */
  pie?: string;
  /** Documento sin bloque de firma (órdenes de rodaje y otros documentos informativos). */
  sinFirma?: boolean;
}

/** Cualquier documento imprimible de esta familia: memoria, solicitud o contrato. */
export type DocumentoRodaje = MemoriaTecnica;

export function construirMemoria(
  config: ConfigProductora,
  loc: DatosLocalizacionDoc,
  extras: ExtrasRodaje,
  normativa: EvaluacionNormativaMadrid,
): MemoriaTecnica {
  const datosProductora: Array<[string, string]> = [
    ["Productora", config.nombre.trim() || loc.productoraProyecto || "(productora)"],
    ["CIF", config.cif.trim() || "(CIF)"],
    ["Título del proyecto", config.titulo.trim() || loc.proyectoActivo || "(título)"],
    ["Responsable de localizaciones", config.jefatura.trim() || "(nombre)"],
    ["Teléfono de guardia 24 h", config.telefono24h.trim() || "(teléfono)"],
    ["Email de contacto", config.email.trim() || "(email)"],
  ];

  const ubicacion: Array<[string, string]> = [
    ["Dirección", loc.direccion],
    ["Distrito / barrio", loc.distrito || loc.municipio],
    ["Coordenadas GPS (WGS84)", Number.isFinite(loc.latitud) && Number.isFinite(loc.longitud) ? `${loc.latitud.toFixed(6)}, ${loc.longitud.toFixed(6)}` : "(sin coordenadas)"],
    ["Fechas de rodaje", periodoRodaje(extras)],
    ["Horario previsto", horarioDe(extras)],
  ];

  const avisosNormativa: string[] = [];
  if (normativa.enZbedepCentro) {
    avisosNormativa.push("La localización se encuentra dentro de la ZBEDEP Distrito Centro: se solicita autorización de acceso para los vehículos técnicos del rodaje (matrículas en anexo).");
  }
  if (normativa.enZbedepPlazaEliptica) {
    avisosNormativa.push("La localización se encuentra en el ámbito de la ZBEDEP Plaza Elíptica: se solicita autorización de acceso para los vehículos técnicos del rodaje (matrículas en anexo).");
  }
  if (normativa.enInteriorM30) {
    avisosNormativa.push("Zona de estacionamiento regulado (SER, interior de la M-30): se solicita la reserva de estacionamiento indicada en el apartado 3.");
  }

  const clasificacion: Array<[string, string]> = [
    ["ZBEDEP Distrito Centro", normativa.enZbedepCentro ? "SÍ" : "No"],
    ["ZBEDEP Plaza Elíptica", normativa.enZbedepPlazaEliptica ? "SÍ" : "No"],
    ["Zona SER / interior M-30", normativa.enInteriorM30 ? "SÍ" : "No detectada"],
    ["Nivel de restricción", normativa.nivelRestriccion],
  ];
  if (normativa.antelacionDiasHabiles) clasificacion.push(["Antelación recomendada", `${normativa.antelacionDiasHabiles} días hábiles`]);

  const tecnicos: Array<[string, string]> = [
    ["Potencia eléctrica / grupo electrógeno", loc.potenciaKw !== null ? `${String(loc.potenciaKw).replace(".", ",")} kW` : "Por determinar"],
    ["Vehículos de producción", loc.vehiculos.length > 0 ? loc.vehiculos.join("; ") : "Por determinar"],
    ["Base de producción en el set", loc.baseEnSet ? "Sí, disponible en la localización" : "No: basecamp en el entorno"],
    ["Gálibo de acceso", loc.galiboM !== null ? `${String(loc.galiboM).replace(".", ",")} m` : "Por determinar"],
    [
      "Reserva de estacionamiento",
      loc.reservaEstacionamiento ? (loc.metrosReserva > 0 ? `${metros(loc.metrosReserva)} metros lineales` : "Sí (metros por determinar)") : "No prevista",
    ],
  ];

  const secuencia = extras.secuencia.trim() || "(describir la secuencia y la operativa en vía pública)";
  const tipo = extras.tipo;
  const seguridad = extras.seguridad.trim() || (tipo ? SEGURIDAD_POR_TIPO[tipo] : SEGURIDAD_POR_DEFECTO);

  if (!tipo) {
    return {
      titulo: "Memoria técnica de rodaje en vía pública",
      destinatario: "Ayuntamiento de Madrid · Negociado de Autorizaciones",
      secciones: [
        { titulo: "1. Datos de la productora y del responsable de localizaciones", filas: datosProductora },
        { titulo: "2. Ubicación del rodaje", filas: ubicacion },
        { titulo: "3. Clasificación normativa y datos técnicos", filas: [...clasificacion, ...tecnicos], avisos: avisosNormativa },
        { titulo: "4. Descripción de la secuencia y operativa en vía pública", parrafos: [secuencia] },
        { titulo: "5. Medidas de seguridad vial y paso peatonal", parrafos: [seguridad] },
      ],
      firma: config.jefatura.trim(),
    };
  }

  // Con tipo de actuación: el texto administrativo se adapta (objeto, datos técnicos, operativa y seguridad).
  const info = TIPOS_ACTUACION.find((candidato) => candidato.id === tipo) ?? TIPOS_ACTUACION[0];
  const productora = config.nombre.trim() || loc.productoraProyecto || "(productora)";
  const proyecto = config.titulo.trim() || loc.proyectoActivo || "(título del proyecto)";
  const metrosTexto = (extras.metrosOcupacion ?? "").trim() || (loc.metrosReserva > 0 ? metros(loc.metrosReserva) : "");
  const lugar = `${loc.direccion}${loc.distrito ? ` (${loc.distrito})` : ""}`;
  const objeto: Record<TipoActuacion, string> = {
    camara: `${productora} solicita autorización para el rodaje de «${proyecto}» en ${lugar}, ${periodoRodaje(extras)}, en horario ${horarioDe(extras)}, mediante equipo ligero de cámara en mano y/o trípode, sin corte de tráfico, sin ocupación de la calzada y sin reserva de estacionamiento, manteniendo en todo momento el tránsito peatonal y rodado.`,
    ocupacion: `${productora} solicita autorización para la ocupación temporal de la vía pública y la reserva de estacionamiento${metrosTexto ? ` de ${metrosTexto} metros lineales` : " (metros por determinar)"} en ${lugar}, para la instalación de los vehículos técnicos y la base de producción durante el rodaje de «${proyecto}», ${periodoRodaje(extras)}, en horario ${horarioDe(extras)}, con señalización y balizamiento previos.`,
    corte: `${productora} solicita autorización para el corte puntual e intermitente del tráfico rodado y/o del paso de peatones en ${lugar}, durante el rodaje de «${proyecto}», ${periodoRodaje(extras)}, en horario ${horarioDe(extras)}${(extras.duracionCorte ?? "").trim() ? `, con la siguiente duración y frecuencia: ${extras.duracionCorte!.trim()}` : ""}, bajo la coordinación de la Policía Local y con personal de seguridad vial propio.`,
  };

  const filasTipo: Array<[string, string]> = tecnicos.filter(([titulo]) => titulo !== "Reserva de estacionamiento");
  if (loc.croquis && loc.croquis.total > 0) filasTipo.push(["Puntos logísticos del croquis", loc.croquis.lineas.join("\n")]);
  if ((loc.vehiculosTecnicos ?? "").trim()) filasTipo.push(["Vehículos técnicos (según ficha)", loc.vehiculosTecnicos!.trim()]);
  if ((loc.parkingBase ?? "").trim()) filasTipo.push(["Parking y base de producción", loc.parkingBase!.trim()]);
  filasTipo.push([
    "Metros de ocupación estimados",
    tipo === "camara" ? "No procede: sin ocupación de calzada ni reserva" : metrosTexto ? `${metrosTexto} metros lineales` : "Por determinar",
  ]);
  if (tipo === "corte") filasTipo.push(["Duración y frecuencia de los cortes", (extras.duracionCorte ?? "").trim() || "(por determinar)"]);

  const cuerpo: Array<Omit<SeccionMemoria, "titulo"> & { titulo: string }> = [
    { titulo: "Datos de la productora y del responsable de localizaciones", filas: datosProductora },
    { titulo: "Objeto de la solicitud", parrafos: [objeto[tipo]] },
    { titulo: "Ubicación del rodaje", filas: [...ubicacion, ...(loc.organismo ? ([["Organismo competente", loc.organismo]] as Array<[string, string]>) : [])] },
    { titulo: "Clasificación normativa y datos técnicos", filas: [...clasificacion, ...filasTipo], avisos: avisosNormativa.map((aviso) => aviso.replace("apartado 3", "apartado 4")) },
    { titulo: "Descripción de la secuencia y operativa en vía pública", parrafos: [secuencia] },
    { titulo: "Medidas de seguridad vial y paso peatonal", parrafos: [seguridad] },
    { titulo: "Seguro de responsabilidad civil", parrafos: [clausulaSeguroRC(extras.polizaRC)] },
  ];
  const secciones = cuerpo.map((seccion, indice) => ({ ...seccion, titulo: `${indice + 1}. ${seccion.titulo}` }));
  const municipio = loc.municipio.trim();
  const destinatario = loc.organismo?.trim() || (!municipio || /madrid/i.test(municipio) ? "Ayuntamiento de Madrid · Negociado de Autorizaciones" : `Ayuntamiento de ${municipio}`);
  return {
    titulo: `${info.titulo} · memoria técnica`,
    destinatario,
    secciones,
    firma: config.jefatura.trim(),
    lugar: `En ${municipio || "Madrid"}, a la fecha de la solicitud.`,
  };
}

export function textoMemoria(memoria: MemoriaTecnica): string {
  const lineas = [memoria.titulo.toUpperCase(), memoria.destinatario, ""];
  for (const seccion of memoria.secciones) {
    lineas.push(seccion.titulo.toUpperCase());
    for (const [etiqueta, valor] of seccion.filas ?? []) lineas.push(`${etiqueta}: ${valor}`);
    for (const aviso of seccion.avisos ?? []) lineas.push(`⚠ ${aviso}`);
    for (const parrafo of seccion.parrafos ?? []) lineas.push(parrafo);
    lineas.push("");
  }
  if (memoria.lugar) lineas.push(memoria.lugar);
  if (memoria.firmas?.length) lineas.push("", memoria.firmas.map((firma) => `${firma}: ______________________`).join("    "));
  else if (memoria.firma) lineas.push(`Fdo.: ${memoria.firma}`);
  if (memoria.pie) lineas.push("", memoria.pie);
  return lineas.join("\n").trimEnd();
}

// ---------------------------------------------------------------- Edición manual de la vista previa
/** Ediciones a mano sobre el texto automático. Claves: "titulo", "destinatario", "s{i}.f{j}" (valor de fila), "s{i}.p{j}" (párrafo), "s{i}.a{j}" (aviso). */
export type EdicionesDocumento = Record<string, string>;

export const claveFila = (seccion: number, fila: number) => `s${seccion}.f${fila}`;
export const claveParrafo = (seccion: number, parrafo: number) => `s${seccion}.p${parrafo}`;
export const claveAviso = (seccion: number, aviso: number) => `s${seccion}.a${aviso}`;

/** Devuelve el documento con las ediciones aplicadas; las claves que ya no existen se ignoran. */
export function aplicarEdiciones(documento: DocumentoRodaje, ediciones: EdicionesDocumento): DocumentoRodaje {
  if (Object.keys(ediciones).length === 0) return documento;
  return {
    ...documento,
    titulo: ediciones.titulo ?? documento.titulo,
    destinatario: ediciones.destinatario ?? documento.destinatario,
    secciones: documento.secciones.map((seccion, i) => ({
      ...seccion,
      filas: seccion.filas?.map(([etiqueta, valor], j): [string, string] => [etiqueta, ediciones[claveFila(i, j)] ?? valor]),
      avisos: seccion.avisos?.map((aviso, j) => ediciones[claveAviso(i, j)] ?? aviso),
      parrafos: seccion.parrafos?.map((parrafo, j) => ediciones[claveParrafo(i, j)] ?? parrafo),
    })),
  };
}

const escaparHtml = (valor: string) => valor.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const conSaltos = (valor: string) => escaparHtml(valor).replace(/\n/g, "<br>");

/** HTML limpio (sin estilos ajenos) para pegar con formato en Word, Gmail o Docs. */
export function htmlDocumento(documento: DocumentoRodaje): string {
  const partes = [`<h2>${escaparHtml(documento.titulo)}</h2>`, `<p><strong>${escaparHtml(documento.destinatario)}</strong></p>`];
  for (const seccion of documento.secciones) {
    partes.push(`<h3>${escaparHtml(seccion.titulo)}</h3>`);
    if (seccion.filas?.length) {
      partes.push(`<table>${seccion.filas.map(([etiqueta, valor]) => `<tr><th align="left">${escaparHtml(etiqueta)}</th><td>${conSaltos(valor)}</td></tr>`).join("")}</table>`);
    }
    for (const aviso of seccion.avisos ?? []) partes.push(`<p><strong>${conSaltos(aviso)}</strong></p>`);
    for (const parrafo of seccion.parrafos ?? []) partes.push(`<p>${conSaltos(parrafo)}</p>`);
  }
  if (documento.lugar) partes.push(`<p>${escaparHtml(documento.lugar)}</p>`);
  if (documento.firmas?.length) partes.push(`<p>${documento.firmas.map((firma) => escaparHtml(firma)).join(" · ")}</p>`);
  else if (documento.firma) partes.push(`<p>Fdo.: ${escaparHtml(documento.firma)}</p>`);
  if (documento.pie) partes.push(`<p><em>${escaparHtml(documento.pie)}</em></p>`);
  return partes.join("");
}
