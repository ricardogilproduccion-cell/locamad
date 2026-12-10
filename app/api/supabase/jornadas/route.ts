import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { documentoDePlan, fusionarPlanes, leerPlan, planDesdeFila, planDesdeHojaAntigua, planVacio, DURACION_POR_DEFECTO_MIN, type PlanProyecto } from "@/lib/jornada";
import { fechaIsoMadrid } from "@/lib/solar";
import { planDeConsulta } from "@/lib/privacidad";
import { MAX_BYTES_SINCRONIZACION } from "@/lib/lotes-sync";
import { esDelEspacio, escribeEnEspacio, espacioDeSesion, MENSAJE_SIN_ACCESO, puedeLeerProyecto } from "@/lib/espacio";
import { ambitoDeSesionServidor } from "@/lib/espacio-servidor";

const MAX_PROYECTOS = 25;
const TABLA_JORNADAS = "hojas_jornada";
const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;

const sinTabla = (error: { code?: string; message?: string }, accion: string) => {
  console.error(`Supabase: no se pudieron ${accion} las jornadas.`, error.code, error.message);
  return Response.json({ ok: false, motivo: error.code === "42703" || error.code === "PGRST204" ? "sin-columna" : "sin-tabla" });
};

/** Jornadas de un proyecto (requiere sesión): permite abrir en el móvil lo preparado en otro dispositivo. */
export async function GET(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  const proyectoId = new URL(request.url).searchParams.get("proyecto") ?? "";
  if (!ID_VALIDO.test(proyectoId)) return Response.json({ error: "Proyecto no válido." }, { status: 400 });
  // Solo las jornadas del propio espacio o de un proyecto al que se ha sido invitado (en modo consulta).
  const ambito = await ambitoDeSesionServidor(sesion);
  if (!puedeLeerProyecto(ambito, proyectoId)) return Response.json({ error: MENSAJE_SIN_ACCESO }, { status: 404 });
  const supabase = clienteServicio();
  if (!supabase) return Response.json({ ok: false, motivo: "sin-supabase" }, { status: 503 });
  const { data, error } = await supabase.from(TABLA_JORNADAS).select("fecha,visita_min,paradas").eq("project_id", proyectoId).maybeSingle();
  if (error) return sinTabla(error, "leer");
  const plan = data ? planDesdeFila(data) : null;
  const visible = plan && !(puedeGestionarLocalizaciones(sesion.user.rol) && esDelEspacio(ambito, proyectoId)) ? planDeConsulta(plan) : plan;
  return Response.json({ ok: true, plan: visible ? documentoDePlan(visible) : null }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Guarda jornadas en la tabla hojas_jornada (una fila por proyecto). Cuerpo: { items: [{ project_id, plan }] }.
 * Lo recibido se une con lo ya guardado jornada a jornada, así un dispositivo desactualizado no borra el trabajo de otro.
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
  if (texto.length > MAX_BYTES_SINCRONIZACION) return Response.json({ error: "La petición es demasiado grande." }, { status: 413 });
  let cuerpo: { items?: unknown };
  try {
    cuerpo = JSON.parse(texto) as { items?: unknown };
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  const brutos = Array.isArray(cuerpo.items) ? cuerpo.items : [];
  if (brutos.length === 0 || brutos.length > MAX_PROYECTOS) return Response.json({ error: `Envía entre 1 y ${MAX_PROYECTOS} proyectos.` }, { status: 400 });

  const recibidos = new Map<string, PlanProyecto>();
  // Solo se guardan jornadas de proyectos del propio espacio; las demás se rechazan y se avisa.
  const espacio = espacioDeSesion(sesion.user);
  const ajenas: string[] = [];
  for (const bruto of brutos) {
    const b = (typeof bruto === "object" && bruto !== null ? bruto : {}) as Record<string, unknown>;
    const proyectoId = typeof b.project_id === "string" ? b.project_id.trim() : "";
    if (!ID_VALIDO.test(proyectoId)) return Response.json({ error: "Jornada no válida." }, { status: 400 });
    if (!escribeEnEspacio(espacio, proyectoId)) {
      ajenas.push(proyectoId);
      continue;
    }
    // Una pestaña abierta con la versión anterior envía la hoja por franjas: se convierte y se une igual.
    const plan = b.plan ? leerPlan(b.plan) : planDesdeHojaAntigua({ fecha: b.fecha, visitaMin: b.visita_min, paradas: b.paradas });
    recibidos.set(proyectoId, fusionarPlanes(recibidos.get(proyectoId) ?? planVacio(), plan));
  }

  if (recibidos.size === 0) return Response.json({ error: MENSAJE_SIN_ACCESO, ajenas }, { status: 403 });

  // Sin leer lo existente no se escribe: se perderían jornadas guardadas desde otro dispositivo.
  const { data: existentes, error: errorLectura } = await supabase.from(TABLA_JORNADAS).select("project_id,fecha,visita_min,paradas").in("project_id", [...recibidos.keys()]);
  if (errorLectura) return sinTabla(errorLectura, "leer");

  const filas = [...recibidos].map(([proyectoId, plan]) => {
    const guardada = existentes?.find((fila) => fila.project_id === proyectoId);
    const unido = guardada ? fusionarPlanes(planDesdeFila(guardada), plan) : plan;
    const reciente = [...unido.jornadas].sort((a, b) => b.actualizada.localeCompare(a.actualizada))[0];
    // `fecha` es obligatoria en la tabla: se anota la de la última jornada tocada.
    return { project_id: proyectoId, fecha: reciente?.fecha ?? fechaIsoMadrid(), visita_min: DURACION_POR_DEFECTO_MIN, paradas: documentoDePlan(unido) };
  });

  const { error } = await supabase.from(TABLA_JORNADAS).upsert(filas, { onConflict: "project_id" });
  if (error) return sinTabla(error, "guardar");
  return Response.json({ ok: true, guardadas: filas.length, ajenas });
}

/** Borra las jornadas de un proyecto (al eliminar el proyecto). */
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
  if (!escribeEnEspacio(espacioDeSesion(sesion.user), id)) return Response.json({ error: MENSAJE_SIN_ACCESO }, { status: 403 });
  const { error } = await supabase.from(TABLA_JORNADAS).delete().eq("project_id", id);
  if (error) return sinTabla(error, "borrar");
  return Response.json({ ok: true });
}
