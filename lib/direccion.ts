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
    distritoBarrio: distrito,
    municipio,
    sinCalle: calle === null,
  };
}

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
