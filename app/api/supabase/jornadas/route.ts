import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { leerJornadas } from "@/lib/jornada";

const MAX_BYTES = 400_000;
const MAX_JORNADAS = 25;
const TABLA_JORNADAS = "hojas_jornada";

/**
 * Guarda hojas de jornada (franjas horarias, orden de paradas y notas) en la tabla hojas_jornada.
 * Cuerpo: { items: [{ project_id, fecha, visita_min, paradas }] }. Si la tabla aún no existe responde ok:false sin
 * error (ver supabase/sync_schema.sql).
 */
export async function POST(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite gestionar jornadas." }, { status: 403 });
  }
  const supabase = clienteServicio();
  if (!supabase) return Response.json({ ok: false, motivo: "sin-supabase" }, { status: 503 });

  const texto = await request.text();
  if (texto.length > MAX_BYTES) return Response.json({ error: "La petición es demasiado grande." }, { status: 413 });
  let cuerpo: { items?: unknown };
  try {
    cuerpo = JSON.parse(texto) as { items?: unknown };
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  const brutos = Array.isArray(cuerpo.items) ? cuerpo.items : [];
  if (brutos.length === 0 || brutos.length > MAX_JORNADAS) return Response.json({ error: `Envía entre 1 y ${MAX_JORNADAS} jornadas.` }, { status: 400 });

  const filas: Array<Record<string, unknown>> = [];
  for (const bruto of brutos) {
    const b = (typeof bruto === "object" && bruto !== null ? bruto : {}) as Record<string, unknown>;
    const proyectoId = typeof b.project_id === "string" ? b.project_id.trim().slice(0, 100) : "";
    if (!proyectoId) return Response.json({ error: "Jornada no válida." }, { status: 400 });
    // leerJornadas valida y recorta franjas, órdenes, notas y duración.
    const jornada = leerJornadas({ [proyectoId]: { fecha: b.fecha, visitaMin: b.visita_min, paradas: b.paradas } })[proyectoId];
    if (!jornada) return Response.json({ error: "Jornada no válida." }, { status: 400 });
    filas.push({ project_id: proyectoId, fecha: jornada.fecha, visita_min: jornada.visitaMin, paradas: jornada.paradas });
  }

  const { error } = await supabase.from(TABLA_JORNADAS).upsert(filas, { onConflict: "project_id" });
  if (error) {
    console.error("Supabase: no se pudieron guardar las jornadas.", error.code, error.message);
    return Response.json({ ok: false, motivo: error.code === "42703" || error.code === "PGRST204" ? "sin-columna" : "sin-tabla" });
  }
  return Response.json({ ok: true, guardadas: filas.length });
}

/** Borra la hoja de jornada de un proyecto (al eliminar el proyecto). */
export async function DELETE(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite gestionar jornadas." }, { status: 403 });
  }
  const supabase = clienteServicio();
  if (!supabase) return Response.json({ ok: false, motivo: "sin-supabase" }, { status: 503 });
  let id = "";
  try {
    const cuerpo = (await request.json()) as { id?: unknown };
    id = typeof cuerpo.id === "string" ? cuerpo.id.trim() : "";
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  if (!id || id.length > 100) return Response.json({ error: "Proyecto no válido." }, { status: 400 });
  const { error } = await supabase.from(TABLA_JORNADAS).delete().eq("project_id", id);
  if (error) {
    console.error("Supabase: no se pudo borrar la jornada.", error.code, error.message);
    return Response.json({ ok: false, motivo: "sin-tabla" });
  }
  return Response.json({ ok: true });
}
