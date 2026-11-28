import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase para el navegador (clave anónima: solo se usa para subir fotos con URL firmada).
 *
 * Variables (Next.js, no Vite):
 *   NEXT_PUBLIC_SUPABASE_URL        https://<proyecto>.supabase.co
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY   clave "anon" pública
 *
 * Si faltan, `getSupabase()` devuelve null y la app sigue funcionando solo con localStorage,
 * sin errores ni cambios visibles. Lecturas, escrituras y permisos de subida pasan por rutas del
 * servidor (/api/*) que usan la clave de servicio: la clave anónima no puede leer las tablas.
 */

/** Los textos de relleno de .env (PEGA_AQUI…, tu-clave…, TU-PROYECTO…) cuentan como "sin configurar". */
const valorReal = (valor: string | undefined) => {
  const limpio = valor?.trim();
  return limpio && !/^(pega|tu-|<)|pega_aqui|tu-proyecto/i.test(limpio) ? limpio : undefined;
};
const URL_SUPABASE = valorReal(process.env.NEXT_PUBLIC_SUPABASE_URL);
const CLAVE_ANONIMA = valorReal(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export const supabaseConfigurado = Boolean(URL_SUPABASE && CLAVE_ANONIMA);

export const BUCKET_FOTOS = "locamad-photos";

/** Prefijo de las URLs públicas del bucket (también válido en desarrollo local con http). */
export const PREFIJO_FOTOS_SUPABASE = URL_SUPABASE ? `${URL_SUPABASE.replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET_FOTOS}/` : null;
export const TABLA_LOCALIZACIONES = "locations";

/** Error de la subida de fotos; `status` permite distinguir "sin permiso / sin configurar" de un fallo de red. */
export class ErrorSubida extends Error {
  constructor(
    mensaje: string,
    readonly status: number,
  ) {
    super(mensaje);
    this.name = "ErrorSubida";
  }
}

let cliente: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigurado || !URL_SUPABASE || !CLAVE_ANONIMA) return null;
  if (!cliente) {
    cliente = createClient(URL_SUPABASE, CLAVE_ANONIMA, {
      // La autenticación es de NextAuth: Supabase solo se usa como base de datos y almacenamiento.
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 5 } },
    });
  }
  return cliente;
}

/** Sube una imagen (data URL) a Supabase Storage con una URL firmada del servidor y devuelve su URL pública. */
export async function subirFotoDataUrl(dataUrl: string): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase no está configurado.");

  const blob = await (await fetch(dataUrl)).blob();
  const respuesta = await fetch("/api/supabase/subida", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentType: blob.type }),
  });
  if (!respuesta.ok) throw new ErrorSubida(`No se pudo preparar la subida (${respuesta.status}).`, respuesta.status);
  const { path, token } = (await respuesta.json()) as { path?: string; token?: string };
  if (!path || !token) throw new Error("Respuesta de subida no válida.");

  const { error } = await supabase.storage.from(BUCKET_FOTOS).uploadToSignedUrl(path, token, blob, { contentType: blob.type });
  if (error) throw error;
  return supabase.storage.from(BUCKET_FOTOS).getPublicUrl(path).data.publicUrl;
}

export const TABLA_PROYECTOS = "projects";
export const TABLA_JORNADAS = "hojas_jornada";
export interface ProyectoPublico {
  id: string;
  name: string;
  client: string | null;
  status: string | null;
  notes: string | null;
  epoca: string | null;
  kind: string | null;
  location_ids: string[];
}

/** Proyecto y localizaciones del enlace de cliente. Los lee el servidor y solo entrega los datos de ese proyecto. */
export async function leerCatalogoPublico(proyectoId: string): Promise<{ proyecto: ProyectoPublico; filas: unknown[] } | null> {
  try {
    const respuesta = await fetch(`/api/cliente/catalogo?proyecto=${encodeURIComponent(proyectoId)}`, { cache: "no-store" });
    if (!respuesta.ok) return null;
    return (await respuesta.json()) as { proyecto: ProyectoPublico; filas: unknown[] };
  } catch {
    return null;
  }
}
