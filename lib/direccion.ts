// Utilidades de dirección postal y enlaces a Google Maps (compartidas por cliente y servidor).

const CLAVES_CALLE = [
  "road",
  "pedestrian",
  "footway",
  "path",
  "cycleway",
  "living_street",
  "square",
  "residential",
  "service",
] as const;

const CLAVES_MUNICIPIO = ["city", "town", "village", "municipality"] as const;
const CLAVES_DISTRITO = ["city_district", "suburb", "borough", "neighbourhood", "quarter"] as const;

function primero(address: Record<string, string> | undefined, claves: readonly string[]) {
  for (const clave of claves) {
    const valor = address?.[clave]?.trim();
    if (valor) return valor;
  }
  return null;
}

// Dirección legible: "[Tipo de vía y nombre], [número], [Distrito/Barrio], [Municipio]".
export function direccionDesdeNominatim(
  address: Record<string, string> | undefined,
  municipioPorDefecto = "Madrid",
) {
  const calle = primero(address, CLAVES_CALLE);
  const numero = address?.house_number?.trim() || null;
  const distrito = primero(address, CLAVES_DISTRITO);
  const municipio = primero(address, CLAVES_MUNICIPIO) ?? municipioPorDefecto;

  const direccion = [calle, calle ? numero : null, distrito, municipio]
    .filter((parte): parte is string => Boolean(parte))
    .join(", ");

  return {
    direccion,
    calle,
    numero,
    codigoPostal: address?.postcode?.trim() || null,
    distritoBarrio: distrito,
    municipio,
    sinCalle: calle === null,
  };
}

function dmsADecimal(grados: string, minutos: string, segundos: string, hemisferio: string) {
  const valor = Number(grados) + Number(minutos) / 60 + Number(segundos.replace(",", ".")) / 3600;
  return /[SWO]/i.test(hemisferio) ? -valor : valor;
}

const coordenadasValidas = (latitud: number, longitud: number) =>
  Number.isFinite(latitud) && Number.isFinite(longitud) && Math.abs(latitud) <= 90 && Math.abs(longitud) <= 180;

// Extrae coordenadas de un enlace de Google Maps, de "lat, lng" o de grados/minutos/segundos.
export function extraerCoordenadas(texto: string): { latitud: number; longitud: number; nombre: string | null } | null {
  const valor = texto.trim();
  let nombre: string | null = null;
  const lugar = valor.match(/\/maps\/place\/([^/@?]+)/);
  if (lugar) {
    try {
      nombre = decodeURIComponent(lugar[1].replace(/\+/g, " ")).trim() || null;
    } catch {
      nombre = null;
    }
  }

  const patrones = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // punto exacto del lugar
    /[?&](?:q|query|ll|center|viewpoint|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /^(-?\d{1,2}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)$/,
  ];
  for (const patron of patrones) {
    const encontrado = valor.match(patron);
    if (encontrado) {
      const latitud = Number(encontrado[1].replace(",", "."));
      const longitud = Number(encontrado[2].replace(",", "."));
      if (coordenadasValidas(latitud, longitud)) return { latitud, longitud, nombre };
    }
  }

  const dms = valor.match(
    /(\d{1,2})\s*°\s*(\d{1,2})\s*['’′]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:"|”|″|'')?\s*([NS])\s*,?\s*(\d{1,3})\s*°\s*(\d{1,2})\s*['’′]\s*(\d{1,2}(?:[.,]\d+)?)\s*(?:"|”|″|'')?\s*([EWO])/i,
  );
  if (dms) {
    const latitud = dmsADecimal(dms[1], dms[2], dms[3], dms[4]);
    const longitud = dmsADecimal(dms[5], dms[6], dms[7], dms[8]);
    if (coordenadasValidas(latitud, longitud)) return { latitud, longitud, nombre };
  }
  return null;
}

export const esEnlaceCortoMaps = (texto: string) => /maps\.app\.goo\.gl|goo\.gl\/maps/i.test(texto);

// Detecta textos que son coordenadas crudas (40.41, -3.70 / 40°22'49"N 3°42'33"W).
export function esDireccionDeCoordenadas(texto: string | null | undefined) {
  const valor = (texto ?? "").trim();
  if (!valor) return false;
  return (
    /^-?\d{1,3}(?:[.,]\d+)?\s*[,;]\s*-?\d{1,3}(?:[.,]\d+)?$/.test(valor) ||
    /\d+\s*°\s*\d+/.test(valor)
  );
}

// URL oficial de búsqueda de Google Maps: nombre + dirección + Madrid; coordenadas solo como respaldo.
export function urlGoogleMaps(lugar: {
  nombre?: string | null;
  direccion?: string | null;
  municipio?: string | null;
  latitud: number;
  longitud: number;
}) {
  const nombre = lugar.nombre?.trim() ?? "";
  const direccion = esDireccionDeCoordenadas(lugar.direccion) ? "" : (lugar.direccion?.trim() ?? "");

  if (!nombre && !direccion) {
    return `https://www.google.com/maps/search/?api=1&query=${lugar.latitud},${lugar.longitud}`;
  }

  const partes = [nombre, direccion].filter(Boolean);
  const municipio = lugar.municipio?.trim() || "Madrid";
  const textoPrevio = partes.join(" ").toLocaleLowerCase("es");
  if (!textoPrevio.includes(municipio.toLocaleLowerCase("es"))) partes.push(municipio);

  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.join(", "))}`;
}

// Vista panorámica de Street View en las coordenadas exactas.
export function urlStreetView(latitud: number, longitud: number) {
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${latitud},${longitud}`;
}

// Visor cartográfico de la Sede Electrónica del Catastro. No se ha verificado un enlace profundo
// con coordenadas, por lo que se abre el visor y las coordenadas se copian al portapapeles.
export const URL_VISOR_CATASTRO = "https://www1.sedecatastro.gob.es/Cartografia/mapa.aspx";

export type PuntoGeo = { latitud: number; longitud: number };

// Distancia haversine en km con factor urbano 1,3x (trayecto urbano estimado).
export const FACTOR_URBANO = 1.3;

// Distancia en línea recta (haversine) en km.
export function distanciaHaversineKm(a: PuntoGeo, b: PuntoGeo) {
  const radio = 6371;
  const aRad = (grados: number) => (grados * Math.PI) / 180;
  const dLat = aRad(b.latitud - a.latitud);
  const dLng = aRad(b.longitud - a.longitud);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aRad(a.latitud)) * Math.cos(aRad(b.latitud)) * Math.sin(dLng / 2) ** 2;
  return 2 * radio * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function distanciaUrbanaKm(a: PuntoGeo, b: PuntoGeo) {
  return distanciaHaversineKm(a, b) * FACTOR_URBANO;
}

export const formatearKm = (km: number) => `${km.toFixed(1).replace(".", ",")} km`;

// ---------- Traslados y rutas ----------

export const VELOCIDAD_URBANA_KMH = 28;
export const APARCAMIENTO_MIN = 10;

/** Traslado orientativo en vehículo entre dos puntos (sin tráfico en tiempo real). */
export function trasladoUrbano(a: PuntoGeo, b: PuntoGeo) {
  const km = distanciaUrbanaKm(a, b);
  return { km, minutos: Math.round((km / VELOCIDAD_URBANA_KMH) * 60 + APARCAMIENTO_MIN) };
}

/** Ruta en coche en Google Maps; sin origen, parte de la ubicación actual del dispositivo. */
export function urlRuta(destino: PuntoGeo, origen?: PuntoGeo) {
  const punto = (p: PuntoGeo) => `${p.latitud},${p.longitud}`;
  return `https://www.google.com/maps/dir/?api=1${origen ? `&origin=${punto(origen)}` : ""}&destination=${punto(destino)}&travelmode=driving`;
}

/** Dirección lista para pegar: "calle número, municipio", sin repetir el municipio ni coordenadas sueltas. */
export function direccionLimpia(direccion: string | null | undefined, municipio: string | null | undefined) {
  const calle = esDireccionDeCoordenadas(direccion) ? "" : (direccion ?? "").replace(/\s+/g, " ").trim().replace(/[,;]+$/, "");
  if (!calle) return "";
  const lugar = municipio?.trim() ?? "";
  return lugar && !calle.toLocaleLowerCase("es").includes(lugar.toLocaleLowerCase("es")) ? `${calle}, ${lugar}` : calle;
}
