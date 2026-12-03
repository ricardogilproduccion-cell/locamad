import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { direccionDesdeNominatim } from "@/lib/direccion";
import { PRESETS_TIPOLOGIA, resolverZona, type ZonaBusqueda } from "@/lib/zonas-madrid";
import { comunidadPorId } from "@/lib/territorio";

interface NominatimPlace {
  osm_type: string;
  osm_id: number;
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
  address?: Record<string, string>;
}

// Rectángulos aproximados (oeste,norte,este,sur) para acotar Nominatim.
const VIEWBOX_CAM = "-4.58,41.17,-3.05,39.88";
const VIEWBOX_MADRID_CAPITAL = "-3.89,40.64,-3.52,40.31";

const INTERVALO_NOMINATIM_MS = 1100;
const ESPERA_MAXIMA_MS = 8000;
const MAX_CONSULTAS = 5;
const MAX_RESULTADOS = 12;

let proximaConsultaNominatim = 0;

// Nominatim admite como máximo 1 petición por segundo: las consultas se encolan.
async function esperarTurno() {
  const ahora = Date.now();
  const espera = Math.max(0, proximaConsultaNominatim - ahora);
  if (espera > ESPERA_MAXIMA_MS) return false;
  proximaConsultaNominatim = ahora + espera + INTERVALO_NOMINATIM_MS;
  if (espera > 0) await new Promise((resolver) => setTimeout(resolver, espera));
  return true;
}

function esRegistroDeCadenas(value: unknown): value is Record<string, string> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((item) => typeof item === "string")
  );
}

const normalizar = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^distrito (de )?/, "")
    .trim();

function coincide(valor: string | undefined, nombre: string) {
  if (!valor) return false;
  const a = normalizar(valor);
  const b = normalizar(nombre);
  return a === b || a.includes(b) || (a.length >= 6 && b.includes(a));
}

// Comprueba que el resultado pertenece al distrito o municipio elegido.
function perteneceAZona(place: NominatimPlace, zona: ZonaBusqueda) {
  const a = place.address ?? {};
  if (zona.tipo === "distrito") {
    const enMadrid = [a.city, a.town, a.municipality].some((valor) => valor && normalizar(valor) === "madrid");
    return enMadrid && [a.city_district, a.borough, a.suburb, a.quarter].some((valor) => coincide(valor, zona.nombre));
  }
  if (zona.tipo === "municipio") {
    return [a.city, a.town, a.village, a.municipality].some((valor) => coincide(valor, zona.nombre));
  }
  return true;
}

function inferirTipoEspacio(query: string) {
  const termino = normalizar(query);

  if (/vintage|anos? 7[08]|setenta|ochenta/.test(termino)) return "Interior vintage";
  if (/brutal|institucional/.test(termino)) return "Edificio institucional";
  if (/nave|industrial|fabrica|almacen/.test(termino)) return "Nave industrial";
  if (/hospital|clinica|comisaria|policia/.test(termino)) return "Hospital / comisaría";
  if (/vivienda|atico|piso|casa/.test(termino)) return "Vivienda";
  if (/comercial|farmacia|tienda|local/.test(termino)) return "Local comercial";
  return "Exterior";
}

interface Consulta {
  texto: string;
  viewbox: string | null;
}

function construirConsultas(terminos: string[], zona: ZonaBusqueda, zonasPreferentes?: string[]): Consulta[] {
  return terminos.slice(0, MAX_CONSULTAS).map((termino, indice) => {
    if (zona.tipo === "comunidad" || zona.tipo === "unidad") {
      // Comunidades ampliadas: se acota al rectángulo de la comunidad y se nombra la zona. Las zonas preferentes de los
      // presets son de Madrid y aquí no se usan.
      const comunidad = comunidadPorId(zona.comunidad ?? "");
      return { texto: `${termino}, ${zona.nombre}${zona.tipo === "unidad" && comunidad ? `, ${comunidad.nombre}` : ""}`, viewbox: comunidad?.viewbox ?? null };
    }
    if (zona.tipo === "distrito") return { texto: `${termino}, ${zona.nombre}, Madrid`, viewbox: VIEWBOX_MADRID_CAPITAL };
    if (zona.tipo === "municipio") return { texto: `${termino}, ${zona.nombre}, Comunidad de Madrid`, viewbox: VIEWBOX_CAM };
    if (zona.tipo === "texto") return { texto: `${termino}, ${zona.nombre}`, viewbox: null };
    if (zonasPreferentes && zonasPreferentes.length > 0) {
      return { texto: `${termino}, ${zonasPreferentes[indice % zonasPreferentes.length]}, Madrid`, viewbox: VIEWBOX_CAM };
    }
    return { texto: `${termino}, Comunidad de Madrid`, viewbox: VIEWBOX_CAM };
  });
}

/**
 * Búsqueda de lugares en internet (proxy de Nominatim). Exige sesión iniciada: sin ella, cualquiera podría gastar la cola
 * de consultas compartida de este servidor. Va antes que cualquier otra cosa: ni se valida ni se consulta nada.
 * Los roles de solo consulta también pueden buscar (la interfaz la usa al escribir en el buscador); crear fichas a
 * partir de un resultado sigue exigiendo rol de gestión en /api/localizaciones.
 */
export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) {
    return Response.json({ error: "Inicia sesión para buscar en internet." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() ?? "";
  const presetId = searchParams.get("preset")?.trim() ?? "";
  const zonaParametro = searchParams.get("zona")?.trim() || "cam";
  const preset = PRESETS_TIPOLOGIA.find((candidato) => candidato.id === presetId);

  if ((!query && !preset) || query.length > 120 || zonaParametro.length > 100) {
    return Response.json(
      { error: "Indica una búsqueda de hasta 120 caracteres o elige una tipología, y una zona de hasta 100 caracteres." },
      { status: 400 },
    );
  }

  const zona = resolverZona(zonaParametro);
  const consultas = preset
    ? construirConsultas(preset.terminos, zona, preset.zonasPreferentes)
    : construirConsultas([query], zona);
  const tipoEspacio = preset ? preset.tipoEspacio : inferirTipoEspacio(query);

  const vistos = new Set<string>();
  const lugares: NominatimPlace[] = [];
  let consultasCorrectas = 0;

  for (const consulta of consultas) {
    if (!(await esperarTurno())) {
      if (consultasCorrectas === 0) {
        return Response.json(
          { error: "Hay demasiadas búsquedas en curso. Espera un momento y vuelve a intentarlo." },
          { status: 429, headers: { "Retry-After": "2" } },
        );
      }
      break;
    }

    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("q", consulta.texto);
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", preset ? "6" : "8");
    url.searchParams.set("countrycodes", "es");
    url.searchParams.set("accept-language", "es");
    if (consulta.viewbox) {
      url.searchParams.set("viewbox", consulta.viewbox);
      url.searchParams.set("bounded", "1");
    }

    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "LocaMad/0.1.0 (location scouting search)" },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        console.error("OpenStreetMap search failed with status", response.status);
        continue;
      }
      const places: unknown = await response.json();
      if (!Array.isArray(places)) continue;
      consultasCorrectas += 1;

      for (const place of places) {
        if (
          typeof place === "object" &&
          place !== null &&
          typeof place.osm_type === "string" &&
          typeof place.osm_id === "number" &&
          typeof place.display_name === "string" &&
          typeof place.lat === "string" &&
          typeof place.lon === "string" &&
          (!("name" in place) || typeof place.name === "string") &&
          (!("address" in place) || esRegistroDeCadenas(place.address))
        ) {
          const typed = place as NominatimPlace;
          const clave = `${typed.osm_type}-${typed.osm_id}`;
          if (!vistos.has(clave) && perteneceAZona(typed, zona)) {
            vistos.add(clave);
            lugares.push(typed);
          }
        }
      }
    } catch (error) {
      console.error("Could not reach OpenStreetMap search.", error);
    }
  }

  if (consultasCorrectas === 0) {
    return Response.json({ error: "No se pudo completar la búsqueda en internet." }, { status: 502 });
  }

  const results = lugares
    .map((place) => {
      const postal = direccionDesdeNominatim(place.address, zona.tipo === "municipio" ? zona.nombre : (zona.municipioPorDefecto ?? (zona.tipo === "comunidad" ? zona.nombre : "Madrid")));
      return {
        id: `${place.osm_type}-${place.osm_id}`,
        nombre: place.name?.trim() || place.display_name.split(",")[0].trim(),
        direccion: postal.direccion,
        sinCalle: postal.sinCalle,
        lat: Number(place.lat),
        lng: Number(place.lon),
        municipio: postal.municipio,
        distritoBarrio: postal.distritoBarrio,
        tipoEspacio,
      };
    })
    .filter(
      (place) =>
        place.nombre.length > 0 &&
        Number.isFinite(place.lat) &&
        Number.isFinite(place.lng) &&
        place.lat >= -90 &&
        place.lat <= 90 &&
        place.lng >= -180 &&
        place.lng <= 180,
    )
    .slice(0, MAX_RESULTADOS);

  return Response.json({ results });
}
