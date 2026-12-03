import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { espacioDeUsuario } from "./espacio";

/**
 * Cuentas propias: el alta, la confirmación del correo y la contraseña viven en Supabase Auth (clave anónima, sin
 * sesión persistente). LocaMAD sigue usando su sesión de NextAuth; Supabase solo certifica quién es el usuario.
 */
export function clienteAuth(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !clave || /^(pega|tu-|<)|pega_aqui/i.test(clave)) return null;
  return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export interface CuentaPropia {
  id: string;
  email: string;
  nombre: string;
  /** Id del espacio de trabajo de esta cuenta (uuid sin guiones). */
  espacio: string;
}

export type ResultadoAcceso = { ok: true; cuenta: CuentaPropia } | { ok: false; motivo: "credenciales" | "sin-confirmar" | "no-disponible" };

type ClienteAcceso = Pick<SupabaseClient, "auth">;

/** Inicia sesión con Supabase Auth. Solo se acepta un correo confirmado (se comprueba además de lo que ya exige Supabase). */
export async function accederConSupabase(email: string, password: string, cliente: ClienteAcceso | null = clienteAuth()): Promise<ResultadoAcceso> {
  if (!cliente) return { ok: false, motivo: "no-disponible" };
  const { data, error } = await cliente.auth.signInWithPassword({ email, password });
  if (error) {
    if (/not confirmed|email_not_confirmed/i.test(`${error.code ?? ""} ${error.message}`)) return { ok: false, motivo: "sin-confirmar" };
    return { ok: false, motivo: "credenciales" };
  }
  const usuario = data.user;
  if (!usuario?.email) return { ok: false, motivo: "credenciales" };
  if (!usuario.email_confirmed_at) return { ok: false, motivo: "sin-confirmar" };
  const espacio = espacioDeUsuario(usuario.id);
  if (!espacio) return { ok: false, motivo: "credenciales" };
  const metadatos = (usuario.user_metadata ?? {}) as Record<string, unknown>;
  const nombre = typeof metadatos.nombre === "string" && metadatos.nombre.trim() ? metadatos.nombre.trim().slice(0, 80) : usuario.email.split("@")[0];
  return { ok: true, cuenta: { id: usuario.id, email: usuario.email.toLowerCase(), nombre, espacio } };
}

export type ResultadoRegistro = { ok: true } | { ok: false; motivo: "limite" | "no-disponible" | "rechazado" };

/** Crea la cuenta y pide a Supabase que envíe el enlace de confirmación. No devuelve si el correo ya existía. */
export async function registrarEnSupabase(
  datos: { email: string; password: string; nombre: string; redirigirA: string },
  cliente: ClienteAcceso | null = clienteAuth(),
): Promise<ResultadoRegistro> {
  if (!cliente) return { ok: false, motivo: "no-disponible" };
  const { error } = await cliente.auth.signUp({
    email: datos.email,
    password: datos.password,
    options: { data: { nombre: datos.nombre }, emailRedirectTo: datos.redirigirA },
  });
  if (!error) return { ok: true };
  if (error.status === 429 || /rate limit|too many/i.test(`${error.code ?? ""} ${error.message}`)) return { ok: false, motivo: "limite" };
  return { ok: false, motivo: "rechazado" };
}
