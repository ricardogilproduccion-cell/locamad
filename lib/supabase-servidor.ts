import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase con la clave de servicio (solo servidor). Se usa tras comprobar el rol con NextAuth:
 * la tabla no admite escrituras con la clave anónima.
 *   SUPABASE_SERVICE_ROLE_KEY   (nunca con prefijo NEXT_PUBLIC_)
 */
export function clienteServicio(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !clave) return null;
  return createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
}
