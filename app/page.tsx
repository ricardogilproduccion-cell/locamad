import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import ExploradorLocalizaciones from "./components/ExploradorLocalizaciones";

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
 * Acceso: el catálogo completo exige sesión. La única excepción es el enlace de revisión
 * `?vista=cliente&proyecto=ID`, que recibe solo ese proyecto y sin contactos, permisos ni notas internas.
 */
async function CatalogoLocalizaciones({ searchParams }: { searchParams: Parametros }) {
  await connection();
  const session = await getServerSession(authOptions);
  const parametros = await searchParams;
  const proyectoPedido = typeof parametros.proyecto === "string" ? parametros.proyecto.slice(0, 100) : "";
  const esCliente = parametros.vista === "cliente";
  if (!session && !esCliente) {
    const destino = proyectoPedido ? `/?proyecto=${encodeURIComponent(proyectoPedido)}` : "";
    redirect(destino ? `/login?destino=${encodeURIComponent(destino)}` : "/login");
  }
  const soloProyecto = session ? null : proyectoPedido;
  const localizaciones = await prisma.localizacion.findMany({
    where: soloProyecto === null ? undefined : { asignaciones: { some: { proyectoId: soloProyecto } } },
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
    where: soloProyecto === null ? undefined : { id: soloProyecto },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, tipo: true, productora: true, estado: true, notas: true },
  });

  // Sin sesión (enlace de cliente) no salen del servidor los datos internos de producción.
  const localizacionesVisibles = session
    ? localizaciones
    : localizaciones.map((localizacion) => ({
        ...localizacion,
        contactos: [],
        permisos: [],
        notasPermisos: null,
        asignaciones: localizacion.asignaciones
          .filter((asignacion) => asignacion.proyectoId === soloProyecto)
          .map((asignacion) => ({ ...asignacion, notasProduccion: null })),
      }));
  const proyectosVisibles = session ? proyectos : proyectos.map((proyecto) => ({ ...proyecto, notas: null }));

  return (
    <ExploradorLocalizaciones
      localizaciones={localizacionesVisibles}
      proyectos={proyectosVisibles}
      usuario={session?.user ? {
        nombre: session.user.name || session.user.email || "Usuario",
        rol: session.user.rol,
      } : null}
    />
  );
}