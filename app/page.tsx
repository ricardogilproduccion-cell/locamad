import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { leerEliminadas } from "@/lib/eliminadas-servidor";
import { cargarPresentacion } from "@/lib/presentacion-servidor";
import { localizacionDeConsulta } from "@/lib/privacidad";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import ExploradorLocalizaciones from "./components/ExploradorLocalizaciones";
import PresentacionCliente from "./components/PresentacionCliente";

export const metadata = {
  title: "LocaMad | Localizaciones de rodaje",
  description: "Catálogo y mapa logístico de localizaciones para rodajes en Madrid.",
};

type Parametros = Promise<{ [clave: string]: string | string[] | undefined }>;

export default function Home({ searchParams }: { searchParams: Parametros }) {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center bg-[#f2f3ef] text-sm text-[#62685f]">
          Cargando localizaciones...
        </div>
      }
    >
      <CatalogoLocalizaciones searchParams={searchParams} />
    </Suspense>
  );
}

/**
 * Acceso: el catálogo exige sesión. El enlace de revisión `?vista=cliente&proyecto=ID` es la excepción y pinta una
 * presentación aparte que solo recibe datos publicables de ese proyecto, haya o no sesión iniciada.
 */
async function CatalogoLocalizaciones({ searchParams }: { searchParams: Parametros }) {
  await connection();
  const parametros = await searchParams;
  const proyectoPedido = typeof parametros.proyecto === "string" ? parametros.proyecto.slice(0, 100) : "";
  // También con el parámetro repetido: nunca debe acabar en el catálogo interno.
  if ([parametros.vista].flat().includes("cliente")) {
    // `loc` (enlace copiado con filtros) solo puede recortar lo que el proyecto ya publica.
    const soloIds = typeof parametros.loc === "string" ? parametros.loc.slice(0, 4000).split(".") : null;
    // La sesión no cambia lo que se muestra; solo decide cuánto se limpia de este navegador.
    const revisor = await getServerSession(authOptions);
    return <PresentacionCliente datos={await cargarPresentacion(proyectoPedido, soloIds)} sesionDeGestion={puedeGestionarLocalizaciones(revisor?.user?.rol)} />;
  }
  const session = await getServerSession(authOptions);
  if (!session) {
    const destino = proyectoPedido ? `/?proyecto=${encodeURIComponent(proyectoPedido)}` : "";
    redirect(destino ? `/login?destino=${encodeURIComponent(destino)}` : "/login");
  }
  const eliminadas = await leerEliminadas();
  const localizaciones = await prisma.localizacion.findMany({
    where: eliminadas.length > 0 ? { id: { notIn: eliminadas } } : undefined,
    orderBy: [{ estado: "asc" }, { nombre: "asc" }],
    select: {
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
      valoracion: true,
      estado: true,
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
    },
  });
  const proyectos = await prisma.proyecto.findMany({
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, tipo: true, productora: true, estado: true, notas: true },
  });

  // Quien no gestiona recibe las fichas sin contactos, permisos ni notas internas: no basta con ocultarlos en pantalla.
  const gestiona = puedeGestionarLocalizaciones(session.user?.rol);

  return (
    <ExploradorLocalizaciones
      localizaciones={gestiona ? localizaciones : localizaciones.map(localizacionDeConsulta)}
      proyectos={gestiona ? proyectos : proyectos.map((proyecto) => ({ ...proyecto, notas: null }))}
      usuario={session.user ? {
        nombre: session.user.name || session.user.email || "Usuario",
        rol: session.user.rol,
      } : null}
    />
  );
}