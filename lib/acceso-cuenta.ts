// Petición de inicio de sesión desde el formulario. Hace las mismas dos llamadas que `signIn` de next-auth (token CSRF y
// credenciales), pero con tiempo máximo y sin sacar a nadie del login cuando algo falla. Nunca lanza.
import { mensajeDeBloqueo } from "./limite-acceso";

/** Código con el que `authorize` avisa de que no ha podido comprobar la contraseña (base de datos o Supabase caídos). */
export const SERVICIO_NO_DISPONIBLE = "SERVICIO_NO_DISPONIBLE";

/** Margen para redes móviles lentas y arranques en frío; pasado, se corta y se avisa. */
const ESPERA_MAXIMA_MS = 25_000;

export type ResultadoInicio = { ok: true } | { ok: false; error: string };

const PROBLEMA_SERVIDOR = "No se pudo iniciar sesión por un problema en el servidor. Inténtalo de nuevo en unos minutos.";
const RESPUESTA_AJENA = "No hemos recibido respuesta de LocaMAD. Comprueba la conexión (¿un wifi que pide aceptar condiciones?) y vuelve a intentarlo.";

function mensajeDe(error: string): string {
  if (error === "CredentialsSignin") return "Correo o contraseña incorrectos.";
  if (error === "EMAIL_SIN_CONFIRMAR") return "Todavía no has confirmado tu correo. Abre el enlace que te enviamos y vuelve a intentarlo.";
  if (error === SERVICIO_NO_DISPONIBLE) return "El acceso no está disponible ahora mismo. No es cosa de tu contraseña: inténtalo de nuevo en unos minutos.";
  // Cualquier otro texto es un error interno: no se enseña tal cual.
  return mensajeDeBloqueo(error) ?? PROBLEMA_SERVIDOR;
}

export async function solicitarAcceso(datos: { email: string; password: string; destino: string }, esperaMs = ESPERA_MAXIMA_MS): Promise<ResultadoInicio> {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), esperaMs);
  // El reloj sigue corriendo mientras se lee el cuerpo: con mala cobertura pueden llegar las cabeceras y nada más.
  const leer = async (respuesta: Response): Promise<Record<string, unknown>> => {
    const bruto: unknown = await respuesta.json().catch((fallo: unknown) => {
      if (control.signal.aborted) throw fallo;
      return null;
    });
    return typeof bruto === "object" && bruto !== null ? (bruto as Record<string, unknown>) : {};
  };
  const comun = { credentials: "same-origin", cache: "no-store", signal: control.signal } as const;

  try {
    const respuestaToken = await fetch("/api/auth/csrf", comun);
    const { csrfToken } = await leer(respuestaToken);
    if (typeof csrfToken !== "string" || !csrfToken) return { ok: false, error: respuestaToken.ok ? RESPUESTA_AJENA : PROBLEMA_SERVIDOR };

    const respuesta = await fetch("/api/auth/callback/credentials", {
      ...comun,
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ email: datos.email, password: datos.password, csrfToken, callbackUrl: datos.destino, json: "true" }),
    });
    // next-auth contesta siempre { url }: si algo fue mal, el motivo va en los parámetros de esa dirección.
    const { url } = await leer(respuesta);
    if (typeof url !== "string" || !url) return { ok: false, error: respuesta.ok ? RESPUESTA_AJENA : PROBLEMA_SERVIDOR };
    const parametros = new URL(url, "http://localhost").searchParams;
    const error = parametros.get("error");
    if (error) return { ok: false, error: mensajeDe(error) };
    // Sin token válido next-auth no comprueba nada y devuelve su página de acceso, sin parámetro de error.
    if (parametros.get("csrf") === "true") return { ok: false, error: "No se ha podido validar la página. Recarga la página y vuelve a intentarlo; si sigue igual, comprueba que el navegador admite cookies." };
    if (!respuesta.ok) return { ok: false, error: PROBLEMA_SERVIDOR };
    return { ok: true };
  } catch {
    if (control.signal.aborted) return { ok: false, error: "El servidor está tardando demasiado en contestar. Comprueba la conexión y vuelve a intentarlo." };
    return { ok: false, error: "No se pudo contactar con el servidor. Comprueba la conexión y vuelve a intentarlo." };
  } finally {
    clearTimeout(reloj);
  }
}
