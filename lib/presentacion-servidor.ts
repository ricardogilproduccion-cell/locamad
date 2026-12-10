import "server-only";
import { prisma } from "./prisma";
import { clienteServicio } from "./supabase-servidor";
import { TABLA_LOCALIZACIONES, TABLA_PROYECTOS } from "./supabase";
import { filaDesdeSupabase, type FilaLocation } from "./supabase-mapeo";
import { esFilaPortadora } from "./valoracion-cliente";
import { construirPresentacion, depurarTexto, type DatosPresentacion, type LocalizacionBase } from "./presentacion-cliente";

const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;
const MAX_FILAS = 200;

/** Base principal. Solo se piden las columnas publicables: contactos, permisos y notas ni se consultan. */
async function leerBase(proyectoId: string) {
  const [proyecto, localizaciones] = await Promise.all([
    prisma.proyecto.findUnique({ where: { id: proyectoId }, select: { nombre: true } }),
    prisma.localizacion.findMany({
      where: { asignaciones: { some: { proyectoId } } },
      take: MAX_FILAS,
      select: {
        id: true,
        nombre: true,
        tipoEspacio: true,
        estilo: true,
        direccion: true,
        municipio: true,
        distritoBarrio: true,
        latitud: true,
        longitud: true,
        potenciaElectricaKw: true,
        orientacionLuz: true,
        esZbedepCentro: true,
        aparcamientoSer: true,
        estado: true,
        fotos: true,
        asignaciones: { where: { proyectoId }, select: { proyectoId: true, estadoScouting: true } },
      },
    }),
  ]);
  return { nombre: proyecto?.nombre ?? null, localizaciones: localizaciones as LocalizacionBase[] };
}

/** Cambios sincronizados en Supabase (proyectos y localizaciones que pueden existir solo allí). */
async function leerSincronizado(proyectoId: string, idsBase: string[]) {
  const supabase = clienteServicio();
  if (!supabase) return { nombre: null, filas: [] as FilaLocation[] };

  const { data: proyecto, error } = await supabase.from(TABLA_PROYECTOS).select("name,location_ids").eq("id", proyectoId).maybeSingle();
  if (error) throw new Error(`proyecto: ${error.code} ${error.message}`);

  const idsProyecto = (Array.isArray(proyecto?.location_ids) ? (proyecto.location_ids as unknown[]) : []).filter(
    (valor): valor is string => typeof valor === "string" && ID_VALIDO.test(valor),
  );
  const ids = [...new Set([...idsProyecto, ...idsBase])].slice(0, MAX_FILAS);
  const consultas = await Promise.all([
    ids.length > 0 ? supabase.from(TABLA_LOCALIZACIONES).select("*").in("id", ids) : Promise.resolve({ data: [], error: null }),
    supabase.from(TABLA_LOCALIZACIONES).select("*").eq("project_id", proyectoId).limit(MAX_FILAS),
  ]);
  const fallo = consultas.find((consulta) => consulta.error)?.error;
  if (fallo) throw new Error(`localizaciones: ${fallo.code} ${fallo.message}`);

  const filas = consultas
    .flatMap((consulta) => (consulta.data ?? []) as unknown[])
    .map(filaDesdeSupabase)
    // Las filas que solo guardan valoraciones no aportan datos de ficha.
    .filter((fila): fila is FilaLocation => fila !== null && !esFilaPortadora(fila));
  // Sin fila de proyecto en Supabase, las filas pedidas por id solo complementan a la base principal.
  return { nombre: proyecto ? String(proyecto.name ?? "") : null, filas };
}

/**
 * Todo lo que recibe el enlace de cliente de un proyecto, o null si no existe. `soloIds` es una comodidad para
 * presentar una parte: filtra el resultado, así que no da acceso a nada nuevo ni oculta nada a quien quite el parámetro.
 */
export async function cargarPresentacion(proyectoId: string, soloIds: readonly string[] | null = null): Promise<DatosPresentacion | null> {
  if (!ID_VALIDO.test(proyectoId)) return null;
  let incompleta = false;
  const avisar = (fuente: string, error: unknown) => {
    incompleta = true;
    console.error(`Presentación de cliente: no respondió ${fuente}.`, error instanceof Error ? error.message : error);
  };

  const base = await leerBase(proyectoId).catch((error: unknown) => {
    avisar("la base principal", error);
    return { nombre: null, localizaciones: [] as LocalizacionBase[] };
  });
  const sincronizado = await leerSincronizado(
    proyectoId,
    base.localizaciones.map((localizacion) => localizacion.id),
  ).catch((error: unknown) => {
    avisar("Supabase", error);
    return { nombre: null, filas: [] as FilaLocation[] };
  });

  const titulo = sincronizado.nombre || base.nombre;
  const localizaciones = construirPresentacion(base.localizaciones, sincronizado.filas, proyectoId);
  if (!titulo && localizaciones.length === 0) return null;
  const elegidas = soloIds ? localizaciones.filter((localizacion) => soloIds.includes(localizacion.id)) : localizaciones;
  return { titulo: depurarTexto(titulo ?? "Localizaciones de rodaje"), localizaciones: elegidas, incompleta };
}
