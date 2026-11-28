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
}

export interface ExtrasRodaje {
  fechaInicio: string;
  fechaFin: string;
  horario: string;
  secuencia: string;
  seguridad: string;
}

export const SEGURIDAD_POR_DEFECTO = `- Se mantendrá un paso peatonal libre y señalizado de al menos ${String(PASO_PEATONAL_MIN_M).replace(".", ",")} m de ancho en todo momento, con itinerario accesible.
- Personal de seguridad vial en los extremos de la zona de rodaje para ordenar el tránsito peatonal y de vehículos.
- Cableado protegido con pasacables en los cruces de acera y calzada; sin cables sueltos a la altura del tobillo.
- Vehículos técnicos estacionados únicamente dentro de la reserva autorizada, con balizamiento y señalización previa.
- Acceso permanente garantizado a portales, vados, comercios y servicios de emergencia.`;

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
}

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
  const seguridad = extras.seguridad.trim() || SEGURIDAD_POR_DEFECTO;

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

export function textoMemoria(memoria: MemoriaTecnica): string {
  const lineas = [memoria.titulo.toUpperCase(), memoria.destinatario, ""];
  for (const seccion of memoria.secciones) {
    lineas.push(seccion.titulo.toUpperCase());
    for (const [etiqueta, valor] of seccion.filas ?? []) lineas.push(`${etiqueta}: ${valor}`);
    for (const aviso of seccion.avisos ?? []) lineas.push(`⚠ ${aviso}`);
    for (const parrafo of seccion.parrafos ?? []) lineas.push(parrafo);
    lineas.push("");
  }
  if (memoria.firma) lineas.push(`Fdo.: ${memoria.firma}`);
  return lineas.join("\n").trimEnd();
}
