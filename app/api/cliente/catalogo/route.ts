import { clienteServicio } from "@/lib/supabase-servidor";
import { TABLA_LOCALIZACIONES, TABLA_PROYECTOS, type ProyectoPublico } from "@/lib/supabase";
import { filaDesdeSupabase, type FilaLocation } from "@/lib/supabase-mapeo";
import { podarPies, type PiesFoto } from "@/lib/pies-foto";

/**
 * Enlace de revisión ?vista=cliente&proyecto=ID (sin sesión). El servidor lee Supabase con la clave de servicio y
 * entrega SOLO ese proyecto y sus localizaciones, filtradas por lista blanca: sin notas, checklist, contactos,
 * tarifas, permisos ni invitaciones. Los pies de foto sí se entregan (describen el encuadre).
 */

const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;
const MAX_FILAS = 200;
const FICHA_PUBLICA = ["estilo", "aseosDisponibles", "metrosLineales", "tipoEstacionamiento", "orientacionLuz", "esZbe", "aparcamientoSer", "nivelRuidoDb", "valoracion"];
const GESTION_PUBLICA = ["orientacionFachada", "horaLuz", "epoca", "ambito"];

const elegir = (origen: unknown, claves: string[]) => {
  const objeto = (typeof origen === "object" && origen !== null ? origen : {}) as Record<string, unknown>;
  return Object.fromEntries(claves.filter((clave) => clave in objeto).map((clave) => [clave, objeto[clave]]));
};

/** Solo los pies (texto) de las fotos que van en la respuesta. */
const piesPublicos = (gestion: unknown, fotos: string[]): PiesFoto => {
  const pies = (gestion as { piesFoto?: unknown } | null | undefined)?.piesFoto;
  return typeof pies === "object" && pies !== null ? podarPies(pies as PiesFoto, fotos) : {};
};

const filaPublica = (fila: FilaLocation): FilaLocation => ({
  ...fila,
  project_id: null,
  notes: null,
  checklist: [],
  extra: { ficha: elegir(fila.extra.ficha, FICHA_PUBLICA), gestion: { ...elegir(fila.extra.gestion, GESTION_PUBLICA), piesFoto: piesPublicos(fila.extra.gestion, fila.photos) } },
});

const noDisponible = (status: number) => Response.json({ error: "Proyecto no disponible." }, { status });

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("proyecto") ?? "";
  if (!ID_VALIDO.test(id)) return noDisponible(400);
  const supabase = clienteServicio();
  if (!supabase) return noDisponible(503);

  const { data: proyecto, error } = await supabase
    .from(TABLA_PROYECTOS)
    .select("id,name,client,status,epoca,kind,location_ids")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("Supabase: no se pudo leer el proyecto del enlace de cliente.", error.code, error.message);
    return noDisponible(502);
  }
  if (!proyecto) return noDisponible(404);

  const ids = (Array.isArray(proyecto.location_ids) ? (proyecto.location_ids as unknown[]) : [])
    .filter((valor): valor is string => typeof valor === "string" && ID_VALIDO.test(valor))
    .slice(0, MAX_FILAS);
  const porIds = ids.length > 0 ? await supabase.from(TABLA_LOCALIZACIONES).select("*").in("id", ids) : { data: [], error: null };
  const porProyecto = await supabase.from(TABLA_LOCALIZACIONES).select("*").eq("project_id", id).limit(MAX_FILAS);
  if (porIds.error && porProyecto.error) return noDisponible(502);

  const unicas = new Map<string, FilaLocation>();
  for (const bruta of [...(porIds.data ?? []), ...(porProyecto.data ?? [])]) {
    const fila = filaDesdeSupabase(bruta);
    if (fila) unicas.set(fila.id, filaPublica(fila));
  }

  const texto = (valor: unknown) => (typeof valor === "string" ? valor : null);
  const publico: ProyectoPublico = {
    id: String(proyecto.id),
    name: String(proyecto.name ?? ""),
    client: texto(proyecto.client),
    status: texto(proyecto.status),
    notes: null,
    epoca: texto(proyecto.epoca),
    kind: texto(proyecto.kind),
    location_ids: ids,
  };
  return Response.json({ proyecto: publico, filas: [...unicas.values()] }, { headers: { "Cache-Control": "no-store" } });
}
