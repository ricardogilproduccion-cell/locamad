// Petición de alta desde el formulario. Nunca lanza: siempre devuelve o la confirmación o un error con texto, para que
// el formulario tenga algo que enseñar pase lo que pase (sin cobertura, servidor caído, respuesta que no es nuestra).
import type { DatosRegistro } from "./espacio";

export const MENSAJE_VERIFICACION = "Te hemos enviado un correo de verificación. Ábrelo y pulsa el enlace para confirmar la cuenta: hasta que lo confirmes no podrás acceder.";

/** Para cuando Supabase tiene desactivado «Confirm email»: no sale ningún correo, así que no se promete ninguno. */
export const MENSAJE_SIN_CONFIRMACION = "Ya puedes iniciar sesión con tu correo y tu contraseña.";

/** Margen para redes móviles lentas; pasado, se corta y se avisa. */
const ESPERA_MAXIMA_MS = 25_000;

export type ResultadoAlta =
  | { ok: true; mensaje: string; confirmacion: boolean }
  | { ok: false; error: string; campos?: Partial<Record<keyof DatosRegistro, string>> };

const texto = (valor: unknown) => (typeof valor === "string" && valor.trim() ? valor.trim() : "");

export async function solicitarAlta(datos: DatosRegistro & { web: string; destino: string }, esperaMs = ESPERA_MAXIMA_MS): Promise<ResultadoAlta> {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), esperaMs);
  try {
    const respuesta = await fetch("/api/registro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datos),
      signal: control.signal,
    });
    // El reloj sigue corriendo mientras se lee el cuerpo: con mala cobertura pueden llegar las cabeceras y nada más.
    const bruto: unknown = await respuesta.json().catch((fallo: unknown) => {
      if (control.signal.aborted) throw fallo;
      return null;
    });
    const cuerpo = (typeof bruto === "object" && bruto !== null ? bruto : {}) as { ok?: unknown; mensaje?: unknown; confirmacion?: unknown; error?: unknown; campos?: unknown };
    if (!respuesta.ok) {
      const campos = typeof cuerpo.campos === "object" && cuerpo.campos !== null ? (cuerpo.campos as Partial<Record<keyof DatosRegistro, string>>) : undefined;
      return { ok: false, error: texto(cuerpo.error) || "No se pudo crear la cuenta. Inténtalo de nuevo.", campos };
    }
    // Un 200 solo cuenta si es de nuestra API: el portal de un wifi público también responde 200.
    if (cuerpo.ok !== true) return { ok: false, error: "No hemos recibido confirmación del servidor. Comprueba la conexión (¿un wifi que pide aceptar condiciones?) y vuelve a intentarlo." };
    const confirmacion = cuerpo.confirmacion !== false;
    return { ok: true, confirmacion, mensaje: texto(cuerpo.mensaje) || (confirmacion ? MENSAJE_VERIFICACION : MENSAJE_SIN_CONFIRMACION) };
  } catch {
    if (control.signal.aborted) return { ok: false, error: "El servidor está tardando demasiado en contestar. Comprueba la conexión. Antes de repetir, prueba a iniciar sesión: puede que la cuenta ya esté creada." };
    return { ok: false, error: "No se pudo contactar con el servidor. Comprueba la conexión y vuelve a intentarlo." };
  } finally {
    clearTimeout(reloj);
  }
}
