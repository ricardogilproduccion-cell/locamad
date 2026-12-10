import { getServerSession } from "next-auth/next";
import { authOptions } from "@/auth";
import { puedeLeerProyecto } from "@/lib/espacio";
import { ambitoDeSesionServidor } from "@/lib/espacio-servidor";
import { firmaValida } from "@/lib/firma-cliente";
import { clienteServicio } from "@/lib/supabase-servidor";
import { TABLA_LOCALIZACIONES } from "@/lib/supabase";
import { cargarPresentacion } from "@/lib/presentacion-servidor";
import { leerValoraciones, validarValoracion, valoracionVacia } from "@/lib/valoracion-cliente";
import { extraConValoracion, filaPortadora } from "@/lib/valoracion-registro";
import { leerEliminadas } from "@/lib/eliminadas-servidor";

/**
 * Valoración del cliente / dirección (Favorita, Posible o Descartada, reacciones y una nota), enviada desde el enlace de
 * cliente o desde el Lookbook. Es la única escritura que no exige sesión y por eso está acotada:
 *  - sin sesión hace falta el enlace firmado del proyecto; con sesión, tener acceso a ese proyecto;
 *  - solo se pueden valorar las localizaciones que la presentación del proyecto ya enseña;
 *  - solo toca extra.clienteFeedback y la anotación del historial, nunca la ficha ni la gestión;
 *  - la respuesta no devuelve ningún dato guardado, solo la confirmación de lo enviado.
 */

const MAX_BYTES = 4_000;
const REINTENTOS = 3;

// Freno básico por IP (en memoria: orientativo en funciones serverless).
const VENTANA_MS = 10 * 60_000;
const MAX_ENVIOS = 150;
const envios = new Map<string, number[]>();

function demasiadosEnvios(ip: string): boolean {
  const ahora = Date.now();
  const recientes = (envios.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  recientes.push(ahora);
  envios.set(ip, recientes);
  if (envios.size > 5000) for (const [clave, marcas] of envios) if (marcas.every((t) => ahora - t >= VENTANA_MS)) envios.delete(clave);
  return recientes.length > MAX_ENVIOS;
}

/** Rechaza envíos lanzados desde otra web (el navegador siempre manda Origin en un POST). */
function mismoOrigen(request: Request): boolean {
  const origen = request.headers.get("origin");
  if (!origen) return false;
  const anfitrion = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origen).host === anfitrion;
  } catch {
    return false;
  }
}

const responder = (cuerpo: Record<string, unknown>, status = 200) => Response.json(cuerpo, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!mismoOrigen(request)) return responder({ error: "Solicitud no permitida." }, 403);
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "desconocida";
  if (demasiadosEnvios(ip)) return responder({ error: "Demasiados envíos. Espera unos minutos y vuelve a probar." }, 429);

  const texto = await request.text();
  if (texto.length > MAX_BYTES) return responder({ error: "La petición es demasiado grande." }, 413);
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return responder({ error: "No se pudo leer la solicitud." }, 400);
  }
  const peticion = validarValoracion(cuerpo);
  if (!peticion) return responder({ error: "La valoración no es válida." }, 400);

  if (!firmaValida(peticion.proyecto, peticion.firma)) {
    const sesion = await getServerSession(authOptions);
    const permitido = sesion ? puedeLeerProyecto(await ambitoDeSesionServidor(sesion), peticion.proyecto) : false;
    if (!permitido) return responder({ error: "Este enlace no permite enviar valoraciones: pide uno nuevo a quien te lo envió." }, 403);
  }

  const supabase = clienteServicio();
  if (!supabase) return responder({ error: "Las valoraciones no están disponibles ahora mismo." }, 503);

  // La misma visibilidad que el enlace: si la presentación del proyecto no la enseña, no se puede valorar.
  const presentacion = await cargarPresentacion(peticion.proyecto);
  const localizacion = presentacion?.localizaciones.find((l) => l.id === peticion.localizacion);
  if (!localizacion || (await leerEliminadas()).includes(peticion.localizacion)) return responder({ error: "Esta localización ya no está disponible." }, 404);

  const ahora = new Date();
  // Escritura optimista: si el equipo guardó la ficha entre la lectura y la escritura, se vuelve a leer.
  for (let intento = 0; intento < REINTENTOS; intento += 1) {
    const { data: fila, error: errorLectura } = await supabase.from(TABLA_LOCALIZACIONES).select("id,extra,updated_at").eq("id", peticion.localizacion).maybeSingle();
    if (errorLectura) {
      console.error("Valoración: no se pudo leer la localización.", errorLectura.code, errorLectura.message);
      break;
    }
    // Retirar lo que no existe no escribe nada (ni crea filas ni anota historial).
    const propia = leerValoraciones((fila?.extra as { clienteFeedback?: unknown } | undefined)?.clienteFeedback).some((v) => v.proyecto === peticion.proyecto && v.revisor === peticion.revisor);
    if (valoracionVacia(peticion) && !propia) return responder({ ok: true });
    const extra = extraConValoracion(fila?.extra, peticion, ahora);
    const { data, error } = fila
      ? await supabase.from(TABLA_LOCALIZACIONES).update({ extra }).eq("id", peticion.localizacion).eq("updated_at", fila.updated_at).select("id")
      : await supabase.from(TABLA_LOCALIZACIONES).insert(filaPortadora(localizacion, extra)).select("id");
    if (!error && (data?.length ?? 0) > 0) return responder({ ok: true });
    // 23505: otra petición creó la fila a la vez; se reintenta como actualización.
    if (error && error.code !== "23505") {
      console.error("Valoración: no se pudo guardar.", error.code, error.message);
      break;
    }
  }
  return responder({ error: "No se pudo guardar la valoración. Inténtalo de nuevo." }, 502);
}
