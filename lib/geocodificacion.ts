import { direccionDesdeNominatim } from "./direccion";

export interface DireccionResuelta {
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
  const datos = (await respuesta.json()) as { address?: Record<string, string> };
  const address = datos.address ?? {};
  const postal = direccionDesdeNominatim(address);
  const calle = postal.calle ? `${postal.calle}${postal.numero ? `, ${postal.numero}` : ""}` : "";
  const enMadrid = postal.municipio.toLocaleLowerCase("es") === "madrid";
  return {
    direccion: calle || postal.direccion,
    municipio: postal.municipio,
    distrito: enMadrid ? address.city_district?.trim() || postal.distritoBarrio || "" : postal.municipio,
    codigoPostal: postal.codigoPostal,
    sinCalle: postal.sinCalle,
  };
}
