"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { escribeEnEspacio, espacioDeSesion, MENSAJE_SIN_ACCESO } from "@/lib/espacio";

const ESTADOS_PERMITIDOS = ["PROPUESTA", "PENDIENTE", "APROBADA", "DESCARTADA", "CONTRATADA"] as const;
type EstadoPermitido = (typeof ESTADOS_PERMITIDOS)[number];

export async function actualizarEstadoLocalizacion(
  localizacionId: string,
  estado: string,
): Promise<{ status: "success" | "error"; message: string }> {
  const session = await getServerSession(authOptions);
  if (!puedeGestionarLocalizaciones(session?.user?.rol)) {
    return { status: "error", message: "Necesitas un rol autorizado para cambiar el estado." };
  }
  if (!localizacionId || localizacionId.length > 100) {
    return { status: "error", message: "La localización indicada no es válida." };
  }
  if (!escribeEnEspacio(espacioDeSesion(session?.user), localizacionId)) return { status: "error", message: MENSAJE_SIN_ACCESO };
  if (!ESTADOS_PERMITIDOS.includes(estado as EstadoPermitido)) {
    return { status: "error", message: "El estado indicado no es válido." };
  }

  try {
    await prisma.localizacion.update({
      where: { id: localizacionId },
      data: { estado: estado as EstadoPermitido },
    });
  } catch (error) {
    console.error("Could not update location status.", error);
    return { status: "error", message: "No se pudo guardar el estado." };
  }

  revalidatePath("/");
  return { status: "success", message: "Estado actualizado." };
}
