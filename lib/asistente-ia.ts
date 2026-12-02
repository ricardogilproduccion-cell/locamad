// Asistente IA con clave propia (BYOK). La clave vive SOLO en el localStorage de este navegador y las peticiones salen
// directamente del navegador hacia el proveedor elegido: no pasan por el servidor de LocaMAD, no se guardan en
// Supabase ni en variables públicas. Se borra al cerrar sesión o al abrir la vista de cliente (ver
// lib/limpieza-navegador.ts) y todo queda bloqueado para quien no sea Producción o Administración.
import { CLAVE_ASISTENTE_IA } from "./limpieza-navegador";
import { leerJsonDeModelo, MAX_FOTOS_IA, type EsquemaJson, type TareaIA } from "./asistente-ia-tareas";

export const CLAVE_IA = CLAVE_ASISTENTE_IA;

export type ProveedorIA = "gemini" | "anthropic";

export interface ConfigIA {
  proveedor: ProveedorIA;
  clave: string;
  modelo: string;
}

export const PROVEEDORES: Record<ProveedorIA, { nombre: string; empresa: string; ayudaClave: string; modeloPorDefecto: string; modelos: ReadonlyArray<{ id: string; etiqueta: string }> }> = {
  anthropic: {
    nombre: "Anthropic Claude",
    empresa: "Anthropic",
    ayudaClave: "Empieza por sk-ant-… (console.anthropic.com → API keys)",
    modeloPorDefecto: "claude-opus-5-5",
    modelos: [
      { id: "claude-opus-5-5", etiqueta: "Claude Opus 5.5 · máxima calidad" },
      { id: "claude-sonnet-5-5", etiqueta: "Claude Sonnet 5.5 · equilibrado" },
      { id: "claude-haiku-5-5", etiqueta: "Claude Haiku 5.5 · rápido y económico" },
    ],
  },
  gemini: {
    nombre: "Google Gemini",
    empresa: "Google",
    ayudaClave: "Empieza por AIza… (aistudio.google.com → Get API key)",
    modeloPorDefecto: "gemini-2.5-flash",
    modelos: [
      { id: "gemini-2.5-flash", etiqueta: "Gemini 2.5 Flash · rápido" },
      { id: "gemini-2.5-pro", etiqueta: "Gemini 2.5 Pro · máxima calidad" },
    ],
  },
};

const MODELO_VALIDO = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,79}$/;

export const claveValida = (clave: string) => clave.length >= 20 && clave.length <= 400 && !/\s/.test(clave);
export const modeloValido = (modelo: string) => MODELO_VALIDO.test(modelo);

/** Últimos caracteres de la clave, para reconocerla sin enseñarla. */
export const enmascarar = (clave: string) => (clave.length > 8 ? `••••${clave.slice(-4)}` : "••••");

// ---------- Almacenamiento (solo este navegador) ----------

export function leerConfigIA(): ConfigIA | null {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(CLAVE_IA) ?? "null") as Partial<ConfigIA> | null;
    if (!bruto || (bruto.proveedor !== "gemini" && bruto.proveedor !== "anthropic")) return null;
    if (typeof bruto.clave !== "string" || !claveValida(bruto.clave) || typeof bruto.modelo !== "string" || !modeloValido(bruto.modelo)) return null;
    return { proveedor: bruto.proveedor, clave: bruto.clave, modelo: bruto.modelo };
  } catch {
    return null;
  }
}

export function guardarConfigIA(config: ConfigIA): boolean {
  if (!claveValida(config.clave) || !modeloValido(config.modelo)) return false;
  try {
    window.localStorage.setItem(CLAVE_IA, JSON.stringify({ proveedor: config.proveedor, clave: config.clave, modelo: config.modelo }));
    return true;
  } catch {
    return false;
  }
}

export function borrarConfigIA() {
  try {
    window.localStorage.removeItem(CLAVE_IA);
  } catch {
    // Sin almacenamiento no hay nada guardado.
  }
}

// ---------- Bloqueo ----------

let bloqueada = false;

/** El hook del asistente lo activa en vista de cliente y para quien no tenga permiso: ninguna llamada sale. */
export const bloquearIA = (valor: boolean) => {
  bloqueada = valor;
};

const enVistaCliente = () => {
  try {
    return new URLSearchParams(window.location.search).getAll("vista").includes("cliente");
  } catch {
    return false;
  }
};

// ---------- Errores ----------

export type TipoErrorIA = "bloqueado" | "clave" | "permiso" | "cuota" | "red" | "modelo" | "peticion" | "rechazo" | "respuesta";

export class ErrorIA extends Error {
  constructor(
    readonly tipo: TipoErrorIA,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorIA";
  }
}

/** Quita la clave de cualquier texto que vaya a verse o registrarse. */
const sinClave = (texto: string, clave: string) => (clave ? texto.split(clave).join("••••") : texto).slice(0, 220);

function errorDeEstado(estado: number, detalle: string, proveedor: ProveedorIA, clave: string): ErrorIA {
  const empresa = PROVEEDORES[proveedor].empresa;
  const cuerpo = sinClave(detalle, clave);
  if (estado === 401 || (estado === 400 && /api key not valid|api_key_invalid|invalid x-api-key/i.test(detalle))) {
    return new ErrorIA("clave", `${empresa} no reconoce la clave. Revísala o genera una nueva.`);
  }
  if (estado === 403) return new ErrorIA("permiso", `${empresa} ha denegado el acceso con esta clave (permisos, región o facturación).`);
  if (estado === 404) return new ErrorIA("modelo", `El modelo elegido no existe o no está disponible con tu clave.`);
  if (estado === 429) return new ErrorIA("cuota", `Has superado el límite o la cuota de ${empresa}. Espera un momento o revisa tu plan.`);
  if (estado === 413) return new ErrorIA("peticion", "La petición es demasiado grande. Prueba con menos fotos o menos texto.");
  if (estado >= 500) return new ErrorIA("red", `${empresa} no responde ahora mismo. Inténtalo de nuevo en unos minutos.`);
  return new ErrorIA("peticion", `${empresa} ha rechazado la petición${cuerpo ? `: ${cuerpo}` : "."}`);
}

// ---------- Llamadas ----------

export interface PeticionIA extends TareaIA {
  /** Fotos ya reducidas, en base64 (sin el prefijo data:). */
  imagenes?: string[];
}

export interface OpcionesIA {
  senal?: AbortSignal;
  /** Para pruebas: sustituye a fetch. */
  fetchImpl?: typeof fetch;
}

function comprobarPermiso() {
  if (bloqueada || enVistaCliente()) throw new ErrorIA("bloqueado", "El asistente IA no está disponible en esta vista.");
}

const MAX_TOKENS = 16000;

// Los modelos anteriores a la generación 5 no aceptan `effort` (algunos dan error).
const aceptaEsfuerzo = (modelo: string) => /^claude-(?:opus|sonnet|haiku|fable|mythos)-5/.test(modelo);

async function consultarAnthropic(config: ConfigIA, peticion: PeticionIA, opciones: OpcionesIA): Promise<string> {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const cliente = new Anthropic({ apiKey: config.clave, dangerouslyAllowBrowser: true, timeout: 120_000, maxRetries: 1, fetch: opciones.fetchImpl });
  try {
    const respuesta = await cliente.messages.create(
      {
        model: config.modelo,
        max_tokens: MAX_TOKENS,
        system: peticion.sistema,
        messages: [
          {
            role: "user",
            content: [
              ...(peticion.imagenes ?? []).map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } })),
              { type: "text" as const, text: peticion.usuario },
            ],
          },
        ],
        output_config: { ...(aceptaEsfuerzo(config.modelo) ? { effort: "low" as const } : {}), format: { type: "json_schema" as const, schema: peticion.esquema as unknown as Record<string, unknown> } },
      },
      { signal: opciones.senal },
    );
    if (respuesta.stop_reason === "refusal") throw new ErrorIA("rechazo", "El modelo ha rechazado la petición por sus normas de seguridad. Prueba con otro contenido.");
    if (respuesta.stop_reason === "max_tokens") throw new ErrorIA("respuesta", "La respuesta se ha cortado por ser demasiado larga. Prueba con menos contenido.");
    return respuesta.content.flatMap((bloque) => (bloque.type === "text" ? [bloque.text] : [])).join("");
  } catch (error) {
    if (error instanceof ErrorIA) throw error;
    if (error instanceof Anthropic.APIConnectionError) {
      throw new ErrorIA("red", opciones.senal?.aborted ? "Cancelado." : "No se pudo conectar con Anthropic. Revisa la conexión.");
    }
    if (error instanceof Anthropic.APIError && typeof error.status === "number") throw errorDeEstado(error.status, error.message, "anthropic", config.clave);
    throw new ErrorIA("red", "No se pudo completar la consulta a Anthropic.");
  }
}

const URL_GEMINI = "https://generativelanguage.googleapis.com/v1beta";

async function consultarGemini(config: ConfigIA, peticion: PeticionIA, opciones: OpcionesIA): Promise<string> {
  const llamar = opciones.fetchImpl ?? fetch;
  let respuesta: Response;
  try {
    respuesta = await llamar(`${URL_GEMINI}/models/${encodeURIComponent(config.modelo)}:generateContent`, {
      method: "POST",
      // La clave va en la cabecera, no en la URL: así no queda en historiales ni registros de red.
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.clave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: peticion.sistema }] },
        contents: [
          {
            role: "user",
            parts: [...(peticion.imagenes ?? []).map((data) => ({ inline_data: { mime_type: "image/jpeg", data } })), { text: peticion.usuario }],
          },
        ],
        generationConfig: { responseMimeType: "application/json", temperature: 0.3, maxOutputTokens: MAX_TOKENS },
      }),
      signal: opciones.senal ?? AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ErrorIA("red", opciones.senal?.aborted ? "Cancelado." : "No se pudo conectar con Google. Revisa la conexión.");
  }
  const cuerpo = (await respuesta.json().catch(() => ({}))) as {
    error?: { message?: string };
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
  };
  if (!respuesta.ok) throw errorDeEstado(respuesta.status, cuerpo.error?.message ?? "", "gemini", config.clave);
  if (cuerpo.promptFeedback?.blockReason) throw new ErrorIA("rechazo", "Google ha bloqueado la petición por sus normas de seguridad. Prueba con otro contenido.");
  const candidato = cuerpo.candidates?.[0];
  if (candidato?.finishReason === "SAFETY" || candidato?.finishReason === "PROHIBITED_CONTENT") {
    throw new ErrorIA("rechazo", "Google ha bloqueado la respuesta por sus normas de seguridad.");
  }
  if (candidato?.finishReason === "MAX_TOKENS") throw new ErrorIA("respuesta", "La respuesta se ha cortado por ser demasiado larga. Prueba con menos contenido.");
  return (candidato?.content?.parts ?? []).filter((parte) => !parte.thought).map((parte) => parte.text ?? "").join("");
}

/** Envía una tarea al proveedor configurado y devuelve el JSON de la respuesta (sin sanear: eso lo hacen las tareas). */
export async function consultarIA(config: ConfigIA, peticion: PeticionIA, opciones: OpcionesIA = {}): Promise<unknown> {
  comprobarPermiso();
  const texto = config.proveedor === "anthropic" ? await consultarAnthropic(config, peticion, opciones) : await consultarGemini(config, peticion, opciones);
  try {
    return leerJsonDeModelo(texto);
  } catch {
    throw new ErrorIA("respuesta", "El modelo no ha devuelto una respuesta utilizable. Inténtalo de nuevo.");
  }
}

export interface ResultadoPrueba {
  modelo: string;
  /** Modelos de la cuenta (solo Gemini): sirven de sugerencia para el campo de modelo. */
  modelos?: string[];
}

/** Comprueba la clave y el modelo sin gastar tokens (solo lectura de la lista de modelos). */
export async function probarConexionIA(config: ConfigIA, opciones: OpcionesIA = {}): Promise<ResultadoPrueba> {
  comprobarPermiso();
  if (config.proveedor === "anthropic") {
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const cliente = new Anthropic({ apiKey: config.clave, dangerouslyAllowBrowser: true, timeout: 30_000, maxRetries: 0, fetch: opciones.fetchImpl });
    try {
      const modelo = await cliente.models.retrieve(config.modelo);
      return { modelo: modelo.display_name || modelo.id };
    } catch (error) {
      if (error instanceof Anthropic.APIConnectionError) throw new ErrorIA("red", "No se pudo conectar con Anthropic. Revisa la conexión.");
      if (error instanceof Anthropic.APIError && typeof error.status === "number") throw errorDeEstado(error.status, error.message, "anthropic", config.clave);
      throw new ErrorIA("red", "No se pudo completar la prueba con Anthropic.");
    }
  }
  const llamar = opciones.fetchImpl ?? fetch;
  let respuesta: Response;
  try {
    respuesta = await llamar(`${URL_GEMINI}/models?pageSize=100`, { headers: { "x-goog-api-key": config.clave }, signal: opciones.senal ?? AbortSignal.timeout(30_000) });
  } catch {
    throw new ErrorIA("red", "No se pudo conectar con Google. Revisa la conexión.");
  }
  const cuerpo = (await respuesta.json().catch(() => ({}))) as { error?: { message?: string }; models?: Array<{ name?: string; supportedGenerationMethods?: string[] }> };
  if (!respuesta.ok) throw errorDeEstado(respuesta.status, cuerpo.error?.message ?? "", "gemini", config.clave);
  const modelos = (cuerpo.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && typeof m.name === "string")
    .map((m) => (m.name as string).replace(/^models\//, ""))
    .filter((id) => id.startsWith("gemini"));
  if (modelos.length > 0 && !modelos.includes(config.modelo)) {
    throw new ErrorIA("modelo", `El modelo «${config.modelo}» no está disponible con tu clave. Prueba con ${modelos.slice(0, 3).join(", ")}.`);
  }
  return { modelo: config.modelo, modelos };
}

// ---------- Fotos ----------

const LADO_MAXIMO = 1024;

async function bitmapDe(fuente: string, fetchImpl: typeof fetch): Promise<Blob> {
  const respuesta = await fetchImpl(fuente, fuente.startsWith("data:") ? undefined : { credentials: "omit" });
  if (!respuesta.ok) throw new Error("foto no disponible");
  return respuesta.blob();
}

/** Reduce una foto a un JPEG de hasta 1024 px por lado y devuelve su base64 (sin prefijo). */
export async function prepararFoto(fuente: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const blob = await bitmapDe(fuente, fetchImpl);
    const imagen = await createImageBitmap(blob);
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(imagen.width * escala));
    lienzo.height = Math.max(1, Math.round(imagen.height * escala));
    const contexto = lienzo.getContext("2d");
    if (!contexto) return null;
    contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    imagen.close();
    return lienzo.toDataURL("image/jpeg", 0.8).replace(/^data:image\/jpeg;base64,/, "");
  } catch {
    return null;
  }
}

/** Las primeras fotos legibles (hasta MAX_FOTOS_IA); `noLegibles` cuenta las que no se han podido leer. */
export async function prepararFotos(fuentes: readonly string[]): Promise<{ imagenes: string[]; noLegibles: number }> {
  const imagenes: string[] = [];
  let noLegibles = 0;
  for (const fuente of fuentes) {
    if (imagenes.length >= MAX_FOTOS_IA) break;
    const foto = await prepararFoto(fuente);
    if (foto) imagenes.push(foto);
    else noLegibles += 1;
  }
  return { imagenes, noLegibles };
}

export type { EsquemaJson };
