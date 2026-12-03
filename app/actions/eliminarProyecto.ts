"use server";

import { getServerSession } from "next-auth/next";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { escribeEnEspacio, espacioDeSesion, MENSAJE_SIN_ACCESO } from "@/lib/espacio";

export interface EliminarProyectoResultado {
  status: "success" | "error";
  message: string;
  /** Localizaciones eliminadas del catálogo (solo pertenecían a este proyecto). */
  idsEliminadas: string[];
  /** Localizaciones que se conservan (compartidas con otros proyectos o con gastos/permisos de otros). */
  conservadas: number;
}

/**
 * Elimina un proyecto y sus datos propios (asignaciones, permisos, presupuestos). Las localizaciones vinculadas
 * solo se borran del catálogo si pertenecían únicamente a este proyecto y nada más depende de ellas (gastos o
 * permisos de otros proyectos); el resto se desvincula y se conserva.
 */
export async function eliminarProyecto(proyectoId: string): Promise<EliminarProyectoResultado> {
  const fallo = (message: string): EliminarProyectoResultado => ({ status: "error", message, idsEliminadas: [], conservadas: 0 });

  const session = await getServerSession(authOptions);
  if (!puedeGestionarLocalizaciones(session?.user?.rol)) return fallo("Necesitas un rol autorizado para eliminar proyectos.");
  if (typeof proyectoId !== "string" || !proyectoId || proyectoId.length > 100) return fallo("Proyecto no válido.");
  const espacio = espacioDeSesion(session?.user);
  if (!escribeEnEspacio(espacio, proyectoId)) return fallo(MENSAJE_SIN_ACCESO);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const existe = await tx.proyecto.findUnique({ where: { id: proyectoId }, select: { id: true } });
      if (!existe) return { idsEliminadas: [] as string[], conservadas: 0 };

      const vinculadas = await tx.localizacion.findMany({
        where: { OR: [{ asignaciones: { some: { proyectoId } } }, { proyectoId }] },
        select: {
          id: true,
          proyectoId: true,
          asignaciones: { select: { proyectoId: true } },
          permisos: { select: { proyectoId: true } },
          _count: { select: { gastos: true } },
        },
      });

      const eliminables = vinculadas
        .filter(
          (loc) =>
            escribeEnEspacio(espacio, loc.id) &&
            loc.asignaciones.every((asignacion) => asignacion.proyectoId === proyectoId) &&
            (loc.proyectoId === null || loc.proyectoId === proyectoId) &&
            loc.permisos.every((permiso) => permiso.proyectoId === proyectoId) &&
            loc._count.gastos === 0,
        )
        .map((loc) => loc.id);

      // Permisos y presupuestos del proyecto (los vehículos técnicos caen en cascada con el permiso).
      await tx.permiso.deleteMany({ where: { proyectoId } });
      await tx.presupuesto.deleteMany({ where: { proyectoId } });
      if (eliminables.length > 0) await tx.localizacion.deleteMany({ where: { id: { in: eliminables } } });
      // Las que se conservan dejan de apuntar al proyecto.
      await tx.localizacion.updateMany({ where: { proyectoId }, data: { proyectoId: null } });
      await tx.proyecto.delete({ where: { id: proyectoId } }); // las asignaciones caen en cascada

      return { idsEliminadas: eliminables, conservadas: vinculadas.length - eliminables.length };
    });

    revalidatePath("/");
    return {
      status: "success",
      message: "Proyecto eliminado.",
      idsEliminadas: resultado.idsEliminadas,
      conservadas: resultado.conservadas,
    };
  } catch (error) {
    console.error("Could not delete project.", error);
    return fallo("No se pudo eliminar el proyecto. Inténtalo de nuevo.");
  }
}
