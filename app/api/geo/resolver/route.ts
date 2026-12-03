import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { direccionDesdeNominatim, esEnlaceCortoMaps, extraerCoordenadas, urlGoogleMaps, urlStreetView } from "@/lib/direccion";
import { evaluarNormativaMadrid } from "@/lib/madridNormativa";
import { esComunidadDeMadrid, territorioDe } from "@/lib/territorio";

/**
 * Resuelve un enlace de Google Maps (completo o corto) o unas coordenadas "lat, lng" y devuelve la ubicación con su
 * dirección (geocodificación inversa con Nominatim / OpenStreetMap), la pertenencia a ZBEDEP y los enlaces a Google Maps
 * y Street View. Cuerpo: { texto: string }.
 *
 * Seguridad: los enlaces cortos se siguen en el servidor solo hacia dominios de Google, por HTTPS y con un máximo de
 * saltos, para que no pueda usarse como proxy hacia otras direcciones.
 */

const MAX_TEXTO = 2000;
const MAX_SALTOS = 6;
const HOSTS_PERMITIDOS = /^(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.|consent\.)?google\.(?:com|es))$/i;
const AGENTE = "LocaMAD/1.0 (herramienta de scouting de localizaciones)";

const hostPermitido = (url: URL) => url.protocol === "https:" && HOSTS_PERMITIDOS.test(url.hostname);

/** Sigue las redirecciones de un enlace corto de Google Maps y devuelve la URL final (o la última válida). */
async function seguirEnlaceCorto(inicial: string): Promise<{ url: string; cuerpo: string }> {
  let actual = inicial;
  let cuerpo = "";
  for (let salto = 0; salto < MAX_SALTOS; salto += 1) {
    const url = new URL(actual);
    if (!hostPermitido(url)) break;
    const respuesta = await fetch(url, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LocaMAD/1.0)", "Accept-Language": "es" },
      signal: AbortSignal.timeout(8000),
    });
    const destino = respuesta.headers.get("location");
    if (respuesta.status >= 300 && respuesta.status < 400 && destino) {
      actual = new URL(destino, url).toString();
      // Si ya trae coordenadas no hace falta seguir.
      if (extraerCoordenadas(actual)) break;
      continue;
    }
    // Sin más redirecciones: se lee el principio de la página por si lleva las coordenadas en el HTML.
    cuerpo = (await respuesta.text()).slice(0, 300_000);
    break;
  }
  return { url: actual, cuerpo };
}

const enlaceDeTexto = (texto: string) => texto.match(/https?:\/\/[^\s"'<>]+/i)?.[0] ?? null;

export async function POST(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ ok: false, error: "Inicia sesión para usar el alta rápida." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ ok: false, error: "Tu rol no permite crear localizaciones." }, { status: 403 });
  }

  let texto = "";
  try {
    const cuerpo = (await request.json()) as { texto?: unknown };
    texto = typeof cuerpo.texto === "string" ? cuerpo.texto.trim() : "";
  } catch {
    return Response.json({ ok: false, error: "No se pudo leer la petición." }, { status: 400 });
  }
  if (!texto || texto.length > MAX_TEXTO) return Response.json({ ok: false, error: "Pega un enlace de Google Maps o coordenadas (lat, lng)." }, { status: 400 });

  let punto = extraerCoordenadas(texto);
  if (!punto) {
    const enlace = enlaceDeTexto(texto);
    if (!enlace || !(esEnlaceCortoMaps(enlace) || /google\.(?:com|es)\/maps/i.test(enlace))) {
      return Response.json({ ok: false, error: "No se encontraron coordenadas. Pega un enlace de Google Maps o «lat, lng»." }, { status: 422 });
    }
    try {
      const resuelto = await seguirEnlaceCorto(enlace);
      punto =
        extraerCoordenadas(resuelto.url) ??
        extraerCoordenadas(decodeURIComponent(resuelto.url)) ??
        (resuelto.cuerpo ? extraerCoordenadas(resuelto.cuerpo.match(/@-?\d+\.\d+,-?\d+\.\d+/)?.[0] ?? resuelto.cuerpo.match(/!3d-?\d+\.\d+!4d-?\d+\.\d+/)?.[0] ?? "") : null);
    } catch {
      return Response.json({ ok: false, error: "No se pudo abrir el enlace corto. Pega la URL completa o las coordenadas." }, { status: 502 });
    }
    if (!punto) return Response.json({ ok: false, error: "El enlace no contiene coordenadas. Ábrelo en Google Maps y copia la URL completa o «lat, lng»." }, { status: 422 });
  }

  const { latitud, longitud } = punto;
  let address: Record<string, string> = {};
  let nombre = punto.nombre;
  let geocodificado = true;
  try {
    const parametros = new URLSearchParams({ format: "jsonv2", lat: String(latitud), lon: String(longitud), zoom: "18", addressdetails: "1", "accept-language": "es" });
    const respuesta = await fetch(`https://nominatim.openstreetmap.org/reverse?${parametros}`, {
      headers: { "User-Agent": AGENTE, "Accept-Language": "es" },
      signal: AbortSignal.timeout(10000),
    });
    if (!respuesta.ok) throw new Error(String(respuesta.status));
    const datos = (await respuesta.json()) as { name?: string; address?: Record<string, string> };
    address = datos.address ?? {};
    nombre = nombre ?? (datos.name?.trim() || null);
  } catch {
    geocodificado = false;
  }

  const postal = direccionDesdeNominatim(address);
  const enMadrid = postal.municipio.toLocaleLowerCase("es") === "madrid";
  const distrito = enMadrid ? address.city_district?.trim() || postal.distritoBarrio || "" : postal.municipio;
  const calle = postal.calle ? `${postal.calle}${postal.numero ? `, ${postal.numero}` : ""}` : "";
  // Sin geocodificar, la normativa de Madrid solo se evalúa si el punto no está en otra comunidad (Valladolid, Tenerife…).
  const normativa = enMadrid || (!geocodificado && esComunidadDeMadrid({ latitud, longitud })) ? evaluarNormativaMadrid(latitud, longitud, distrito, `${calle} ${postal.codigoPostal ?? ""}`) : null;

  const territorio = territorioDe({ municipio: postal.municipio, direccion: calle, latitud, longitud });
  return Response.json({
    ok: true,
    geocodificado,
    // Comunidad y provincia o isla derivadas del punto (null = fuera de las cinco comunidades del ámbito).
    territorio: territorio ? { comunidad: territorio.comunidad.id, unidad: territorio.unidad.id } : null,
    latitud,
    longitud,
    nombre,
    address,
    calle,
    barrio: address.neighbourhood?.trim() || address.suburb?.trim() || null,
    distrito,
    municipio: postal.municipio,
    codigoPostal: postal.codigoPostal,
    zbedepCentro: normativa?.enZbedepCentro ?? false,
    zbedepPlazaEliptica: normativa?.enZbedepPlazaEliptica ?? false,
    urlMaps: urlGoogleMaps({ latitud, longitud }),
    urlStreetView: urlStreetView(latitud, longitud),
  });
}
