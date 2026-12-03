// Caché de campo: qué se guarda en el dispositivo para seguir trabajando si se corta la red en un rodaje o en un scouting.
// Aquí solo está la parte pura (elegir qué fotos guardar, leer el estado guardado y redactar el aviso); descargar y guardar
// en la Cache API se hace en el navegador (app/components/cacheCampo.ts).
//
// Qué NUNCA entra en la caché persistente: respuestas de /api, cabeceras de sesión, claves del asistente de IA, URLs con
// credenciales o firmadas (token, firma…) ni imágenes incrustadas (data:, blob:). Solo fotos de lectura por su URL pública.

export const CLAVE_CAMPO = "locamad-campo-v1";
export const CACHE_FOTOS = "locamad-fotos";
export const CACHE_PAGINAS = "locamad-paginas";
/** Tope de fotos que se guardan por proyecto: la caché del navegador tiene cuota. */
export const MAX_FOTOS_CAMPO = 120;
/** Pasado este tiempo desde el último guardado, se refresca en segundo plano (si ya se había guardado el proyecto). */
export const HORAS_REFRESCO = 6;

const PARAMETROS_SENSIBLES = /^(token|access_token|apikey|api_key|key|sig|signature|x-amz-.*|x-goog-.*|sas|se|sv|sp|authorization|auth|password|secret)$/i;

/** ¿Se puede guardar esta foto en la caché del dispositivo? Solo http(s) público; lo propio, únicamente /uploads. */
export function esFotoGuardable(url: string, origen: string): boolean {
  let direccion: URL;
  try {
    direccion = new URL(url, origen);
  } catch {
    return false;
  }
  if (direccion.protocol !== "https:" && direccion.protocol !== "http:") return false;
  if (direccion.username || direccion.password) return false;
  for (const clave of direccion.searchParams.keys()) if (PARAMETROS_SENSIBLES.test(clave)) return false;
  if (direccion.origin === new URL(origen).origin) return direccion.pathname.startsWith("/uploads/");
  return true;
}

/**
 * Fotos a guardar de un proyecto. Se reparte por rondas (primero la portada de cada ficha, luego la segunda…) para que,
 * si se llega al tope, todas las fichas tengan al menos su portada. Sin repetidas ni inválidas.
 */
export function urlsParaCampo(fotosPorFicha: ReadonlyArray<readonly string[]>, origen: string, max: number = MAX_FOTOS_CAMPO): string[] {
  const salida: string[] = [];
  const vistas = new Set<string>();
  const rondas = Math.max(0, ...fotosPorFicha.map((fotos) => fotos.length));
  for (let ronda = 0; ronda < rondas && salida.length < max; ronda += 1) {
    for (const fotos of fotosPorFicha) {
      const url = fotos[ronda];
      if (url === undefined || vistas.has(url) || !esFotoGuardable(url, origen)) continue;
      vistas.add(url);
      salida.push(url);
      if (salida.length >= max) break;
    }
  }
  return salida;
}

export interface EstadoCampo {
  proyectoId: string;
  /** Cuándo se guardó (ISO). */
  guardadoEn: string;
  fichas: number;
  jornadas: number;
  /** Fotos que quedaron guardadas y fotos que se intentaron guardar. */
  fotos: number;
  fotosTotal: number;
  /** URLs guardadas (públicas), para poder retirarlas al cambiar de proyecto o cerrar sesión. */
  urls: string[];
}

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);
const entero = (valor: unknown) => (typeof valor === "number" && Number.isFinite(valor) && valor >= 0 ? Math.floor(valor) : 0);

/** Lo guardado en localStorage, normalizado; null si no es válido. */
export function leerEstadoCampo(valor: unknown): EstadoCampo | null {
  if (!esObjeto(valor) || typeof valor.proyectoId !== "string" || !valor.proyectoId) return null;
  if (typeof valor.guardadoEn !== "string" || Number.isNaN(Date.parse(valor.guardadoEn))) return null;
  const urls = Array.isArray(valor.urls) ? valor.urls.filter((url): url is string => typeof url === "string" && url.length <= 600).slice(0, MAX_FOTOS_CAMPO) : [];
  return {
    proyectoId: valor.proyectoId.slice(0, 100),
    guardadoEn: valor.guardadoEn,
    fichas: entero(valor.fichas),
    jornadas: entero(valor.jornadas),
    fotos: entero(valor.fotos),
    fotosTotal: entero(valor.fotosTotal),
    urls,
  };
}

/** ¿Toca refrescar? Solo si este proyecto ya se guardó antes y han pasado HORAS_REFRESCO. */
export function debeRefrescarCampo(estado: EstadoCampo | null, proyectoId: string, ahora: Date): boolean {
  if (!estado || estado.proyectoId !== proyectoId) return false;
  return ahora.getTime() - Date.parse(estado.guardadoEn) >= HORAS_REFRESCO * 3_600_000;
}

export type UnidadTiempo = "ahora" | "min" | "h" | "d";

export function tiempoTranscurrido(ahora: Date, desde: string): { n: number; unidad: UnidadTiempo } {
  const minutos = Math.max(0, Math.floor((ahora.getTime() - Date.parse(desde)) / 60_000));
  if (minutos < 1) return { n: 0, unidad: "ahora" };
  if (minutos < 60) return { n: minutos, unidad: "min" };
  if (minutos < 48 * 60) return { n: Math.floor(minutos / 60), unidad: "h" };
  return { n: Math.floor(minutos / 1440), unidad: "d" };
}
