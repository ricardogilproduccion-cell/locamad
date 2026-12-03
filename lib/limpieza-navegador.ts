// Restos de una sesión anterior en equipos compartidos.
//  - Limpieza automática (vista de cliente, invitados): borra lo que el servidor puede devolver y las selecciones.
//    Lo que SOLO existe en este navegador se conserva: borrarlo sin preguntar sería perderlo.
//  - Cierre de sesión: borra todo, después de avisar de lo que solo está aquí.
import { documentoDePlan, type PlanProyecto } from "./jornada";
import { ESPACIO_PRINCIPAL } from "./espacio";

export const CLAVE_ALMACEN = "locamad-explorador-v1";
export const CLAVE_PRESUPUESTO_ANTIGUA = "locamad-presupuesto-objetivo-v1";
export const CLAVE_FIRMAS_PROYECTOS = "locamad-supabase-firmas-proyectos-v1";
export const CLAVE_FIRMAS_JORNADAS = "locamad-supabase-firmas-rutas-v1";
export const CLAVE_FIRMAS_SUPABASE = "locamad-supabase-firmas-v1";
/** Ids de las localizaciones con cambios que Supabase aún no ha confirmado. */
export const CLAVE_PENDIENTES = "locamad-pendientes-v1";
/** Clave del Asistente IA (BYOK): solo vive en este navegador y se borra al cerrar sesión o abrir la vista de cliente. */
export const CLAVE_ASISTENTE_IA = "locamad-asistente-ia-v1";
/** Se toca al cerrar sesión para que las demás pestañas abiertas suelten los datos. */
export const CLAVE_CIERRE = "locamad-cierre-sesion";
const CLAVES_PRODUCTORA = ["locamad_productora_config", "locamad-jefatura-v1"];
/** Las favoritas que marca quien revisa el enlace de cliente son suyas: no se tocan. */
const FAVORITAS_CLIENTE = "locamad-favoritas:cliente:";
/** Lo mismo para las valoraciones (descartadas, reacciones y comentarios) de quien revisa el enlace de cliente. */
const VALORACIONES_CLIENTE = "locamad-valoraciones:cliente:";

type Registro<T = unknown> = Record<string, T>;

const objeto = (valor: unknown): Registro => (typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Registro) : {});
const lista = (valor: unknown): Registro[] => (Array.isArray(valor) ? valor.map(objeto) : []);
const filtrar = (registro: unknown, queda: (clave: string) => boolean) => Object.fromEntries(Object.entries(objeto(registro)).filter(([clave]) => queda(clave)));

/** ¿Está en Supabase la jornada de este proyecto tal y como la tiene el navegador? */
export function jornadaSincronizada(proyectoId: string, plan: unknown, firmas: Registro) {
  return firmas[proyectoId] === JSON.stringify({ project_id: proyectoId, plan: documentoDePlan(plan as PlanProyecto) });
}

/**
 * El almacén sin lo recuperable ni lo seleccionado. `pendientes` son las localizaciones con cambios sin subir; con
 * null no se sabe cuáles son y no se toca ninguna ficha.
 */
export function purgarAlmacen(datos: Registro, pendientes: readonly string[] | null, firmasJornadas: Registro): Registro {
  const locales = new Set(lista(datos.proyectos).map((proyecto) => String(proyecto.id)));
  const esLocal = (id: string) => locales.has(id);
  const salida: Registro = {
    ...datos,
    seleccion: [],
    presupuestos: filtrar(datos.presupuestos, esLocal),
    invitaciones: filtrar(datos.invitaciones, esLocal),
    rutas: filtrar(datos.rutas, (id) => esLocal(id) || !jornadaSincronizada(id, objeto(datos.rutas)[id], firmasJornadas)),
  };
  if (pendientes === null) return salida;

  const sinSubir = new Set(pendientes);
  for (const clave of ["gestion", "notas", "estados", "ediciones"]) salida[clave] = filtrar(datos[clave], (id) => sinSubir.has(id));
  const nuevas = lista(datos.nuevas);
  salida.nuevas = nuevas.filter((nueva) => sinSubir.has(String(nueva.id)));
  // Las que volverán desde Supabase conservan a qué proyectos estaban asignadas.
  const asignaciones = { ...objeto(datos.asignaciones) };
  for (const nueva of nuevas) {
    const ids = lista(nueva.asignaciones).map((asignacion) => String(asignacion.proyectoId));
    if (!sinSubir.has(String(nueva.id)) && ids.length > 0 && !asignaciones[String(nueva.id)]) asignaciones[String(nueva.id)] = ids;
  }
  salida.asignaciones = asignaciones;
  return salida;
}

export const leerJson = (clave: string): unknown => {
  try {
    return JSON.parse(window.localStorage.getItem(clave) ?? "null") as unknown;
  } catch {
    return null;
  }
};

export const leerPendientes = (): string[] | null => {
  const valor = leerJson(CLAVE_PENDIENTES);
  return Array.isArray(valor) ? valor.filter((id): id is string => typeof id === "string") : null;
};

export const hayDatosDeProductora = () => {
  try {
    return CLAVES_PRODUCTORA.some((clave) => window.localStorage.getItem(clave) !== null);
  } catch {
    return false;
  }
};

function limpiarSesionDelNavegador() {
  for (const clave of Object.keys(window.sessionStorage)) {
    if (clave.startsWith("locamad") && !clave.startsWith(FAVORITAS_CLIENTE) && !clave.startsWith(VALORACIONES_CLIENTE)) window.sessionStorage.removeItem(clave);
  }
}

/**
 * Limpieza automática. Con `soloSelecciones` (alguien con sesión de gestión abre la vista de cliente) las fichas se
 * quedan: puede necesitarlas sin conexión.
 */
export function limpiarResiduos({ soloSelecciones = false }: { soloSelecciones?: boolean } = {}) {
  try {
    limpiarSesionDelNavegador();
    window.localStorage.removeItem(CLAVE_PRESUPUESTO_ANTIGUA);
    window.localStorage.removeItem(CLAVE_ASISTENTE_IA);
    const guardado = leerJson(CLAVE_ALMACEN);
    if (guardado === null) return;
    const datos = objeto(guardado);
    const limpio = soloSelecciones ? { ...datos, seleccion: [] } : purgarAlmacen(datos, leerPendientes(), objeto(leerJson(CLAVE_FIRMAS_JORNADAS)));
    window.localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(limpio));
  } catch {
    // Sin almacenamiento (modo privado, bloqueado): no hay nada que limpiar.
  }
}

/** Espacio de la cuenta cuyo trabajo hay ahora en este navegador. */
export const CLAVE_ESPACIO = "locamad-espacio-v1";

/**
 * Un navegador compartido no mezcla cuentas: si el trabajo guardado es de otro espacio (otra cuenta inició sesión aquí),
 * se borra antes de cargar nada. Sin marca previa, lo guardado es del equipo principal (es lo único que existía).
 * Devuelve true si se borró el trabajo de otra cuenta.
 */
export function aislarNavegadorPorEspacio(espacio: string): boolean {
  try {
    const previo = window.localStorage.getItem(CLAVE_ESPACIO) ?? ESPACIO_PRINCIPAL;
    window.localStorage.setItem(CLAVE_ESPACIO, espacio);
    if (previo === espacio) return false;
    for (const clave of [CLAVE_ALMACEN, CLAVE_PRESUPUESTO_ANTIGUA, CLAVE_FIRMAS_SUPABASE, CLAVE_FIRMAS_PROYECTOS, CLAVE_FIRMAS_JORNADAS, CLAVE_PENDIENTES, CLAVE_ASISTENTE_IA, ...CLAVES_PRODUCTORA]) {
      window.localStorage.removeItem(clave);
    }
    limpiarSesionDelNavegador();
    return true;
  } catch {
    return false;
  }
}

/** Cierre de sesión: no queda nada del trabajo en este navegador (idioma, tema y vista elegida se mantienen). */
export function borrarTodoElTrabajo() {
  try {
    for (const clave of [CLAVE_ALMACEN, CLAVE_PRESUPUESTO_ANTIGUA, CLAVE_FIRMAS_SUPABASE, CLAVE_FIRMAS_PROYECTOS, CLAVE_FIRMAS_JORNADAS, CLAVE_PENDIENTES, CLAVE_ASISTENTE_IA, ...CLAVES_PRODUCTORA]) {
      window.localStorage.removeItem(clave);
    }
    limpiarSesionDelNavegador();
    window.localStorage.setItem(CLAVE_CIERRE, String(Date.now()));
  } catch {
    // Sin almacenamiento: no hay nada que borrar.
  }
}
