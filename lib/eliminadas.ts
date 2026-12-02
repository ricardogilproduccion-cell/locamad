// Fichas eliminadas: lista de exclusión persistente en este navegador (`deleted_location_ids`). Mientras una ficha
// siga ahí, nada de lo que llegue después (catálogo del servidor, filas de Supabase, copias restauradas, almacén
// local) la vuelve a meter en pantalla. `…_pendientes` son las que aún no se han podido borrar del servidor.
import { quitarLocalizacionDePlan, type PlanProyecto } from "./jornada";
import { leerValoraciones, quitarLocalizacion } from "./valoraciones-lookbook";

export const CLAVE_ELIMINADAS = "deleted_location_ids";
export const CLAVE_ELIMINADAS_PENDIENTES = "deleted_location_ids_pendientes";
const MAXIMO = 5000;
const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;

export function leerLista(clave: string): string[] {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(clave) ?? "[]") as unknown;
    return Array.isArray(bruto) ? [...new Set(bruto.filter((id): id is string => typeof id === "string" && ID_VALIDO.test(id)))] : [];
  } catch {
    return [];
  }
}

function guardarLista(clave: string, ids: readonly string[]) {
  try {
    window.localStorage.setItem(clave, JSON.stringify(ids.slice(-MAXIMO)));
  } catch {
    // Sin almacenamiento no hay lista que mantener: el borrado del servidor sigue siendo el que manda.
  }
}

/** Anota una ficha como eliminada; `pendiente` si el servidor aún no ha confirmado el borrado. */
export function registrarEliminada(id: string, pendiente: boolean): string[] {
  const ids = [...new Set([...leerLista(CLAVE_ELIMINADAS), id])];
  guardarLista(CLAVE_ELIMINADAS, ids);
  if (pendiente) guardarLista(CLAVE_ELIMINADAS_PENDIENTES, [...new Set([...leerLista(CLAVE_ELIMINADAS_PENDIENTES), id])]);
  return ids;
}

export function resolverPendiente(id: string) {
  guardarLista(CLAVE_ELIMINADAS_PENDIENTES, leerLista(CLAVE_ELIMINADAS_PENDIENTES).filter((candidato) => candidato !== id));
}

type Registro<T = unknown> = Record<string, T>;
const sin = <T>(registro: Registro<T>, ids: ReadonlySet<string>): Registro<T> =>
  Object.fromEntries(Object.entries(registro).filter(([clave]) => !ids.has(clave)));

interface ConDatosDeLocalizaciones {
  nuevas?: { id: string }[];
  gestion?: Registro;
  ediciones?: Registro;
  estados?: Registro<string>;
  notas?: Registro<string>;
  asignaciones?: Registro<string[]>;
  seleccion?: string[];
  rutas?: Registro<PlanProyecto>;
}

/** Quita de un volcado del almacén (localStorage o copia restaurada) todo lo de las fichas eliminadas. */
export function sinEliminadas<T extends ConDatosDeLocalizaciones>(datos: T, ids: ReadonlySet<string>): T {
  if (ids.size === 0) return datos;
  const salida: ConDatosDeLocalizaciones = { ...datos };
  if (datos.nuevas) salida.nuevas = datos.nuevas.filter((nueva) => !ids.has(nueva.id));
  if (datos.seleccion) salida.seleccion = datos.seleccion.filter((id) => !ids.has(id));
  if (datos.gestion) salida.gestion = sin(datos.gestion, ids);
  if (datos.ediciones) salida.ediciones = sin(datos.ediciones, ids);
  if (datos.estados) salida.estados = sin(datos.estados, ids);
  if (datos.notas) salida.notas = sin(datos.notas, ids);
  if (datos.asignaciones) salida.asignaciones = sin(datos.asignaciones, ids);
  if (datos.rutas) {
    salida.rutas = Object.fromEntries(
      Object.entries(datos.rutas).map(([proyecto, plan]) => [proyecto, [...ids].reduce((actual, id) => quitarLocalizacionDePlan(actual, id), plan)]),
    );
  }
  return salida as T;
}

/** Quita la ficha de las favoritas y valoraciones del Lookbook (sessionStorage). */
export function limpiarFavoritas(id: string) {
  try {
    for (const clave of Object.keys(window.sessionStorage)) {
      if (clave.startsWith("locamad-valoraciones:")) {
        const valoraciones = leerValoraciones(JSON.parse(window.sessionStorage.getItem(clave) ?? "null") as unknown);
        window.sessionStorage.setItem(clave, JSON.stringify(quitarLocalizacion(valoraciones, id)));
        continue;
      }
      if (!clave.startsWith("locamad-favoritas:")) continue;
      const lista = JSON.parse(window.sessionStorage.getItem(clave) ?? "[]") as unknown;
      if (Array.isArray(lista) && lista.includes(id)) window.sessionStorage.setItem(clave, JSON.stringify(lista.filter((favorita) => favorita !== id)));
    }
  } catch {
    // Sin sessionStorage no hay favoritas que limpiar.
  }
}
