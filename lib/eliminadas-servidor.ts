import { prisma } from "@/lib/prisma";

// Fichas eliminadas, guardadas en el servidor (tabla localizaciones_eliminadas). Es la contraparte de la lista
// `deleted_location_ids` del navegador: aquí manda para todos los dispositivos. Si la tabla no responde, nada se
// rompe: la lectura devuelve lista vacía y el borrado sigue funcionando con la lista local.

const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;

/** Ids eliminados (más recientes primero). Lista vacía si la tabla no está disponible. */
export async function leerEliminadas(): Promise<string[]> {
  try {
    const filas = await prisma.localizacionEliminada.findMany({ select: { id: true }, orderBy: { eliminadaEn: "desc" }, take: 5000 });
    return filas.map((fila) => fila.id);
  } catch (error) {
    console.error("No se pudo leer la lista de localizaciones eliminadas.", error instanceof Error ? error.message : error);
    return [];
  }
}

/** Anota ids como eliminados (idempotente). Devuelve false si no se pudo guardar. */
export async function registrarEliminadasServidor(ids: readonly string[]): Promise<boolean> {
  const validos = [...new Set(ids.filter((id) => ID_VALIDO.test(id)))];
  if (validos.length === 0) return true;
  try {
    await prisma.localizacionEliminada.createMany({ data: validos.map((id) => ({ id })), skipDuplicates: true });
    return true;
  } catch (error) {
    console.error("No se pudo anotar la localización eliminada en el servidor.", error instanceof Error ? error.message : error);
    return false;
  }
}
