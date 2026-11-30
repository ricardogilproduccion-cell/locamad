// Respaldo JSON de un proyecto (o de todo). Conserva el formato de la copia de seguridad de siempre
// ({ app, version, datos }), de modo que «Restaurar respaldo» lo puede volver a cargar.

type Registro<T = unknown> = Record<string, T>;

/** Se queda con las entradas cuya clave está en el conjunto. */
const soloClaves = <T>(registro: Registro<T>, claves: ReadonlySet<string>): Registro<T> =>
  Object.fromEntries(Object.entries(registro).filter(([clave]) => claves.has(clave)));

interface AlmacenRecortable {
  proyectos: { id: string }[];
  asignaciones: Registro<string[]>;
  ediciones: Registro;
  gestion: Registro;
  estados: Registro<string>;
  notas: Registro<string>;
  nuevas: { id: string }[];
  seleccion: string[];
  presupuestos: Registro<number>;
  invitaciones: Registro;
  epocas: Registro<string>;
  rutas: Registro;
  referencias: Registro;
}

/**
 * Recorta el almacén a las localizaciones indicadas y, si se da, a un proyecto. `localizaciones` son las fichas
 * completas (con contactos, permisos y fotos) para poder recuperarlas aunque ya no existan en el servidor.
 */
export function recortarAlmacen<T extends AlmacenRecortable>(almacen: T, localizaciones: T["nuevas"], proyectoId: string | null): T {
  const ids = new Set(localizaciones.map((l) => l.id));
  const delProyecto = <V>(registro: Registro<V>, extra: string[] = []) => (proyectoId ? soloClaves(registro, new Set([proyectoId, ...extra])) : registro);
  return {
    ...almacen,
    proyectos: proyectoId ? almacen.proyectos.filter((p) => p.id === proyectoId) : almacen.proyectos,
    asignaciones: soloClaves(almacen.asignaciones, ids),
    ediciones: soloClaves(almacen.ediciones, ids),
    gestion: soloClaves(almacen.gestion, ids),
    estados: soloClaves(almacen.estados, ids),
    notas: soloClaves(almacen.notas, ids),
    nuevas: localizaciones,
    seleccion: [],
    presupuestos: delProyecto(almacen.presupuestos),
    invitaciones: delProyecto(almacen.invitaciones),
    epocas: delProyecto(almacen.epocas),
    rutas: delProyecto(almacen.rutas),
    // El punto de referencia general sirve a cualquier proyecto.
    referencias: delProyecto(almacen.referencias, ["todos"]),
  };
}
