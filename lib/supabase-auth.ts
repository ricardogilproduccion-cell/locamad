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

/** «no-disponible»: Supabase no está configurado. «caido»: lo está, pero ahora mismo no contesta. */
export type ResultadoAcceso = { ok: true; cuenta: CuentaPropia } | { ok: false; motivo: "credenciales" | "sin-confirmar" | "no-disponible" | "caido" | "limite" };

type ClienteAcceso = Pick<SupabaseClient, "auth">;

/** Inicia sesión con Supabase Auth. Solo se acepta un correo confirmado (se comprueba además de lo que ya exige Supabase). */
export async function accederConSupabase(email: string, password: string, cliente: ClienteAcceso | null = clienteAuth()): Promise<ResultadoAcceso> {
  if (!cliente) return { ok: false, motivo: "no-disponible" };
  let respuesta: Awaited<ReturnType<ClienteAcceso["auth"]["signInWithPassword"]>>;
  try {
    respuesta = await cliente.auth.signInWithPassword({ email, password });
  } catch (fallo) {
    console.error(`Acceso: signInWithPassword lanzó una excepción (${fallo instanceof Error ? fallo.name : typeof fallo}).`);
    return { ok: false, motivo: "caido" };
  }
  const { data, error } = respuesta;
  if (error) {
    if (/not confirmed|email_not_confirmed/i.test(`${error.code ?? ""} ${error.message}`)) return { ok: false, motivo: "sin-confirmar" };
    if (error.status === 429) return { ok: false, motivo: "limite" };
    if (error.name === "AuthRetryableFetchError" || error.status === 0 || (error.status ?? 0) >= 500) {
      console.error(`Acceso: signInWithPassword falló (estado ${error.status ?? "-"}, código ${error.code ?? error.name ?? "-"}).`);
      return { ok: false, motivo: "caido" };
    }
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

/**
 * ¿Está desactivado «Confirm email» en Supabase? Es un ajuste público del proyecto. Solo decide qué mensaje se enseña
 * cuando no se llega a llamar a signUp; si no se puede saber, se supone que la confirmación está activada.
 */
export async function confirmacionDesactivada(pedir: typeof fetch = fetch): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !clave) return false;
  try {
    const respuesta = await pedir(`${url.replace(/\/+$/, "")}/auth/v1/settings`, { headers: { apikey: clave }, signal: AbortSignal.timeout(4000) });
    if (!respuesta.ok) return false;
    const ajustes: unknown = await respuesta.json();
    return typeof ajustes === "object" && ajustes !== null && (ajustes as { mailer_autoconfirm?: unknown }).mailer_autoconfirm === true;
  } catch {
    return false;
  }
}

/** `sesion`: Supabase ha devuelto sesión al crear la cuenta, es decir, no hay nada que confirmar por correo. */
export type ResultadoRegistro = { ok: true; sesion?: true } | { ok: false; motivo: "limite" | "no-disponible" | "rechazado" };

/** Crea la cuenta; si el proyecto exige confirmar el correo, Supabase envía el enlace. */
export async function registrarEnSupabase(
  datos: { email: string; password: string; nombre: string; redirigirA: string },
  cliente: ClienteAcceso | null = clienteAuth(),
): Promise<ResultadoRegistro> {
  if (!cliente) return { ok: false, motivo: "no-disponible" };
  try {
    // Sin error es éxito, haya o no sesión: con confirmación por correo no la hay, y para un correo que ya existía
    // Supabase devuelve `identities` vacío. Los dos casos se responden igual.
    const { data, error } = await cliente.auth.signUp({
      email: datos.email,
      password: datos.password,
      options: { data: { nombre: datos.nombre }, emailRedirectTo: datos.redirigirA },
    });
    if (!error) return data?.session ? { ok: true, sesion: true } : { ok: true };
    // Solo estado y código: el mensaje de Supabase puede llevar el correo dentro.
    console.error(`Registro: signUp falló (estado ${error.status ?? "-"}, código ${error.code ?? error.name ?? "-"}).`);
    if (error.status === 429 || /rate limit|too many/i.test(`${error.code ?? ""} ${error.message}`)) return { ok: false, motivo: "limite" };
    // Red, caída de Supabase o envío de correo sin configurar: no es culpa de lo que ha escrito la persona.
    if (!error.status || error.status >= 500 || error.code === "email_address_not_authorized") return { ok: false, motivo: "no-disponible" };
    return { ok: false, motivo: "rechazado" };
  } catch (fallo) {
    console.error(`Registro: signUp lanzó una excepción (${fallo instanceof Error ? fallo.name : typeof fallo}).`);
    return { ok: false, motivo: "no-disponible" };
  }
}
