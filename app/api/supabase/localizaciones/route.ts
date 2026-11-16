import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { TABLA_LOCALIZACIONES } from "@/lib/supabase";
import { validarFila, type FilaLocation } from "@/lib/supabase-mapeo";

const MAX_FILAS = 25;
const MAX_BYTES = 1_000_000;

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

  const { error } = await supabase.from(TABLA_LOCALIZACIONES).upsert(filas, { onConflict: "id" });
  if (error) {
    console.error("Supabase: no se pudo guardar el catálogo.", error.message);
    return Response.json({ error: "No se pudo guardar en Supabase." }, { status: 502 });
  }
  return Response.json({ ok: true, guardadas: filas.length });
}
