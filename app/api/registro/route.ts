import { prisma } from "@/lib/prisma";
import { destinoSeguro, validarRegistro } from "@/lib/espacio";
import { confirmacionDesactivada, registrarEnSupabase } from "@/lib/supabase-auth";
import { MENSAJE_SIN_CONFIRMACION, MENSAJE_VERIFICACION } from "@/lib/alta-cuenta";

/**
 * Alta de una cuenta propia. El correo, la contraseña y la confirmación por email los gestiona Supabase Auth: con
 * «Confirm email» activado, hasta que la persona pulse el enlace del correo no puede acceder; desactivado, puede entrar
 * directamente y no se le habla de ningún correo. Un correo del equipo recibe la misma respuesta que uno nuevo.
 */

const MENSAJE_OK = MENSAJE_VERIFICACION;

const respuestaOk = (sinConfirmacion: boolean) =>
  Response.json(sinConfirmacion ? { ok: true, confirmacion: false, mensaje: MENSAJE_SIN_CONFIRMACION } : { ok: true, confirmacion: true, mensaje: MENSAJE_OK });

// Freno básico por IP (en memoria: orientativo en funciones serverless; Supabase aplica además su propio límite por correo).
const VENTANA_MS = 15 * 60_000;
const MAX_INTENTOS = 6;
const intentos = new Map<string, number[]>();

function demasiadosIntentos(ip: string): boolean {
  const ahora = Date.now();
  const recientes = (intentos.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  recientes.push(ahora);
  intentos.set(ip, recientes);
  if (intentos.size > 5000) for (const [clave, marcas] of intentos) if (marcas.every((t) => ahora - t >= VENTANA_MS)) intentos.delete(clave);
  return recientes.length > MAX_INTENTOS;
}

/** Origen público de la app para el enlace del correo: el configurado, o el de la petición. */
function origenPublico(request: Request): string {
  const configurado = process.env.NEXTAUTH_URL?.trim();
  if (configurado) {
    try {
      return new URL(configurado).origin;
    } catch {
      // Se ignora un valor mal formado y se usa el de la petición.
    }
  }
  const anfitrion = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost:3000";
  const protocolo = request.headers.get("x-forwarded-proto") ?? (anfitrion.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${anfitrion}`;
}

export async function POST(request: Request) {
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "desconocida";
  if (demasiadosIntentos(ip)) return Response.json({ error: "Demasiados intentos. Espera unos minutos y vuelve a probar." }, { status: 429 });

  let cuerpo: Record<string, unknown>;
  try {
    const bruto = await request.json();
    if (typeof bruto !== "object" || bruto === null || Array.isArray(bruto)) throw new Error("formato");
    cuerpo = bruto as Record<string, unknown>;
  } catch {
    return Response.json({ error: "No se pudo leer la solicitud." }, { status: 400 });
  }

  // Campo trampa: un navegador real no lo rellena. Se responde como si todo fuera bien.
  if (typeof cuerpo.web === "string" && cuerpo.web.trim() !== "") return respuestaOk(await confirmacionDesactivada());

  const datos = {
    email: typeof cuerpo.email === "string" ? cuerpo.email.trim().toLowerCase() : "",
    nombre: typeof cuerpo.nombre === "string" ? cuerpo.nombre.trim() : "",
    password: typeof cuerpo.password === "string" ? cuerpo.password : "",
    confirmar: typeof cuerpo.confirmar === "string" ? cuerpo.confirmar : "",
  };
  const errores = validarRegistro(datos);
  if (Object.keys(errores).length > 0) return Response.json({ error: "Revisa los datos.", campos: errores }, { status: 400 });

  // Un correo de una cuenta del equipo no se registra por aquí (y no se dice que existe).
  try {
    const existente = await prisma.usuario.findUnique({ where: { email: datos.email }, select: { id: true } });
    if (existente) return respuestaOk(await confirmacionDesactivada());
  } catch (error) {
    console.error("Registro: no se pudo comprobar el correo.", error instanceof Error ? error.message : error);
    return Response.json({ error: "El registro no está disponible ahora mismo. Inténtalo más tarde." }, { status: 503 });
  }

  const destino = destinoSeguro(cuerpo.destino);
  const redirigirA = `${origenPublico(request)}/login?confirmado=1${destino !== "/" ? `&destino=${encodeURIComponent(destino)}` : ""}`;
  const resultado = await registrarEnSupabase({ email: datos.email, password: datos.password, nombre: datos.nombre, redirigirA });
  if (resultado.ok) return respuestaOk(resultado.sesion === true);
  if (resultado.motivo === "limite") return Response.json({ error: "Se han enviado demasiados correos de confirmación. Espera unos minutos y vuelve a probar." }, { status: 429 });
  if (resultado.motivo === "no-disponible") return Response.json({ error: "El registro no está disponible ahora mismo. Inténtalo más tarde." }, { status: 503 });
  return Response.json({ error: "No se pudo crear la cuenta. Revisa el correo y la contraseña." }, { status: 400 });
}
