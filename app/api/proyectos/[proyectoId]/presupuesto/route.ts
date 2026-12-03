import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { escribeEnEspacio, espacioDeSesion } from "@/lib/espacio";

/**
 * Presupuesto objetivo de localizaciones de un proyecto, guardado en la tabla Presupuesto (totalEstimado).
 * Solo lo leen y lo cambian los roles de gestión. Un 0 significa «quitado a propósito».
 */

const MAXIMO_ADMITIDO = 1_000_000_000;
const SIN_CACHE = { "Cache-Control": "no-store" };

type Contexto = { params: Promise<{ proyectoId: string }> };

async function autorizar(contexto: Contexto) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return { error: Response.json({ error: "Inicia sesión." }, { status: 401 }) };
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) return { error: Response.json({ error: "Tu rol no permite ver el presupuesto." }, { status: 403 }) };
  const { proyectoId } = await contexto.params;
  // El presupuesto es interno: solo de quien es el espacio del proyecto (una invitación no lo ve).
  if (!escribeEnEspacio(espacioDeSesion(sesion.user), proyectoId)) return { error: Response.json({ error: "El proyecto no está en la base de datos." }, { status: 404 }) };
  const proyecto = proyectoId.length <= 100 ? await prisma.proyecto.findUnique({ where: { id: proyectoId }, select: { id: true } }) : null;
  if (!proyecto) return { error: Response.json({ error: "El proyecto no está en la base de datos." }, { status: 404 }) };
  return { proyectoId };
}

const falloBase = (error: unknown) => {
  console.error("No se pudo acceder al presupuesto.", error instanceof Error ? error.message : error);
  return Response.json({ error: "No se pudo acceder al presupuesto." }, { status: 500 });
};

export async function GET(_request: Request, contexto: Contexto) {
  try {
    const acceso = await autorizar(contexto);
    if (acceso.error) return acceso.error;
    const fila = await prisma.presupuesto.findFirst({ where: { proyectoId: acceso.proyectoId }, orderBy: { id: "asc" }, select: { totalEstimado: true } });
    return Response.json({ registrado: fila !== null, maximo: fila && fila.totalEstimado > 0 ? fila.totalEstimado : null }, { headers: SIN_CACHE });
  } catch (error) {
    return falloBase(error);
  }
}

export async function PUT(request: Request, contexto: Contexto) {
  try {
    const acceso = await autorizar(contexto);
    if (acceso.error) return acceso.error;
    const cuerpo = (await request.json().catch(() => null)) as { maximo?: unknown } | null;
    const maximo = cuerpo?.maximo;
    if (maximo !== null && !(typeof maximo === "number" && Number.isFinite(maximo) && maximo >= 0 && maximo <= MAXIMO_ADMITIDO)) {
      return Response.json({ error: "El presupuesto no es válido." }, { status: 400 });
    }
    const totalEstimado = maximo ?? 0;
    const existente = await prisma.presupuesto.findFirst({ where: { proyectoId: acceso.proyectoId }, orderBy: { id: "asc" }, select: { id: true } });
    if (existente) await prisma.presupuesto.update({ where: { id: existente.id }, data: { totalEstimado } });
    else await prisma.presupuesto.create({ data: { proyectoId: acceso.proyectoId, totalEstimado } });
    return Response.json({ ok: true });
  } catch (error) {
    return falloBase(error);
  }
}
