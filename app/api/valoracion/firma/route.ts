import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { escribeEnEspacio, espacioDeSesion } from "@/lib/espacio";
import { firmarProyecto } from "@/lib/firma-cliente";

/** La firma del enlace de cliente de un proyecto propio. Solo equipo de gestión: con ella se pueden enviar valoraciones. */
export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para generar el enlace." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) return Response.json({ error: "Tu rol no permite generar enlaces de cliente." }, { status: 403 });
  const proyecto = new URL(request.url).searchParams.get("proyecto") ?? "";
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(proyecto)) return Response.json({ error: "Proyecto no válido." }, { status: 400 });
  if (!escribeEnEspacio(espacioDeSesion(sesion.user), proyecto)) return Response.json({ error: "No tienes acceso a este proyecto." }, { status: 403 });
  const firma = firmarProyecto(proyecto);
  if (!firma) return Response.json({ error: "Falta el secreto del servidor para firmar enlaces." }, { status: 503 });
  return Response.json({ firma }, { headers: { "Cache-Control": "no-store" } });
}
