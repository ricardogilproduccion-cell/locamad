// Espacios de trabajo: aislamiento de datos entre cuentas. Lógica pura (sin red ni base de datos), con pruebas.
//
// Modelo
//  - «principal»: el espacio del equipo que ya existía (cuentas creadas por administración). Sus datos NO llevan marca
//    en el id, así que nada de lo existente cambia.
//  - Cuenta propia: quien se registra por su cuenta trabaja en su espacio. Todo lo que crea (proyectos, localizaciones,
//    hojas de jornada…) lleva en el id la marca `-esp-<id de usuario sin guiones>`. La marca es parte de la clave:
//    no se puede mover un dato de un espacio a otro, ni escribir en el espacio ajeno inventando un id.
//  - Invitaciones: dan acceso de CONSULTA a un proyecto concreto (y a sus localizaciones) a quien figura con su correo
//    verificado en `projects.invited_members`. Nunca dan escritura ni datos internos.
//
// La política vive aquí y la usan todas las rutas del servidor: una sola fuente de verdad.

export const ESPACIO_PRINCIPAL = "principal";

const MARCA = /-esp-([0-9a-f]{32})$/;
const USUARIO_HEX = /^[0-9a-f]{32}$/;

/** Id de espacio de una cuenta propia a partir del id de usuario (uuid de Supabase Auth). null si no es un uuid. */
export function espacioDeUsuario(usuarioId: string): string | null {
  const limpio = usuarioId.toLowerCase().replace(/-/g, "");
  return USUARIO_HEX.test(limpio) ? limpio : null;
}

/** Espacio al que pertenece un id: «principal» si no lleva marca. */
export function duenoDeId(id: string): string {
  return MARCA.exec(id)?.[1] ?? ESPACIO_PRINCIPAL;
}

export const marcaDeEspacio = (espacio: string) => (espacio === ESPACIO_PRINCIPAL ? "" : `-esp-${espacio}`);

/** Id dentro de un espacio: idempotente (un id que ya lleva la marca de ese espacio no se vuelve a marcar). */
export function idEnEspacio(base: string, espacio: string): string {
  if (espacio === ESPACIO_PRINCIPAL) return base;
  return duenoDeId(base) === espacio ? base : `${base}${marcaDeEspacio(espacio)}`;
}

export type NivelInvitacion = "consulta";

/** Qué ve y qué puede hacer una sesión: su espacio y los proyectos a los que la han invitado. */
export interface Ambito {
  espacio: string;
  /** Proyectos ajenos a los que se tiene acceso por invitación explícita (id → rol asignado). */
  invitados: ReadonlyMap<string, string>;
  /** Localizaciones de esos proyectos según la lista de fichas del proyecto (Supabase). */
  localizacionesCompartidas?: ReadonlySet<string>;
}

export const ambitoVacio = (espacio: string = ESPACIO_PRINCIPAL): Ambito => ({ espacio, invitados: new Map() });

/** Espacio de la sesión. Una sesión sin dato (anterior a esta versión) es del equipo principal, que es de quien eran. */
export function espacioDeSesion(usuario: { espacio?: unknown } | null | undefined): string {
  const valor = usuario?.espacio;
  return typeof valor === "string" && USUARIO_HEX.test(valor) ? valor : ESPACIO_PRINCIPAL;
}

/** ¿Es de este espacio (y por tanto editable por esta sesión, si su rol lo permite)? */
export const esDelEspacio = (ambito: Ambito, id: string) => duenoDeId(id) === ambito.espacio;

/** Escritura: solo en el propio espacio. Las invitaciones no escriben. */
export const puedeEscribirId = esDelEspacio;

/** Igual que puedeEscribirId, pero con solo el id del espacio de la sesión (las escrituras no necesitan las invitaciones). */
export const escribeEnEspacio = (espacio: string, id: string) => duenoDeId(id) === espacio;

export const MENSAJE_SIN_ACCESO = "No tienes acceso a este elemento.";

/** Lectura de un proyecto: propio o invitado. */
export const puedeLeerProyecto = (ambito: Ambito, proyectoId: string) => esDelEspacio(ambito, proyectoId) || ambito.invitados.has(proyectoId);

/**
 * Lectura de una localización: propia, o vinculada a algún proyecto al que se ha sido invitado
 * (`proyectosDeLaLocalizacion`: ids de los proyectos a los que está asignada).
 */
export function puedeLeerLocalizacion(ambito: Ambito, localizacionId: string, proyectosDeLaLocalizacion: readonly string[] = []): boolean {
  return esDelEspacio(ambito, localizacionId) || proyectosDeLaLocalizacion.some((id) => ambito.invitados.has(id)) || Boolean(ambito.localizacionesCompartidas?.has(localizacionId));
}

/** Lo que se ve de un registro: lo propio completo; lo que llega por invitación, solo en modo consulta (sin datos internos). */
export const nivelDeVista = (ambito: Ambito, id: string): "propio" | "consulta" => (esDelEspacio(ambito, id) ? "propio" : "consulta");

// ---- Filtros de Prisma (el filtro vive en la consulta: lo ajeno no sale de la base de datos) ----

/** Condición sobre `id` que cumplen solo los registros del espacio. */
export function condicionIdDelEspacio(espacio: string): Record<string, unknown> {
  return espacio === ESPACIO_PRINCIPAL ? { NOT: { id: { contains: "-esp-" } } } : { id: { endsWith: marcaDeEspacio(espacio) } };
}

/** Proyectos visibles: los del propio espacio y los invitados. */
export function filtroProyectos(ambito: Ambito): Record<string, unknown> {
  const ids = [...ambito.invitados.keys()];
  return ids.length === 0 ? condicionIdDelEspacio(ambito.espacio) : { OR: [condicionIdDelEspacio(ambito.espacio), { id: { in: ids } }] };
}

/** Localizaciones visibles: las propias y las asignadas a un proyecto invitado. */
export function filtroLocalizaciones(ambito: Ambito): Record<string, unknown> {
  const ids = [...ambito.invitados.keys()];
  if (ids.length === 0) return condicionIdDelEspacio(ambito.espacio);
  const compartidas = [...(ambito.localizacionesCompartidas ?? [])].slice(0, 1000);
  return {
    OR: [
      condicionIdDelEspacio(ambito.espacio),
      { asignaciones: { some: { proyectoId: { in: ids } } } },
      ...(compartidas.length > 0 ? [{ id: { in: compartidas } }] : []),
    ],
  };
}

// ---- Registro: validación de datos de entrada (compartida entre el formulario y el servidor) ----

export const MIN_CONTRASENA = 10;
export const MAX_CONTRASENA = 128;
export const MAX_NOMBRE = 80;

export interface DatosRegistro {
  email: string;
  nombre: string;
  password: string;
  confirmar: string;
}

const PATRON_CORREO = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;

/** Mensajes de error por campo; vacío si todo es válido. */
export function validarRegistro(datos: DatosRegistro): Partial<Record<keyof DatosRegistro, string>> {
  const errores: Partial<Record<keyof DatosRegistro, string>> = {};
  const email = datos.email.trim();
  if (!email || email.length > 254 || !PATRON_CORREO.test(email)) errores.email = "Escribe un correo electrónico válido.";
  if (datos.nombre.trim().length > MAX_NOMBRE) errores.nombre = `Máximo ${MAX_NOMBRE} caracteres.`;
  if (datos.password.length < MIN_CONTRASENA) errores.password = `Mínimo ${MIN_CONTRASENA} caracteres.`;
  else if (datos.password.length > MAX_CONTRASENA) errores.password = `Máximo ${MAX_CONTRASENA} caracteres.`;
  else if (!/[A-Za-z]/.test(datos.password) || !/\d/.test(datos.password)) errores.password = "Combina letras y al menos un número.";
  else if (datos.password.toLowerCase().includes(email.split("@")[0].toLowerCase()) && email.split("@")[0].length >= 4) errores.password = "No uses tu correo dentro de la contraseña.";
  if (!errores.password && datos.password !== datos.confirmar) errores.confirmar = "Las contraseñas no coinciden.";
  return errores;
}

/** Destino tras el acceso: solo la portada con parámetros (p. ej. el enlace de invitación a un proyecto). Evita redirecciones abiertas. */
export function destinoSeguro(pedido: unknown): string {
  return typeof pedido === "string" && /^\/\?[A-Za-z0-9_=&%.\-~]{0,300}$/.test(pedido) ? pedido : "/";
}
