import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { leerInvitados } from "@/lib/invitaciones";
import { escribeEnEspacio, espacioDeSesion, MENSAJE_SIN_ACCESO } from "@/lib/espacio";

const MAX_BYTES = 400_000;
const MAX_PROYECTOS = 25;
const TABLA_PROYECTOS = "projects";
const ESTADOS = new Set(["ACTIVO", "PREPARACION", "RODAJE", "POSTPRODUCCION", "CERRADO"]);

const texto = (valor: unknown, max: number) => (typeof valor === "string" ? valor.trim().slice(0, max) : undefined);

/** Convierte el cuerpo de un proyecto en una fila de la tabla projects (solo incluye los campos recibidos). */
function filaProyecto(bruto: unknown): Record<string, unknown> | null {
  if (typeof bruto !== "object" || bruto === null) return null;
  const p = bruto as Record<string, unknown>;
  const id = texto(p.id, 100);
  const nombre = texto(p.nombre, 200);
  if (!id || !nombre) return null;
  const fila: Record<string, unknown> = { id, name: nombre };
  const productora = texto(p.productora, 160);
  if (productora !== undefined) fila.client = productora || null;
  if (typeof p.estado === "string" && ESTADOS.has(p.estado)) fila.status = p.estado;
  const notas = texto(p.notas, 2000);
  if (notas !== undefined) fila.notes = notas || null;
  const epoca = texto(p.epoca, 120);
  if (epoca !== undefined) fila.epoca = epoca || null;
  const tipo = texto(p.tipo, 30);
  if (tipo !== undefined) fila.kind = tipo || null;
  if (Array.isArray(p.location_ids)) {
    fila.location_ids = p.location_ids.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 100).slice(0, 500);
  }
  // Las invitaciones solo se escriben si el cliente las envía (un dispositivo sin ellas no debe borrarlas).
  if (p.miembros !== undefined) fila.invited_members = leerInvitados(p.miembros);
  return fila;
}

/**
 * Guarda proyectos en Supabase (tabla projects): metadatos, localizaciones vinculadas e invitaciones.
 * Acepta un proyecto suelto o { items: [...] }. Si la tabla o una columna aún no existen responde ok:false sin
 * error: la app conserva todo en el navegador (ver supabase/sync_schema.sql).
 */
export async function POST(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite gestionar proyectos." }, { status: 403 });
  }

  const supabase = clienteServicio();
  if (!supabase) return Response.json({ ok: false, motivo: "sin-supabase" }, { status: 503 });

  const textoCuerpo = await request.text();
  if (textoCuerpo.length > MAX_BYTES) return Response.json({ error: "La petición es demasiado grande." }, { status: 413 });

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = JSON.parse(textoCuerpo) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  const brutos = Array.isArray(cuerpo.items) ? cuerpo.items : [cuerpo];
  if (brutos.length === 0 || brutos.length > MAX_PROYECTOS) return Response.json({ error: `Envía entre 1 y ${MAX_PROYECTOS} proyectos.` }, { status: 400 });
  const filas = brutos.map(filaProyecto).filter((fila): fila is Record<string, unknown> => fila !== null);
  if (filas.length !== brutos.length) return Response.json({ error: "Algún proyecto no es válido." }, { status: 400 });
  // Solo se guarda (y se invita) en proyectos del propio espacio; las localizaciones vinculadas también han de serlo.
  const espacio = espacioDeSesion(sesion.user);
  const ajena = filas.some((fila) => !escribeEnEspacio(espacio, String(fila.id)) || (Array.isArray(fila.location_ids) && fila.location_ids.some((id) => !escribeEnEspacio(espacio, String(id)))));
  if (ajena) return Response.json({ error: MENSAJE_SIN_ACCESO }, { status: 403 });

  // upsert por fila: cada una solo toca las columnas que trae (las demás se conservan).
  for (const fila of filas) {
    const { error } = await supabase.from(TABLA_PROYECTOS).upsert(fila, { onConflict: "id" });
    if (error) {
      // 42P01 / PGRST205: falta la tabla · 42703 / PGRST204: falta una columna. No es un fallo del usuario.
      console.error("Supabase: no se pudo guardar el proyecto.", error.code, error.message);
      return Response.json({ ok: false, motivo: error.code === "42703" || error.code === "PGRST204" ? "sin-columna" : "sin-tabla" });
    }
  }
  return Response.json({ ok: true, guardados: filas.length });
}

/** Borra la fila del proyecto (y sus invitaciones) de Supabase. Si la tabla aún no existe, no es un error. */
export async function DELETE(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite gestionar proyectos." }, { status: 403 });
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

  const { error } = await supabase.from(TABLA_PROYECTOS).delete().eq("id", id);
  if (error) {
    console.error("Supabase: no se pudo borrar el proyecto.", error.code, error.message);
    return Response.json({ ok: false, motivo: "sin-tabla" });
  }
  return Response.json({ ok: true });
}
