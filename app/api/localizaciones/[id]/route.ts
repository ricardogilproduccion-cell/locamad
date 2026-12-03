import { del } from "@vercel/blob";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { escribeEnEspacio, espacioDeSesion, MENSAJE_SIN_ACCESO } from "@/lib/espacio";
import { clienteServicio } from "@/lib/supabase-servidor";
import { BUCKET_FOTOS, PREFIJO_FOTOS_SUPABASE, TABLA_JORNADAS, TABLA_LOCALIZACIONES } from "@/lib/supabase";
import { esFotoBlobValida } from "@/lib/fotos-localizacion";
import { registrarEliminadasServidor } from "@/lib/eliminadas-servidor";
import { documentoDePlan, planDesdeFila, quitarLocalizacionDePlan } from "@/lib/jornada";

const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;

/** Ruta dentro del bucket de una URL pública de foto; null si no es del bucket o no tiene la forma esperada. */
function rutaEnBucket(url: string) {
  if (!PREFIJO_FOTOS_SUPABASE || !url.startsWith(PREFIJO_FOTOS_SUPABASE)) return null;
  try {
    const ruta = decodeURIComponent(url.slice(PREFIJO_FOTOS_SUPABASE.length));
    return /^fotos\/[\w-]+\.(?:jpe?g|png|webp)$/i.test(ruta) ? ruta : null;
  } catch {
    return null;
  }
}

const respuesta = (cuerpo: Record<string, unknown>, status = 200) => Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });

/**
 * Elimina una localización de forma definitiva: fila de Supabase (comprobando errores y RLS), ficha de la base
 * principal (contactos y asignaciones caen en cascada), sus fotos del bucket y su presencia en las hojas de jornada.
 * Es idempotente: repetirla tras un fallo parcial termina el trabajo.
 */
export async function DELETE(_request: Request, contexto: { params: Promise<{ id: string }> }) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return respuesta({ error: "Inicia sesión para eliminar localizaciones." }, 401);
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) return respuesta({ error: "Tu rol no permite eliminar localizaciones." }, 403);
  const { id } = await contexto.params;
  if (!ID_VALIDO.test(id)) return respuesta({ error: "Identificador de localización no válido." }, 400);
  // Solo se elimina lo del propio espacio (lo ajeno responde como si no existiera).
  if (!escribeEnEspacio(espacioDeSesion(sesion.user), id)) return respuesta({ error: MENSAJE_SIN_ACCESO }, 404);

  const supabase = clienteServicio();

  // 1. Qué existe y qué fotos tiene.
  let fotosSupabase: string[] = [];
  let enSupabase = false;
  if (supabase) {
    const { data, error } = await supabase.from(TABLA_LOCALIZACIONES).select("id,photos").eq("id", id).maybeSingle();
    if (error) {
      console.error("Supabase: no se pudo leer la localización que se va a eliminar.", error.code, error.message);
      return respuesta({ error: `Supabase no responde (${error.code ?? "error"}). No se ha borrado nada.` }, 502);
    }
    enSupabase = data !== null;
    fotosSupabase = Array.isArray(data?.photos) ? (data.photos as unknown[]).filter((foto): foto is string => typeof foto === "string") : [];
  }
  let fichaPrincipal: { fotos: string[]; _count: { gastos: number } } | null;
  try {
    fichaPrincipal = await prisma.localizacion.findUnique({ where: { id }, select: { fotos: true, _count: { select: { gastos: true } } } });
  } catch (error) {
    console.error("No se pudo leer la ficha que se va a eliminar.", error);
    return respuesta({ error: "No se pudo consultar la base de datos. No se ha borrado nada." }, 500);
  }
  if (fichaPrincipal && fichaPrincipal._count.gastos > 0) {
    return respuesta({ error: `Esta localización tiene ${fichaPrincipal._count.gastos} gastos registrados: elimínalos antes para no perder contabilidad.` }, 409);
  }

  // 2. Supabase primero: si fallara después la base principal, la ficha no vuelve por la sincronización.
  if (supabase && enSupabase) {
    const { data, error } = await supabase.from(TABLA_LOCALIZACIONES).delete().eq("id", id).select("id");
    if (error) {
      console.error("Supabase: no se pudo borrar la localización.", error.code, error.message);
      const denegado = error.code === "42501" || /permission|policy|rls/i.test(error.message);
      return respuesta({ error: denegado ? "Supabase ha rechazado el borrado (permisos o RLS). No se ha borrado nada." : "Supabase no ha podido borrar la localización. Inténtalo de nuevo." }, 502);
    }
    if (!data || data.length === 0) {
      return respuesta({ error: "Supabase no ha borrado la fila (¿política RLS?). Revisa los permisos de la tabla." }, 502);
    }
  }

  // 2b. Confirmado el borrado en Supabase: se anota en el servidor, y aunque algo falle después ningún dispositivo la vuelve a subir.
  const registradaEnServidor = await registrarEliminadasServidor([id]);

  // 3. Base principal.
  if (fichaPrincipal) {
    try {
      await prisma.localizacion.delete({ where: { id } });
    } catch (error) {
      console.error("No se pudo borrar la ficha de la base principal.", error);
      return respuesta({ error: "Se borró de Supabase, pero no de la base principal. Vuelve a intentarlo.", supabaseBorrada: enSupabase }, 500);
    }
  }

  // 4. Fotos que ninguna otra ficha usa.
  const fotos = [...new Set([...fotosSupabase, ...(fichaPrincipal?.fotos ?? [])])];
  let archivosBorrados = 0;
  let archivosSinBorrar = 0;
  for (const foto of fotos) {
    try {
      const ruta = rutaEnBucket(foto);
      const blob = esFotoBlobValida(foto);
      if (!ruta && !blob) continue;
      const usadaEnPrincipal = await prisma.localizacion.count({ where: { id: { not: id }, fotos: { has: foto } } });
      let usadaEnSupabase = 0;
      if (supabase) {
        const { count } = await supabase.from(TABLA_LOCALIZACIONES).select("id", { count: "exact", head: true }).contains("photos", [foto]).neq("id", id);
        usadaEnSupabase = count ?? 0;
      }
      if (usadaEnPrincipal + usadaEnSupabase > 0) continue;
      if (ruta && supabase) {
        const { error } = await supabase.storage.from(BUCKET_FOTOS).remove([ruta]);
        if (error) throw error;
      } else if (blob) {
        await del(foto);
      }
      archivosBorrados += 1;
    } catch (error) {
      archivosSinBorrar += 1;
      console.error("No se pudo borrar un archivo de la localización eliminada.", error instanceof Error ? error.message : error);
    }
  }

  // 5. Hojas de jornada guardadas en Supabase: se quita la parada, sin tocar el resto.
  let jornadasActualizadas = 0;
  if (supabase) {
    try {
      const { data: filas, error } = await supabase.from(TABLA_JORNADAS).select("project_id,fecha,visita_min,paradas");
      if (!error) {
        for (const fila of filas ?? []) {
          const plan = planDesdeFila(fila);
          const nuevo = quitarLocalizacionDePlan(plan, id);
          if (nuevo === plan) continue;
          const { error: errorGuardado } = await supabase
            .from(TABLA_JORNADAS)
            .upsert({ project_id: fila.project_id, fecha: fila.fecha, visita_min: fila.visita_min, paradas: documentoDePlan(nuevo) }, { onConflict: "project_id" });
          if (!errorGuardado) jornadasActualizadas += 1;
        }
      }
    } catch (error) {
      console.error("No se pudieron limpiar las hojas de jornada.", error instanceof Error ? error.message : error);
    }
  }

  revalidatePath("/");
  return respuesta({ ok: true, registradaEnServidor, enSupabase, enBasePrincipal: fichaPrincipal !== null, archivosBorrados, archivosSinBorrar, jornadasActualizadas });
}
