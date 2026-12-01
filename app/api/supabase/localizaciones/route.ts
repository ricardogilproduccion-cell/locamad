import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { TABLA_LOCALIZACIONES } from "@/lib/supabase";
import { validarFila, type FilaLocation } from "@/lib/supabase-mapeo";
import { conservarEconomia } from "@/lib/economia";
import { filaDeConsulta } from "@/lib/privacidad";

const MAX_FILAS = 25;
const MAX_BYTES = 1_000_000;

/** Lee el catálogo de Supabase para usuarios con sesión (la clave anónima no tiene permiso de lectura). */
export async function GET() {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para consultar el catálogo." }, { status: 401 });
  const supabase = clienteServicio();
  if (!supabase) return Response.json({ error: "Falta la clave de servicio de Supabase en el servidor." }, { status: 503 });
  const { data, error } = await supabase.from(TABLA_LOCALIZACIONES).select("*").limit(1000);
  if (error) {
    console.error("Supabase: no se pudo leer el catálogo.", error.code, error.message);
    return Response.json({ error: `${error.code}: ${error.message}` }, { status: 502 });
  }
  // Contactos, tarifas, permisos y notas internas solo salen hacia los roles de gestión.
  const filas = puedeGestionarLocalizaciones(sesion.user.rol) ? (data ?? []) : (data ?? []).map(filaDeConsulta);
  return Response.json({ filas }, { headers: { "Cache-Control": "no-store" } });
}

/** Escribe (upsert) localizaciones en Supabase con la clave de servicio, solo para roles de gestión. */
export async function POST(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite modificar el catálogo." }, { status: 403 });
  }

  const supabase = clienteServicio();
  if (!supabase) {
    return Response.json({ error: "Supabase no está configurado en el servidor.", configurado: false }, { status: 503 });
  }

  const texto = await request.text();
  if (texto.length > MAX_BYTES) return Response.json({ error: "La petición es demasiado grande." }, { status: 413 });

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  const bruto = (cuerpo as { filas?: unknown })?.filas;
  if (!Array.isArray(bruto) || bruto.length === 0 || bruto.length > MAX_FILAS) {
    return Response.json({ error: `Envía entre 1 y ${MAX_FILAS} filas.` }, { status: 400 });
  }
  const filas = bruto.map(validarFila).filter((fila): fila is FilaLocation => fila !== null);
  if (filas.length !== bruto.length) {
    return Response.json({ error: "Alguna localización no es válida." }, { status: 400 });
  }

  // Sin leer lo guardado no se escribe: podrían perderse tarifas.
  const { data: guardadas, error: errorLectura } = await supabase.from(TABLA_LOCALIZACIONES).select("id,extra").in("id", filas.map((fila) => fila.id));
  if (errorLectura) {
    console.error("Supabase: no se pudo leer antes de guardar.", errorLectura.code, errorLectura.message);
    return Response.json({ error: "No se pudo guardar en Supabase." }, { status: 502 });
  }
  const completas = filas.map((fila) => conservarEconomia(fila, guardadas?.find((guardada) => guardada.id === fila.id)));

  const { error } = await supabase.from(TABLA_LOCALIZACIONES).upsert(completas, { onConflict: "id" });
  if (error) {
    console.error("Supabase: no se pudo guardar el catálogo.", error.code, error.message);
    // 42703 / PGRST204: falta una columna en la tabla (esquema desactualizado). Ver supabase_schema_update.sql.
    if (error.code === "42703" || error.code === "PGRST204") {
      return Response.json({ error: "Faltan columnas en Supabase.", codigo: "esquema" }, { status: 409 });
    }
    return Response.json({ error: "No se pudo guardar en Supabase." }, { status: 502 });
  }
  return Response.json({ ok: true, guardadas: filas.length });
}

/** Borra localizaciones de Supabase (al eliminar un proyecto cuyas localizaciones eran solo suyas). */
export async function DELETE(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para sincronizar." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite modificar el catálogo." }, { status: 403 });
  }
  const supabase = clienteServicio();
  if (!supabase) return Response.json({ error: "Supabase no está configurado en el servidor.", configurado: false }, { status: 503 });

  let ids: string[] = [];
  try {
    const cuerpo = (await request.json()) as { ids?: unknown };
    ids = Array.isArray(cuerpo.ids) ? cuerpo.ids.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 100) : [];
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  if (ids.length === 0 || ids.length > 200) return Response.json({ error: "Indica entre 1 y 200 ids." }, { status: 400 });

  const { error } = await supabase.from(TABLA_LOCALIZACIONES).delete().in("id", ids);
  if (error) {
    console.error("Supabase: no se pudieron borrar localizaciones.", error.message);
    return Response.json({ error: "No se pudo borrar en Supabase." }, { status: 502 });
  }
  return Response.json({ ok: true, borradas: ids.length });
}
