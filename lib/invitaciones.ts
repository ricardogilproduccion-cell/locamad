/** Invitaciones de colaboradores a un proyecto de localizaciones: modelo, validación y textos del correo. */

export const ROLES_INVITACION = [
  "Dirección",
  "Dirección de Fotografía",
  "Dirección de Arte",
  "Jefatura de Producción",
  "Ayudante de Localizaciones",
  "Cliente / Productora",
] as const;

export type EstadoInvitacion = "pendiente" | "aceptada";

export interface MiembroInvitado {
  email: string;
  rol: string;
  estado: EstadoInvitacion;
  fechaInvitacion: string;
}

const PATRON_CORREO = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/;

export const esCorreoValido = (texto: string) => texto.length <= 254 && PATRON_CORREO.test(texto);

/** Separa por comas, punto y coma, espacios o saltos de línea; devuelve válidos (únicos) y descartados. */
export function extraerCorreos(texto: string): { validos: string[]; invalidos: string[] } {
  const validos: string[] = [];
  const invalidos: string[] = [];
  for (const trozo of texto.split(/[,;\s]+/)) {
    const correo = trozo.trim().toLowerCase();
    if (!correo) continue;
    if (!esCorreoValido(correo)) invalidos.push(trozo.trim());
    else if (!validos.includes(correo)) validos.push(correo);
  }
  return { validos, invalidos };
}

/** Añade o actualiza (por correo) los invitados; un correo repetido solo cambia su rol. */
export function añadirInvitados(actuales: readonly MiembroInvitado[], correos: readonly string[], rol: string): MiembroInvitado[] {
  const resultado = [...actuales];
  const ahora = new Date().toISOString();
  for (const email of correos) {
    const indice = resultado.findIndex((miembro) => miembro.email === email);
    if (indice >= 0) resultado[indice] = { ...resultado[indice], rol };
    else resultado.push({ email, rol, estado: "pendiente", fechaInvitacion: ahora });
  }
  return resultado;
}

/** Valida datos externos (localStorage, copia de seguridad, petición) y descarta lo que no encaja. */
export function leerInvitados(bruto: unknown): MiembroInvitado[] {
  if (!Array.isArray(bruto)) return [];
  const resultado: MiembroInvitado[] = [];
  for (const item of bruto) {
    if (typeof item !== "object" || item === null) continue;
    const { email, rol, estado, fechaInvitacion } = item as Record<string, unknown>;
    if (typeof email !== "string" || !esCorreoValido(email) || typeof rol !== "string" || !rol.trim()) continue;
    if (resultado.some((miembro) => miembro.email === email.toLowerCase())) continue;
    resultado.push({
      email: email.toLowerCase(),
      rol: rol.slice(0, 80),
      estado: estado === "aceptada" ? "aceptada" : "pendiente",
      fechaInvitacion: typeof fechaInvitacion === "string" ? fechaInvitacion.slice(0, 40) : new Date().toISOString(),
    });
  }
  return resultado.slice(0, 50);
}

export interface EnlacesInvitacion {
  /** Equipo completo: acceso normal al proyecto. */
  equipo: string;
  /** Revisión (Dirección / Cliente): modo de solo revisión (?vista=cliente). */
  revision: string;
  /** Crear cuenta y entrar directo al proyecto (para quien aún no tiene cuenta). */
  registro: string;
}

export const enlaceProyecto = (origen: string, proyectoId: string) => `${origen}/?proyecto=${encodeURIComponent(proyectoId)}`;
/** Con `firma` (la entrega /api/valoracion/firma al equipo) quien abra el enlace puede enviar sus valoraciones. */
export const enlaceRevision = (origen: string, proyectoId: string, firma = "") => `${enlaceProyecto(origen, proyectoId)}&vista=cliente${firma ? `&firma=${encodeURIComponent(firma)}` : ""}`;

/** Registro con destino: tras confirmar el correo e iniciar sesión se entra al proyecto (solo se admiten destinos internos). */
export const enlaceRegistro = (origen: string, proyectoId: string) =>
  `${origen}/login?modo=registro&destino=${encodeURIComponent(`/?proyecto=${encodeURIComponent(proyectoId)}`)}`;

export const enlacesProyecto = (origen: string, proyectoId: string, firma = ""): EnlacesInvitacion => ({
  equipo: enlaceProyecto(origen, proyectoId),
  revision: enlaceRevision(origen, proyectoId, firma),
  registro: enlaceRegistro(origen, proyectoId),
});

/** Dirección y Cliente / Productora entran por el enlace de revisión; el resto del equipo, por el completo. */
export const rolUsaRevision = (rol: string) => rol === "Dirección" || rol === "Cliente / Productora";

export const asuntoInvitacion = (nombreProyecto: string) =>
  `Invitación a localizaciones: ${nombreProyecto} — LocaMAD`;

export function cuerpoInvitacion(nombreProyecto: string, miembros: readonly MiembroInvitado[], enlaces: EnlacesInvitacion): string {
  const roles = Array.from(new Set(miembros.map((miembro) => miembro.rol)));
  const bloqueRol =
    roles.length === 1
      ? `Rol asignado: ${roles[0]}`
      : `Roles asignados:\n${miembros
          .map((miembro) => `- ${miembro.email}: ${miembro.rol} (${rolUsaRevision(miembro.rol) ? "enlace de revisión" : "enlace de equipo completo"})`)
          .join("\n")}`;
  return [
    "Hola,",
    "",
    `Te invitamos al proyecto de localizaciones «${nombreProyecto}» en LocaMAD, nuestra herramienta de scouting de localizaciones de rodaje en Madrid.`,
    "",
    bloqueRol,
    "",
    "Enlace Equipo completo (equipo de localizaciones y producción):",
    enlaces.equipo,
    "",
    "Enlace Revisión (Dirección / Cliente: mapa, Mesa de Luz, Comparador, Dossier PDF y aprobación de propuestas):",
    enlaces.revision,
    "",
    "Usa el enlace que corresponda a tu rol. El enlace de equipo completo pide iniciar sesión con el correo al que ha llegado esta invitación.",
    "",
    "¿Todavía no tienes cuenta? Créala con este mismo correo (te pediremos confirmarlo) y entrarás directo al proyecto:",
    enlaces.registro,
    "",
    "Un saludo,",
    "Equipo de Localizaciones",
  ].join("\n");
}

export function enlaceMailto(nombreProyecto: string, miembros: readonly MiembroInvitado[], enlaces: EnlacesInvitacion): string {
  const para = miembros.map((miembro) => miembro.email).join(",");
  const asunto = encodeURIComponent(asuntoInvitacion(nombreProyecto));
  const cuerpo = encodeURIComponent(cuerpoInvitacion(nombreProyecto, miembros, enlaces));
  return `mailto:${para}?subject=${asunto}&body=${cuerpo}`;
}

export const textoParaCopiar = (nombreProyecto: string, miembros: readonly MiembroInvitado[], enlaces: EnlacesInvitacion) =>
  `${asuntoInvitacion(nombreProyecto)}\n\n${cuerpoInvitacion(nombreProyecto, miembros, enlaces)}`;
