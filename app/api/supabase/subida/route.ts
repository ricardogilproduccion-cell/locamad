import { randomUUID } from "node:crypto";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeGestionarLocalizaciones } from "@/lib/roles";
import { clienteServicio } from "@/lib/supabase-servidor";
import { BUCKET_FOTOS } from "@/lib/supabase";

const EXTENSIONES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Crea una URL firmada de subida al bucket de fotos: el navegador sube el archivo directamente a Storage. */
export async function POST(request: Request) {
  const sesion = await getServerSession(authOptions);
  if (!sesion) return Response.json({ error: "Inicia sesión para subir fotografías." }, { status: 401 });
  if (!puedeGestionarLocalizaciones(sesion.user.rol)) {
    return Response.json({ error: "Tu rol no permite subir fotografías." }, { status: 403 });
  }

  const supabase = clienteServicio();
  if (!supabase) {
    return Response.json({ error: "Supabase no está configurado en el servidor.", configurado: false }, { status: 503 });
  }

  let tipo: unknown;
  try {
    tipo = ((await request.json()) as { contentType?: unknown }).contentType;
  } catch {
    return Response.json({ error: "No se pudo leer la petición." }, { status: 400 });
  }
  const extension = typeof tipo === "string" ? EXTENSIONES[tipo] : undefined;
  if (!extension) return Response.json({ error: "Usa imágenes JPG, PNG o WebP." }, { status: 400 });

  const ruta = `fotos/${randomUUID()}.${extension}`;
  const { data, error } = await supabase.storage.from(BUCKET_FOTOS).createSignedUploadUrl(ruta);
  if (error || !data) {
    console.error("Supabase: no se pudo crear la URL de subida.", error?.message);
    return Response.json({ error: "No se pudo preparar la subida." }, { status: 502 });
  }
  return Response.json({ path: data.path, token: data.token });
}
