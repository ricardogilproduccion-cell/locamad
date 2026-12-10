import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { TABLA_LOCALIZACIONES } from "@/lib/supabase";
import { validarFila, type FilaLocation } from "@/lib/supabase-mapeo";
import { MAX_BYTES_SINCRONIZACION, MAX_FILAS_LOTE } from "@/lib/lotes-sync";
import { conservarEconomia } from "@/lib/economia";
import { esFilaPortadora } from "@/lib/valoracion-cliente";
import { conservarValoracion } from "@/lib/valoracion-registro";
import { filaDeConsulta } from "@/lib/privacidad";
import { leerEliminadas, registrarEliminadasServidor } from "@/lib/eliminadas-servidor";
import { ESPACIO_PRINCIPAL, esDelEspacio, escribeEnEspacio, espacioDeSesion, puedeLeerLocalizacion, marcaDeEspacio } from "@/lib/espacio";
import { ambitoDeSesionServidor } from "@/lib/espacio-servidor";

/** Lee el catálogo de Supabase para usuarios con sesión (la clave anónima no tiene permiso de lectura). */
export async function GET() {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para consultar el catálogo." }, { status: 401 });
  const supabase = clienteServicio();
  if (!supabase) return Response.json({ error: "Falta la clave de servicio de Supabase en el servidor." }, { status: 503 });
  // Cada cuenta lee solo su espacio y lo que le han compartido por invitación. El filtro va en la consulta (no se trae lo ajeno).
  const ambito = await ambitoDeSesionServidor(sesion);
  const proyectosInvitados = [...ambito.invitados.keys()];
  const compartidas = [...(ambito.localizacionesCompartidas ?? [])].slice(0, 500);
  const propias = ambito.espacio === ESPACIO_PRINCIPAL ? "id.not.like.%-esp-%" : `id.like.%${marcaDeEspacio(ambito.espacio)}`;
  const condiciones = [
    propias,
    ...(proyectosInvitados.length > 0 ? [`project_id.in.(${proyectosInvitados.join(",")})`] : []),
    ...(compartidas.length > 0 ? [`id.in.(${compartidas.join(",")})`] : []),
  ];
  const { data, error } = await supabase.from(TABLA_LOCALIZACIONES).select("*").or(condiciones.join(",")).limit(1000);
  if (error) {
    console.error("Supabase: no se pudo leer el catálogo.", error.code, error.message);
    return Response.json({ error: `${error.code}: ${error.message}` }, { status: 502 });
  }
  // Las eliminadas no salen nunca, aunque su fila siga en Supabase; el cliente recibe la lista para limpiar su copia.
  const eliminadas = await leerEliminadas();
  const fuera = new Set(eliminadas);
  // Comprobación final en el servidor (además del filtro de la consulta): nada ajeno sale de aquí.
  const vivas = (data ?? []).filter((fila) => {
    const { id, project_id: proyecto } = fila as { id?: unknown; project_id?: unknown };
    return !fuera.has(String(id)) && puedeLeerLocalizacion(ambito, String(id), typeof proyecto === "string" ? [proyecto] : []);
  });
  // Contactos, tarifas, permisos y notas internas solo salen hacia los roles de gestión y solo de lo propio: lo compartido va en consulta.
  const gestiona = puedeGestionarLocalizaciones(sesion.user.rol);
  const filas = vivas.flatMap((fila) => {
    if (gestiona && esDelEspacio(ambito, String((fila as { id?: unknown }).id))) return [fila];
    // Una fila que solo guarda valoraciones no tiene nada que enseñar a quien consulta.
    return esFilaPortadora(fila) ? [] : [filaDeConsulta(fila)];
  });
  return Response.json({ filas, eliminadas: eliminadas.filter((id) => esDelEspacio(ambito, id)) }, { headers: { "Cache-Control": "no-store" } });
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
  if (texto.length > MAX_BYTES_SINCRONIZACION) return Response.json({ error: "La petición es demasiado grande." }, { status: 413 });

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  const bruto = (cuerpo as { filas?: unknown })?.filas;
  if (!Array.isArray(bruto) || bruto.length === 0 || bruto.length > MAX_FILAS_LOTE) {
    return Response.json({ error: `Envía entre 1 y ${MAX_FILAS_LOTE} filas.` }, { status: 400 });
  }
  // Una fila que no pasa la validación no bloquea a las demás: se guardan las buenas y se responde 422 con sus ids.
  const todas: FilaLocation[] = [];
  const invalidas: string[] = [];
  for (const una of bruto) {
    const fila = validarFila(una);
    if (fila) todas.push(fila);
    else {
      const id = (una as { id?: unknown } | null)?.id;
      invalidas.push(typeof id === "string" ? id.slice(0, 100) : "");
    }
  }
  const responder = (guardadas: number, eliminadas: string[], ajenas: string[]) =>
    invalidas.length > 0
      ? Response.json({ error: "Alguna localización no es válida.", invalidas, guardadas, eliminadas, ajenas }, { status: 422 })
      : Response.json({ ok: true, guardadas, eliminadas, ajenas });
  if (todas.length === 0) return responder(0, [], []);
  // Solo se escribe en el propio espacio (y sin colgar la ficha de un proyecto ajeno): lo demás se rechaza y se avisa.
  const espacio = espacioDeSesion(sesion.user);
  const ajenas = todas.filter((fila) => !escribeEnEspacio(espacio, fila.id) || (fila.project_id !== null && !escribeEnEspacio(espacio, fila.project_id))).map((fila) => fila.id);
  if (ajenas.length > 0 && ajenas.length === todas.length) {
    return Response.json({ error: "No tienes acceso a estas localizaciones.", ajenas }, { status: 403 });
  }
  const validas = todas.filter((fila) => !ajenas.includes(fila.id));
  // Una copia local de una ficha ya eliminada no se vuelve a guardar: se avisa al cliente para que la descarte.
  const eliminadas = new Set(await leerEliminadas());
  const filas = validas.filter((fila) => !eliminadas.has(fila.id));
  const descartadas = validas.filter((fila) => eliminadas.has(fila.id)).map((fila) => fila.id);
  if (filas.length === 0) return responder(0, descartadas, ajenas);

  // Sin leer lo guardado no se escribe: podrían perderse tarifas o valoraciones del cliente.
  const { data: guardadas, error: errorLectura } = await supabase.from(TABLA_LOCALIZACIONES).select("id,extra").in("id", filas.map((fila) => fila.id));
  if (errorLectura) {
    console.error("Supabase: no se pudo leer antes de guardar.", errorLectura.code, errorLectura.message);
    return Response.json({ error: "No se pudo guardar en Supabase." }, { status: 502 });
  }
  const completas = filas.map((fila) => {
    const guardada = guardadas?.find((otra) => otra.id === fila.id);
    return conservarValoracion(conservarEconomia(fila, guardada), guardada);
  });

  const { error } = await supabase.from(TABLA_LOCALIZACIONES).upsert(completas, { onConflict: "id" });
  if (error) {
    console.error("Supabase: no se pudo guardar el catálogo.", error.code, error.message);
    // 42703 / PGRST204: falta una columna en la tabla (esquema desactualizado). Ver supabase/sync_schema.sql.
    if (error.code === "42703" || error.code === "PGRST204") {
      return Response.json({ error: "Faltan columnas en Supabase.", codigo: "esquema" }, { status: 409 });
    }
    return Response.json({ error: "No se pudo guardar en Supabase." }, { status: 502 });
  }
  return responder(filas.length, descartadas, ajenas);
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
  // Solo se borra lo del propio espacio.
  const espacio = espacioDeSesion(sesion.user);
  if (ids.some((id) => !escribeEnEspacio(espacio, id))) return Response.json({ error: "No tienes acceso a alguna de estas localizaciones." }, { status: 403 });

  const { error } = await supabase.from(TABLA_LOCALIZACIONES).delete().in("id", ids);
  if (error) {
    console.error("Supabase: no se pudieron borrar localizaciones.", error.message);
    return Response.json({ error: "No se pudo borrar en Supabase." }, { status: 502 });
  }
  // Quedan anotadas en el servidor para que ningún dispositivo las vuelva a subir.
  await registrarEliminadasServidor(ids);
  return Response.json({ ok: true, borradas: ids.length });
}
