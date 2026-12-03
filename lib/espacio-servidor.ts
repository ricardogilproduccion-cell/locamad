import "server-only";
import { espacioDeSesion, type Ambito } from "./espacio";
import { clienteServicio } from "./supabase-servidor";

const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;

/**
 * Proyectos a los que han invitado a este correo (id → rol asignado). El correo de la sesión está verificado: lo confirmó
 * Supabase Auth, o lo dio de alta administración. Si Supabase no responde, no hay invitaciones (falla cerrado).
 */
export async function invitacionesDe(email: string | null | undefined): Promise<{ proyectos: Map<string, string>; localizaciones: Set<string> }> {
  const resultado = { proyectos: new Map<string, string>(), localizaciones: new Set<string>() };
  const correo = email?.trim().toLowerCase();
  const supabase = clienteServicio();
  if (!correo || !supabase) return resultado;
  const { data, error } = await supabase.from("projects").select("id,invited_members,location_ids").contains("invited_members", JSON.stringify([{ email: correo }]));
  if (error || !data) return resultado;
  for (const fila of data as Array<{ id: unknown; invited_members: unknown; location_ids?: unknown }>) {
    if (typeof fila.id !== "string" || !ID_VALIDO.test(fila.id)) continue;
    const miembro = Array.isArray(fila.invited_members)
      ? (fila.invited_members as Array<Record<string, unknown>>).find((m) => typeof m?.email === "string" && m.email.toLowerCase() === correo)
      : undefined;
    if (!miembro) continue;
    resultado.proyectos.set(fila.id, typeof miembro.rol === "string" ? miembro.rol : "Invitado");
    if (Array.isArray(fila.location_ids)) for (const id of fila.location_ids) if (typeof id === "string" && ID_VALIDO.test(id)) resultado.localizaciones.add(id);
  }
  return resultado;
}

/** Ámbito de una sesión: su espacio y, si lo pide, los proyectos a los que está invitada. */
export async function ambitoDeSesionServidor(sesion: { user?: { email?: string | null; espacio?: unknown } | null }, conInvitaciones = true): Promise<Ambito> {
  const espacio = espacioDeSesion(sesion.user);
  if (!conInvitaciones) return { espacio, invitados: new Map() };
  const { proyectos, localizaciones } = await invitacionesDe(sesion.user?.email);
  return { espacio, invitados: proyectos, localizacionesCompartidas: localizaciones };
}
