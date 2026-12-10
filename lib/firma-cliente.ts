import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Firma ligera del enlace de cliente: HMAC del id del proyecto con el secreto del servidor. Demuestra que quien envía una
 * valoración tiene un enlace que generó el equipo para ESE proyecto; no es una sesión, no caduca y no da acceso a datos.
 * Para invalidar todos los enlaces firmados hay que cambiar el secreto.
 */
const secreto = () => process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || "";

export function firmarProyecto(proyectoId: string): string | null {
  const clave = secreto();
  return clave ? createHmac("sha256", clave).update(`valoracion-cliente:v1:${proyectoId}`).digest("base64url").slice(0, 32) : null;
}

export function firmaValida(proyectoId: string, firma: string): boolean {
  const esperada = firmarProyecto(proyectoId);
  if (!esperada || !firma || firma.length !== esperada.length) return false;
  const recibida = Buffer.from(firma);
  return recibida.length === esperada.length && timingSafeEqual(recibida, Buffer.from(esperada));
}
