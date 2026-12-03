"use server";

import { getServerSession } from "next-auth/next";
import { TipoProyecto } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { espacioDeSesion, idEnEspacio } from "@/lib/espacio";

export interface CrearProyectoState {
  status: "idle" | "error" | "success";
  message: string;
  proyectoId?: string;
}

const tiposValidos = new Set<string>(Object.values(TipoProyecto));

export async function crearProyecto(
  _previousState: CrearProyectoState,
  formData: FormData,
): Promise<CrearProyectoState> {
  const session = await getServerSession(authOptions);
  if (!puedeGestionarLocalizaciones(session?.user?.rol)) {
    return { status: "error", message: "Necesitas un rol autorizado para crear proyectos." };
  }

  const nombre = String(formData.get("nombre") ?? "").trim();
  const tipo = String(formData.get("tipo") ?? "");
  const productora = String(formData.get("productora") ?? "").trim();
  const notas = String(formData.get("notas") ?? "").trim();

  if (
    !nombre ||
    nombre.length > 120 ||
    !tiposValidos.has(tipo) ||
    productora.length > 160 ||
    notas.length > 2000
  ) {
    return { status: "error", message: "Revisa el nombre, el tipo, la productora y las notas del proyecto." };
  }

  try {
    const proyecto = await prisma.proyecto.create({
      data: {
        // El id lleva la marca del espacio de quien lo crea: así nace aislado.
        id: idEnEspacio(randomUUID(), espacioDeSesion(session?.user)),
        nombre,
        tipo: tipo as TipoProyecto,
        productora: productora || null,
        notas: notas || null,
      },
      select: { id: true },
    });

    revalidatePath("/");
    return {
      status: "success",
      message: "Proyecto creado correctamente.",
      proyectoId: proyecto.id,
    };
  } catch (error) {
    console.error("Could not create project.", error);
    return { status: "error", message: "No se pudo crear el proyecto. Inténtalo de nuevo." };
  }
}