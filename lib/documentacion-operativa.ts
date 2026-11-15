// Textos y datos para la documentación operativa de rodaje (aviso a vecinos, memoria técnica, orden de rodaje).

import { distanciaUrbanaKm, formatearKm, urlGoogleMaps, type PuntoGeo } from "./direccion";

export type CorteDocumento = "ninguno" | "intermitente" | "total";
export type AfeccionDocumento = "calzada" | "acera" | "ambas";
export type CategoriaDocumento = 1 | 2 | 3;

export const ETIQUETA_CORTE: Record<CorteDocumento, string> = {
  ninguno: "Sin corte de carril",
  intermitente: "Corte intermitente de carril",
  total: "Corte total de carril",
};

export const ETIQUETA_AFECCION: Record<AfeccionDocumento, string> = {
  calzada: "Calzada (reserva de estacionamiento)",
  acera: "Acera",
  ambas: "Calzada y acera",
};

export const ETIQUETA_CATEGORIA: Record<CategoriaDocumento, string> = {
  1: "Categoría 1ª (Centro / ejes principales)",
  2: "Categoría 2ª (resto M-30)",
  3: "Categoría 3ª (exterior M-30)",
};

export const PASO_PEATONAL_MIN_M = 1.8;

export interface DatosDocumento {
  nombre: string;
  direccion: string;
  distrito: string;
  municipio: string;
  latitud: number;
  longitud: number;
  zbedepCentro: boolean;
  galiboM: number | null;
  baseEnSet: boolean;
  vehiculos: Array<{ etiqueta: string; cantidad: number; metrosUnidad: number | null }>;
  metrosNetos: number | null;
  margenM: number | null;
  metrosTotales: number;
  categoriaFiscal: CategoriaDocumento;
  jornadas: number;
  corte: CorteDocumento;
  afeccion: AfeccionDocumento;
  proyecto: string;
  productora: string;
}

export interface ExtrasDocumento {
  fecha: string; // YYYY-MM-DD
  horario: string;
  jefaturaNombre: string;
  jefaturaTelefono: string;
  metrosReserva: number;
  jornadas: number;
  corte: CorteDocumento;
  afeccion: AfeccionDocumento;
  proyecto: string;
  productora: string;
}

export interface BaseCatalogo extends PuntoGeo {
  id: string;
  nombre: string;
  direccion: string;
  espacioBaseProd: boolean;
}

export interface PuntoEntorno {
  nombre: string;
  metros: number;
}

export interface EntornoDocumento {
  estado: "idle" | "cargando" | "listo" | "error";
  metro: PuntoEntorno | null;
  parking: PuntoEntorno | null;
}

export const HOSPITALES: Array<PuntoGeo & { nombre: string }> = [
  { nombre: "Hospital Universitario La Paz", latitud: 40.4809, longitud: -3.6872 },
  { nombre: "Hospital General Universitario Gregorio Marañón", latitud: 40.4191, longitud: -3.6709 },
  { nombre: "Hospital Clínico San Carlos", latitud: 40.4418, longitud: -3.7193 },
  { nombre: "Hospital Universitario 12 de Octubre", latitud: 40.3753, longitud: -3.6965 },
  { nombre: "Hospital Universitario Fundación Jiménez Díaz", latitud: 40.4428, longitud: -3.7172 },
];

export function hospitalMasCercano(punto: PuntoGeo) {
  let mejor = HOSPITALES[0];
  let mejorKm = Infinity;
  for (const hospital of HOSPITALES) {
    const km = distanciaUrbanaKm(punto, hospital);
    if (km < mejorKm) {
      mejor = hospital;
      mejorKm = km;
    }
  }
  return { ...mejor, km: mejorKm, url: urlGoogleMaps({ ...mejor, direccion: "", municipio: "Madrid" }) };
}

export function baseMasCercanaDocumento(punto: PuntoGeo & { id?: string }, catalogo: BaseCatalogo[]) {
  let mejor: (BaseCatalogo & { km: number }) | null = null;
  for (const candidata of catalogo) {
    if (!candidata.espacioBaseProd || candidata.id === punto.id) continue;
    const km = distanciaUrbanaKm(punto, candidata);
    if (!mejor || km < mejor.km) mejor = { ...candidata, km };
  }
  return mejor;
}

export const urlCoordenadas = (punto: PuntoGeo) =>
  `https://www.google.com/maps/search/?api=1&query=${punto.latitud},${punto.longitud}`;

export function fechaLarga(fechaISO: string) {
  const fecha = new Date(`${fechaISO}T12:00:00`);
  if (Number.isNaN(fecha.getTime())) return fechaISO;
  return fecha.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

const numero = (valor: number) => String(Math.round(valor * 10) / 10).replace(".", ",");

// ---------------------------------------------------------------- Aviso a vecinos

export function textoAviso(datos: DatosDocumento, extras: ExtrasDocumento) {
  const lineas = [
    "AVISO A VECINOS Y COMERCIOS",
    "",
    "Estimados vecinos y comercios de la zona:",
    "",
    `Les informamos de que el ${fechaLarga(extras.fecha)} se realizará un rodaje${extras.proyecto ? ` de la producción «${extras.proyecto}»` : ""} en ${datos.direccion} (${datos.distrito || datos.municipio}).`,
    "",
    `Horario estimado: ${extras.horario}`,
    `Reserva de estacionamiento solicitada: ${numero(extras.metrosReserva)} metros lineales`,
    "",
    "Esta actividad cuenta con la tramitación correspondiente ante el Ayuntamiento de Madrid.",
    "Lamentamos sinceramente las molestias que pueda ocasionar y agradecemos de antemano su comprensión y colaboración.",
    "",
    `Para cualquier consulta o incidencia, pueden contactar con la Jefatura de Localizaciones: ${[extras.jefaturaNombre, extras.jefaturaTelefono].filter(Boolean).join(" · ") || "(indicar contacto)"}`,
  ];
  return lineas.join("\n");
}

// ---------------------------------------------------------------- Memoria técnica

export function textoMemoria(datos: DatosDocumento, extras: ExtrasDocumento) {
  const vehiculos = datos.vehiculos.filter((vehiculo) => vehiculo.cantidad > 0);
  const necesitaCorte = extras.corte !== "ninguno";
  const lineas = [
    "MEMORIA TÉCNICA PARA SOLICITUD DE OCUPACIÓN DE VÍA PÚBLICA",
    "Rodaje audiovisual · Ayuntamiento de Madrid · Negociado de Autorizaciones de Rodaje",
    "",
    "1. DATOS DE LA PRODUCCIÓN",
    `Producción: ${extras.proyecto || "(indicar)"}`,
    `Productora solicitante: ${extras.productora || "(indicar)"}`,
    `Fecha prevista: ${fechaLarga(extras.fecha)} (${extras.jornadas} ${extras.jornadas === 1 ? "jornada" : "jornadas"} de ocupación)`,
    `Horario estimado: ${extras.horario}`,
    "",
    "2. UBICACIÓN",
    `Localización: ${datos.nombre}`,
    `Dirección: ${datos.direccion}`,
    `Distrito: ${datos.distrito || datos.municipio}`,
    `Coordenadas GPS (WGS84): ${datos.latitud.toFixed(6)}, ${datos.longitud.toFixed(6)}`,
    `Categoría fiscal de la vía: ${ETIQUETA_CATEGORIA[datos.categoriaFiscal]}`,
    "",
    "3. OCUPACIÓN SOLICITADA",
    "Vehículos técnicos:",
    ...(vehiculos.length > 0
      ? vehiculos.map(
          (vehiculo) =>
            `  - ${vehiculo.cantidad} × ${vehiculo.etiqueta}${vehiculo.metrosUnidad ? ` (${numero(vehiculo.metrosUnidad)} m por unidad)` : ""}`,
        )
      : ["  - (sin desglose de vehículos indicado)"]),
    ...(datos.metrosNetos != null ? [`Metros lineales netos: ${numero(datos.metrosNetos)} m`] : []),
    ...(datos.margenM != null ? [`Margen de maniobra: ${numero(datos.margenM)} m`] : []),
    `Metros lineales de reserva solicitados: ${numero(extras.metrosReserva)} m`,
    `Zona afectada: ${ETIQUETA_AFECCION[extras.afeccion]}`,
    "",
    "4. CORTE DE TRÁFICO Y AFECCIONES",
    necesitaCorte
      ? `Se solicita ${extras.corte === "total" ? "corte total" : "corte intermitente"} de carril durante las tareas de rodaje, con personal de producción regulando el paso.`
      : "No se solicita corte de carril; la actividad se limita a la reserva de estacionamiento indicada.",
    `Afección a acera y calzada: ${ETIQUETA_AFECCION[extras.afeccion]}.`,
    datos.zbedepCentro
      ? "Acceso a ZBEDEP Distrito Centro: SÍ. Se tramitará con antelación la autorización de las matrículas de los vehículos de producción."
      : "Acceso a ZBEDEP Distrito Centro: no requerido (la localización queda fuera del perímetro).",
    "",
    "5. MEDIDAS DE SEGURIDAD Y PASO PEATONAL",
    `  - Se garantiza un paso peatonal libre de, como mínimo, ${PASO_PEATONAL_MIN_M.toFixed(2).replace(".", ",")} m en la acera, conforme a la ordenanza.`,
    "  - Balizamiento y señalización de la zona de rodaje, y personal de producción para el control del tránsito peatonal.",
    "  - Cableado protegido con pasacables y sin obstaculizar accesos a portales, vados, paradas de transporte público ni pasos de peatones.",
    "  - Se mantendrá libre el acceso de vehículos de emergencia en todo momento.",
    "",
    "6. CONTACTO",
    `Responsable de localizaciones: ${[extras.jefaturaNombre, extras.jefaturaTelefono].filter(Boolean).join(" · ") || "(indicar contacto)"}`,
  ];
  return lineas.join("\n");
}

// ---------------------------------------------------------------- Anexo orden de rodaje

export function textoOrden(
  datos: DatosDocumento,
  extras: ExtrasDocumento,
  catalogo: BaseCatalogo[],
  entorno: EntornoDocumento,
) {
  const punto: PuntoGeo = { latitud: datos.latitud, longitud: datos.longitud };
  const base = datos.baseEnSet ? null : baseMasCercanaDocumento(punto, catalogo);
  const hospital = hospitalMasCercano(punto);
  const avisos: string[] = [];
  if (datos.zbedepCentro) avisos.push("ZBEDEP Distrito Centro: acceso solo con matrícula autorizada previamente");
  if (datos.galiboM != null) {
    avisos.push(`Gálibo máximo: ${numero(datos.galiboM)} m${datos.galiboM < 3.5 ? " (restricción de altura para camiones grandes)" : ""}`);
  }
  const busquedaCerca = (termino: string) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${termino} cerca de ${datos.latitud},${datos.longitud}`)}`;

  const lineas = [
    `ORDEN DE RODAJE · ANEXO DE LOCALIZACIÓN${extras.proyecto ? ` · ${extras.proyecto}` : ""}`,
    `Fecha: ${fechaLarga(extras.fecha)} · ${extras.horario}`,
    "",
    `SET: ${datos.nombre}`,
    `Dirección: ${datos.direccion}${datos.distrito ? ` (${datos.distrito})` : ""}`,
    `Mapa: ${urlGoogleMaps({ nombre: datos.nombre, direccion: datos.direccion, municipio: datos.municipio, latitud: datos.latitud, longitud: datos.longitud })}`,
    "",
    `BASE DE PRODUCCIÓN / CATERING: ${
      datos.baseEnSet
        ? "propia en el set"
        : base
          ? `${base.nombre} (~${formatearKm(base.km)}) · ${urlCoordenadas(base)}`
          : "sin base en el catálogo"
    }`,
    `METRO MÁS CERCANO: ${
      entorno.metro
        ? `${entorno.metro.nombre} (~${entorno.metro.metros} m a pie)`
        : `sin datos automáticos · ${busquedaCerca("Metro")}`
    }`,
    `PARKING PÚBLICO MÁS CERCANO: ${
      entorno.parking
        ? `${entorno.parking.nombre} (~${entorno.parking.metros} m a pie)`
        : `sin datos automáticos · ${busquedaCerca("Parking")}`
    }`,
    `HOSPITAL DE REFERENCIA: ${hospital.nombre} (~${formatearKm(hospital.km)}) · ${hospital.url}`,
    "",
    `AVISOS DE ACCESO: ${avisos.length > 0 ? avisos.join(" · ") : "sin avisos especiales"}`,
    `CONTACTO JEFATURA DE LOCALIZACIONES: ${[extras.jefaturaNombre, extras.jefaturaTelefono].filter(Boolean).join(" · ") || "(indicar contacto)"}`,
  ];
  return lineas.join("\n");
}

// ---------------------------------------------------------------- Entorno (Overpass)

const ENDPOINTS_OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];

interface ElementoOverpass {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

async function consultarOverpass(consulta: string, limiteMs: number): Promise<ElementoOverpass[]> {
  const peticiones = ENDPOINTS_OVERPASS.map(async (endpoint) => {
    const respuesta = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `data=${encodeURIComponent(consulta)}`,
      signal: AbortSignal.timeout(limiteMs),
    });
    if (!respuesta.ok) throw new Error(`Overpass ${respuesta.status}`);
    const datos = (await respuesta.json()) as { elements?: ElementoOverpass[] };
    return datos.elements ?? [];
  });
  return Promise.any(peticiones);
}

function masCercano(elementos: ElementoOverpass[], punto: PuntoGeo, nombrePorDefecto: string): PuntoEntorno | null {
  let mejor: PuntoEntorno | null = null;
  for (const elemento of elementos) {
    const latitud = elemento.lat ?? elemento.center?.lat;
    const longitud = elemento.lon ?? elemento.center?.lon;
    if (latitud === undefined || longitud === undefined) continue;
    const metros = Math.round((distanciaUrbanaKm(punto, { latitud, longitud }) * 1000) / 10) * 10;
    if (!mejor || metros < mejor.metros) mejor = { nombre: elemento.tags?.name?.trim() || nombrePorDefecto, metros };
  }
  return mejor;
}

// Metro y parking público más cercanos. Si el servicio no responde a tiempo, devuelve nulos.
export async function buscarEntorno(punto: PuntoGeo, limiteMs = 12000): Promise<Pick<EntornoDocumento, "metro" | "parking">> {
  const { latitud, longitud } = punto;
  const consultaMetro = `[out:json][timeout:10];(node(around:1500,${latitud},${longitud})["station"="subway"];node(around:1500,${latitud},${longitud})["railway"="station"]["subway"="yes"];);out body 30;`;
  const consultaParking = `[out:json][timeout:10];(nwr(around:600,${latitud},${longitud})["amenity"="parking"]["access"!~"private|customers|permit|no"];);out center 60;`;
  const [metro, parking] = await Promise.allSettled([
    consultarOverpass(consultaMetro, limiteMs),
    consultarOverpass(consultaParking, limiteMs),
  ]);
  return {
    metro: metro.status === "fulfilled" ? masCercano(metro.value, punto, "Estación de Metro") : null,
    parking: parking.status === "fulfilled" ? masCercano(parking.value, punto, "Aparcamiento público") : null,
  };
}
