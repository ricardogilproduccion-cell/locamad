"use server";

import { getServerSession } from "next-auth/next";
import { EstadoProyecto } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { escribeEnEspacio, espacioDeSesion, MENSAJE_SIN_ACCESO } from "@/lib/espacio";

export interface ActualizarProyectoResultado {
  status: "success" | "error";
  message: string;
}

const estadosValidos = new Set<string>(Object.values(EstadoProyecto));

/** Edita título, productora/cliente, notas y estado de un proyecto del servidor. */
export async function actualizarProyecto(
  proyectoId: string,
  datos: { nombre: string; productora: string; notas: string; estado: string },
): Promise<ActualizarProyectoResultado> {
  const session = await getServerSession(authOptions);
  if (!puedeGestionarLocalizaciones(session?.user?.rol)) {
    return { status: "error", message: "Necesitas un rol autorizado para editar proyectos." };
  }
  const nombre = String(datos?.nombre ?? "").trim();
  const productora = String(datos?.productora ?? "").trim();
  const notas = String(datos?.notas ?? "").trim();
  if (
    typeof proyectoId !== "string" ||
    !proyectoId ||
    proyectoId.length > 100 ||
    !nombre ||
    nombre.length > 120 ||
    productora.length > 160 ||
    notas.length > 2000 ||
    !estadosValidos.has(datos?.estado)
  ) {
    return { status: "error", message: "Revisa el título, la productora, las notas y el estado del proyecto." };
  }
  if (!escribeEnEspacio(espacioDeSesion(session?.user), proyectoId)) return { status: "error", message: MENSAJE_SIN_ACCESO };
  try {
    await prisma.proyecto.update({
      where: { id: proyectoId },
      data: { nombre, productora: productora || null, notas: notas || null, estado: datos.estado as EstadoProyecto },
    });
    revalidatePath("/");
    return { status: "success", message: "Proyecto actualizado." };
  } catch (error) {
    console.error("Could not update project.", error);
    return { status: "error", message: "No se pudo guardar el proyecto. Inténtalo de nuevo." };
  }
}
