import { territorioDe } from "./territorio";
import { direccionDesdeNominatim } from "./direccion";

export interface DireccionResuelta {
  /** Nombre del lugar o negocio en el punto, si OpenStreetMap lo tiene. */
  nombre: string | null;
  /** Calle y número, o la dirección completa si Nominatim no devuelve calle. */
  direccion: string;
  municipio: string;
  /** Distrito oficial en Madrid capital; en otros municipios, el propio municipio. */
  distrito: string;
  codigoPostal: string | null;
  sinCalle: boolean;
}

/** Geocodificación inversa (OpenStreetMap Nominatim) de unas coordenadas a dirección y distrito. */
export async function direccionDesdeCoordenadas(latitud: number, longitud: number, senal?: AbortSignal): Promise<DireccionResuelta> {
  const parametros = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitud),
    lon: String(longitud),
    zoom: "18",
    addressdetails: "1",
    "accept-language": "es",
  });
  const respuesta = await fetch(`https://nominatim.openstreetmap.org/reverse?${parametros}`, {
    signal: senal ?? AbortSignal.timeout(10000),
  });
  if (!respuesta.ok) throw new Error(`Nominatim ${respuesta.status}`);
  const datos = (await respuesta.json()) as { name?: string; address?: Record<string, string> };
  const address = datos.address ?? {};
  const postal = direccionDesdeNominatim(address);
  const calle = postal.calle ? `${postal.calle}${postal.numero ? `, ${postal.numero}` : ""}` : "";
  const enMadrid = postal.municipio.toLocaleLowerCase("es") === "madrid";
  // Una calle como "nombre" no sirve de título.
  const nombre = datos.name?.trim() && datos.name.trim() !== postal.calle ? datos.name.trim() : null;
  return {
    nombre,
    direccion: calle || postal.direccion,
    municipio: postal.municipio,
    distrito: enMadrid ? address.city_district?.trim() || postal.distritoBarrio || "" : postal.municipio,
    codigoPostal: postal.codigoPostal,
    sinCalle: postal.sinCalle,
  };
}

export interface PuntoDeDireccion {
  latitud: number;
  longitud: number;
  direccion: string;
  municipio: string;
  distrito: string;
}

/**
 * Geocodificación directa con Nominatim, con preferencia por la Comunidad de Madrid. Nominatim admite como máximo
 * una petición por segundo: quien llame en lote debe espaciarlas.
 */
export async function puntoDesdeDireccion(direccion: string, municipio: string, senal?: AbortSignal): Promise<PuntoDeDireccion | null> {
  const lugar = municipio.trim() || "Madrid";
  const consulta = direccion.toLocaleLowerCase("es").includes(lugar.toLocaleLowerCase("es")) ? direccion : `${direccion}, ${lugar}`;
  const parametros = new URLSearchParams({
    format: "jsonv2",
    q: consulta,
    limit: "1",
    addressdetails: "1",
    countrycodes: "es",
    // Preferencia (no obligatoria) por la comunidad del municipio indicado; sin dato, la Comunidad de Madrid.
    viewbox: territorioDe({ municipio: lugar })?.comunidad.viewbox ?? "-4.58,41.17,-3.05,39.88",
    "accept-language": "es",
  });
  const respuesta = await fetch(`https://nominatim.openstreetmap.org/search?${parametros}`, {
    signal: senal ?? AbortSignal.timeout(10000),
  });
  if (!respuesta.ok) throw new Error(`Nominatim ${respuesta.status}`);
  const [primero] = (await respuesta.json()) as { lat?: string; lon?: string; address?: Record<string, string> }[];
  const latitud = Number(primero?.lat);
  const longitud = Number(primero?.lon);
  if (!primero || !Number.isFinite(latitud) || !Number.isFinite(longitud)) return null;
  const address = primero.address ?? {};
  const postal = direccionDesdeNominatim(address);
  const enMadrid = postal.municipio.toLocaleLowerCase("es") === "madrid";
  return {
    latitud,
    longitud,
    direccion: postal.calle ? `${postal.calle}${postal.numero ? `, ${postal.numero}` : ""}` : postal.direccion,
    municipio: postal.municipio,
    distrito: enMadrid ? address.city_district?.trim() || postal.distritoBarrio || "" : postal.municipio,
  };
}
