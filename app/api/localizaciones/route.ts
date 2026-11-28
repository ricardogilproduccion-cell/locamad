import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { prisma } from "@/lib/prisma";
import { detectarZbedep } from "@/lib/zbedep";
import { direccionDesdeNominatim, esDireccionDeCoordenadas } from "@/lib/direccion";

const localizacionSelect = {
  id: true,
  nombre: true,
  tipoEspacio: true,
  estilo: true,
  direccion: true,
  municipio: true,
  distritoBarrio: true,
  latitud: true,
  longitud: true,
  titularidad: true,
  potenciaElectricaKw: true,
  tomaAgua: true,
  aseosDisponibles: true,
  galiboCamionesM: true,
  espacioBaseProd: true,
  metrosLineales: true,
  desgloseVehiculos: true,
  tipoEstacionamiento: true,
  afeccionTrafico: true,
  notasPermisos: true,
  nivelRuidoDb: true,
  orientacionLuz: true,
  esZbe: true,
  esZbedepCentro: true,
  aparcamientoSer: true,
  fotos: true,
  permisos: {
    select: {
      id: true,
      tipo: true,
      estado: true,
      numeroRegistro: true,
      organismo: true,
      fechaSolicitud: true,
      fechaRodajeInicio: true,
      fechaRodajeFin: true,
    },
  },
  valoracion: true,
  estado: true,
  asignaciones: {
    select: {
      id: true,
      proyectoId: true,
      localizacionId: true,
      estadoScouting: true,
      diasRodajeEstimados: true,
      notasProduccion: true,
      proyecto: { select: { id: true, nombre: true, tipo: true } },
    },
  },
  contactos: {
    select: {
      id: true,
      nombre: true,
      telefono: true,
      email: true,
      rolCargo: true,
      notasTrato: true,
    },
  },
} as const;

const resultadoBusquedaSelect = {
  id: true,
  nombre: true,
  tipoEspacio: true,
  estilo: true,
  direccion: true,
  municipio: true,
  distritoBarrio: true,
  latitud: true,
  longitud: true,
} as const;

export async function GET(request: Request) {
  if (!(await getServerSession(authOptions))) {
    return Response.json({ error: "Inicia sesión para buscar en el catálogo." }, { status: 401 });
  }
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!query || query.length > 120) {
    return Response.json({ error: "Indica un término de búsqueda de hasta 120 caracteres." }, { status: 400 });
  }

  try {
    const results = await prisma.localizacion.findMany({
      where: {
        OR: [
          { nombre: { contains: query, mode: "insensitive" } },
          { tipoEspacio: { contains: query, mode: "insensitive" } },
          { direccion: { contains: query, mode: "insensitive" } },
          { estilo: { contains: query, mode: "insensitive" } },
          { municipio: { contains: query, mode: "insensitive" } },
          { distritoBarrio: { contains: query, mode: "insensitive" } },
        ],
      },
      orderBy: { nombre: "asc" },
      take: 50,
      select: resultadoBusquedaSelect,
    });

    return Response.json({ results });
  } catch (error) {
    console.error("Could not search catalog locations.", error);
    return Response.json({ error: "No se pudo buscar en el catálogo." }, { status: 500 });
  }
}

// Geocodificación inversa (Nominatim) para rellenar calle y distrito reales.
async function geocodificacionInversa(latitud: number, longitud: number) {
  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(latitud));
    url.searchParams.set("lon", String(longitud));
    url.searchParams.set("zoom", "18");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "es");
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "LocaMad/0.1.0 (location scouting search)" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const address = (body as { address?: unknown } | null)?.address;
    if (typeof address !== "object" || address === null) return null;
    const registro = Object.fromEntries(
      Object.entries(address).filter(([, valor]) => typeof valor === "string"),
    ) as Record<string, string>;
    const resultado = direccionDesdeNominatim(registro);
    return resultado.sinCalle ? null : resultado;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return Response.json({ error: "Inicia sesión para añadir localizaciones." }, { status: 401 });
  }
  if (!puedeGestionarLocalizaciones(session.user.rol)) {
    return Response.json({ error: "Tu rol no permite añadir localizaciones." }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "El cuerpo de la solicitud no es JSON válido." }, { status: 400 });
  }

  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return Response.json({ error: "Los datos de la localización no son válidos." }, { status: 400 });
  }

  const data = payload as Record<string, unknown>;
  const nombre = typeof data.nombre === "string" ? data.nombre.trim() : "";
  let direccion = typeof data.direccion === "string" ? data.direccion.trim() : "";
  let municipio = typeof data.municipio === "string" ? data.municipio.trim() : "";
  const tipoEspacio =
    data.tipoEspacio === undefined
      ? "Exterior"
      : typeof data.tipoEspacio === "string"
        ? data.tipoEspacio.trim()
        : "";
  let distritoBarrio =
    typeof data.distritoBarrio === "string" ? data.distritoBarrio.trim() : null;
  const latitud = data.latitud;
  const longitud = data.longitud;

  if (
    !nombre ||
    nombre.length > 200 ||
    !direccion ||
    direccion.length > 500 ||
    !tipoEspacio ||
    tipoEspacio.length > 120 ||
    !municipio ||
    municipio.length > 120 ||
    (data.distritoBarrio !== undefined &&
      data.distritoBarrio !== null &&
      (typeof data.distritoBarrio !== "string" || data.distritoBarrio.length > 120)) ||
    typeof latitud !== "number" ||
    !Number.isFinite(latitud) ||
    latitud < -90 ||
    latitud > 90 ||
    typeof longitud !== "number" ||
    !Number.isFinite(longitud) ||
    longitud < -180 ||
    longitud > 180
  ) {
    return Response.json({ error: "Nombre, dirección, zona y coordenadas deben ser válidos." }, { status: 400 });
  }

  // Campos técnicos opcionales (asistente de alta).
  const numeroOpcional = (valor: unknown) =>
    valor === undefined || valor === null || valor === ""
      ? null
      : typeof valor === "number" && Number.isFinite(valor) && valor >= 0 && valor < 100000
        ? valor
        : Number.NaN;
  const potenciaElectricaKw = numeroOpcional(data.potenciaElectricaKw);
  const galiboCamionesM = numeroOpcional(data.galiboCamionesM);
  if (Number.isNaN(potenciaElectricaKw) || Number.isNaN(galiboCamionesM)) {
    return Response.json({ error: "La potencia y el gálibo deben ser números iguales o mayores que cero." }, { status: 400 });
  }
  const estilo = typeof data.estilo === "string" ? data.estilo.trim().slice(0, 200) || null : null;
  const estadosValidos = ["PROPUESTA", "PENDIENTE", "APROBADA", "DESCARTADA"] as const;
  const estado = estadosValidos.find((valor) => valor === data.estado) ?? "PROPUESTA";

  // Sin calle en la respuesta inicial (o dirección con coordenadas crudas): se completa con reverse geocoding.
  if (data.sinCalle === true || esDireccionDeCoordenadas(direccion)) {
    const inversa = await geocodificacionInversa(latitud, longitud);
    if (inversa) {
      direccion = inversa.direccion;
      municipio = inversa.municipio || municipio;
      distritoBarrio = inversa.distritoBarrio ?? distritoBarrio;
    }
  }

  try {
    const existing = await prisma.localizacion.findFirst({
      where: { nombre, direccion, latitud, longitud },
      select: localizacionSelect,
    });
    if (existing) return Response.json({ localizacion: existing, creada: false });

    const localizacion = await prisma.localizacion.create({
      data: {
        nombre,
        tipoEspacio,
        estilo,
        direccion,
        municipio,
        distritoBarrio,
        latitud,
        longitud,
        titularidad: "Por confirmar",
        estado,
        potenciaElectricaKw,
        galiboCamionesM,
        espacioBaseProd: data.espacioBaseProd === true,
        tomaAgua: data.tomaAgua === true,
        esZbedepCentro:
          typeof data.esZbedepCentro === "boolean"
            ? data.esZbedepCentro
            : detectarZbedep({ direccion, distritoBarrio, municipio, latitud, longitud }),
      },
      select: localizacionSelect,
    });

    return Response.json({ localizacion, creada: true }, { status: 201 });
  } catch (error) {
    console.error("Could not save an external location to the catalog.", error);
    return Response.json({ error: "No se pudo guardar la localización en el catálogo." }, { status: 500 });
  }
}
