import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { leerEliminadas } from "@/lib/eliminadas-servidor";
import { cargarPresentacion } from "@/lib/presentacion-servidor";
import { clienteServicio } from "@/lib/supabase-servidor";
import { firmaValida } from "@/lib/firma-cliente";
import { localizacionDeConsulta } from "@/lib/privacidad";
import { esDelEspacio, filtroLocalizaciones, filtroProyectos, puedeLeerProyecto } from "@/lib/espacio";
import { ambitoDeSesionServidor } from "@/lib/espacio-servidor";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import EsqueletoCarga from "./components/EsqueletoCarga";
import ExploradorLocalizaciones from "./components/ExploradorLocalizaciones";
import PresentacionCliente from "./components/PresentacionCliente";

export const metadata = {
  title: "LocaMad | Localizaciones de rodaje",
  description: "Catálogo y mapa logístico de localizaciones para rodajes en Madrid.",
};

type Parametros = Promise<{ [clave: string]: string | string[] | undefined }>;

export default function Home({ searchParams }: { searchParams: Parametros }) {
  // La envoltura estática no sabe aún qué se pide: un fondo liso hasta que llegan los parámetros (un instante).
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f2f3ef]" />}>
      <EsperaSegunVista searchParams={searchParams} />
    </Suspense>
  );
}

/** Mientras carga, la app interna enseña su silueta; el enlace de cliente conserva su aviso de siempre. */
async function EsperaSegunVista({ searchParams }: { searchParams: Parametros }) {
  const parametros = await searchParams;
  const cliente = [parametros.vista].flat().includes("cliente");
  return (
    <Suspense
      fallback={
        cliente ? (
          <div className="grid min-h-screen place-items-center bg-[#f2f3ef] text-sm text-[#62685f]">
            Cargando localizaciones...
          </div>
        ) : (
          <EsqueletoCarga />
        )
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
    const datos = await cargarPresentacion(proyectoPedido, soloIds);
    // Las valoraciones llegan a producción con la firma del enlace (o con sesión en el proyecto) y si el servidor tiene la
    // clave de servicio. Si no, se quedan en el navegador de quien revisa.
    const firma = typeof parametros.firma === "string" ? parametros.firma.slice(0, 64) : "";
    const autorizado = firmaValida(proyectoPedido, firma) || Boolean(revisor && puedeLeerProyecto(await ambitoDeSesionServidor(revisor), proyectoPedido));
    const canal = datos ? { proyecto: proyectoPedido, firma, envio: Boolean(clienteServicio()) && autorizado } : null;
    return <PresentacionCliente canal={canal} datos={datos} sesionDeGestion={puedeGestionarLocalizaciones(revisor?.user?.rol)} />;
  }
  const session = await getServerSession(authOptions);
  if (!session) {
    const destino = proyectoPedido ? `/?proyecto=${encodeURIComponent(proyectoPedido)}` : "";
    redirect(destino ? `/login?destino=${encodeURIComponent(destino)}` : "/login");
  }
  const eliminadas = await leerEliminadas();
  // Cada cuenta ve solo su espacio (y los proyectos a los que la han invitado): el filtro va en la consulta, no en pantalla.
  const ambito = await ambitoDeSesionServidor(session);
  const localizaciones = await prisma.localizacion.findMany({
    where: { AND: [filtroLocalizaciones(ambito), eliminadas.length > 0 ? { id: { notIn: eliminadas } } : {}] },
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
    where: filtroProyectos(ambito),
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, tipo: true, productora: true, estado: true, notas: true },
  });

  // Quien no gestiona recibe las fichas sin contactos, permisos ni notas internas: no basta con ocultarlos en pantalla.
  const gestiona = puedeGestionarLocalizaciones(session.user?.rol);

  return (
    <ExploradorLocalizaciones
      // Lo que llega por invitación (ajeno al espacio propio) se entrega siempre en modo consulta, sea cual sea el rol.
      // Y solo con los vínculos a proyectos visibles: una localización compartida no delata otros proyectos.
      localizaciones={localizaciones.map((localizacion) => {
        const visible = { ...localizacion, asignaciones: localizacion.asignaciones.filter((asignacion) => puedeLeerProyecto(ambito, asignacion.proyectoId)) };
        return gestiona && esDelEspacio(ambito, localizacion.id) ? visible : localizacionDeConsulta(visible);
      })}
      proyectos={proyectos.map((proyecto) => (gestiona && esDelEspacio(ambito, proyecto.id) ? proyecto : { ...proyecto, notas: null }))}
      usuario={session.user ? {
        nombre: session.user.name || session.user.email || "Usuario",
        rol: session.user.rol,
        espacio: ambito.espacio,
        sesionCaduca: session.caduca ?? null,
      } : null}
    />
  );
}