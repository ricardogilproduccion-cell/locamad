import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";

/**
 * ¿Sigue viva la sesión y hasta cuándo? Leerla así no la prolonga (a diferencia de /api/auth/session). `ahora` permite
 * al navegador corregir el desfase de su reloj. El service worker nunca guarda /api.
 */
export async function GET() {
  const sesion = await getServerSession(authOptions);
  const cabeceras = { "Cache-Control": "no-store" };
  if (!sesion) return Response.json({ error: "Inicia sesión." }, { status: 401, headers: cabeceras });
  return Response.json({ caduca: sesion.caduca ?? null, ahora: Date.now() }, { headers: cabeceras });
}
