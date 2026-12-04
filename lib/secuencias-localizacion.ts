// Desglose de secuencias y ambientación de una localización: qué escenas se ruedan en este set, con qué efecto de luz, qué
// arte hay que preparar y cuánto se estima que dura el rodaje. Se guarda en gestion.secuencias (el JSONB locations.extra.gestion
// que ya existe: sin columnas nuevas en Supabase).
// INTERNO: es planificación de producción. No está en la lista blanca de lib/privacidad.ts, así que no sale para invitados,
// ni en la vista de cliente ni en el Dossier de cliente.

export type EfectoSecuencia = "dia" | "noche" | "atardecer";

export interface SecuenciaLocalizacion {
  id: string;
  /** Número de secuencia tal como figura en el guion ("12", "12A", "45-46"). */
  numero: string;
  efecto: EfectoSecuencia;
  /** Época, ambientación y arte: elementos a ocultar, cartelería, intervención… */
  ambientacion: string;
  /** Tiempo estimado de rodaje, en minutos (null = sin estimar). */
  minutos: number | null;
}

export const MAX_SECUENCIAS = 30;
export const MAX_NUMERO_SECUENCIA = 12;
export const MAX_AMBIENTACION = 300;
export const MAX_MINUTOS_SECUENCIA = 24 * 60;

export const EFECTOS_SECUENCIA: ReadonlyArray<{ id: EfectoSecuencia; etiqueta: string; corta: string }> = [
  { id: "dia", etiqueta: "Día", corta: "Día" },
  { id: "noche", etiqueta: "Noche", corta: "Noche" },
  { id: "atardecer", etiqueta: "Atardecer", corta: "Atardecer" },
];

const EFECTOS = new Set<string>(EFECTOS_SECUENCIA.map((e) => e.id));
const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

export const etiquetaEfecto = (efecto: EfectoSecuencia) => EFECTOS_SECUENCIA.find((e) => e.id === efecto)?.etiqueta ?? efecto;

/** Valida lo leído de localStorage, de Supabase o de una copia importada (puede venir con cualquier forma). */
export function leerSecuencias(valor: unknown): SecuenciaLocalizacion[] {
  if (!Array.isArray(valor)) return [];
  const salida: SecuenciaLocalizacion[] = [];
  const vistos = new Set<string>();
  for (const bruto of valor) {
    if (salida.length >= MAX_SECUENCIAS) break;
    if (!esObjeto(bruto) || typeof bruto.id !== "string" || !bruto.id || vistos.has(bruto.id)) continue;
    const minutos = typeof bruto.minutos === "number" && Number.isFinite(bruto.minutos) && bruto.minutos > 0 ? Math.min(MAX_MINUTOS_SECUENCIA, Math.round(bruto.minutos)) : null;
    vistos.add(bruto.id);
    salida.push({
      id: bruto.id.slice(0, 40),
      numero: typeof bruto.numero === "string" ? bruto.numero.trim().slice(0, MAX_NUMERO_SECUENCIA) : typeof bruto.numero === "number" && Number.isFinite(bruto.numero) ? String(bruto.numero).slice(0, MAX_NUMERO_SECUENCIA) : "",
      efecto: typeof bruto.efecto === "string" && EFECTOS.has(bruto.efecto) ? (bruto.efecto as EfectoSecuencia) : "dia",
      ambientacion: typeof bruto.ambientacion === "string" ? bruto.ambientacion.slice(0, MAX_AMBIENTACION) : "",
      minutos,
    });
  }
  return salida;
}

export const nuevoIdSecuencia = () => `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const nuevaSecuencia = (): SecuenciaLocalizacion => ({ id: nuevoIdSecuencia(), numero: "", efecto: "dia", ambientacion: "", minutos: null });

// ---------- Edición (funciones puras: devuelven una lista nueva) ----------

export const anadirSecuencia = (secuencias: readonly SecuenciaLocalizacion[], secuencia: SecuenciaLocalizacion = nuevaSecuencia()): SecuenciaLocalizacion[] =>
  secuencias.length >= MAX_SECUENCIAS ? [...secuencias] : leerSecuencias([...secuencias, secuencia]);

export const cambiarSecuencia = (secuencias: readonly SecuenciaLocalizacion[], id: string, cambios: Partial<Omit<SecuenciaLocalizacion, "id">>): SecuenciaLocalizacion[] =>
  leerSecuencias(secuencias.map((s) => (s.id === id ? { ...s, ...cambios } : s)));

export const quitarSecuencia = (secuencias: readonly SecuenciaLocalizacion[], id: string): SecuenciaLocalizacion[] => secuencias.filter((s) => s.id !== id);

// ---------- Textos y resumen ----------

/** 90 → "1 h 30 min"; 45 → "45 min"; 120 → "2 h". */
export function formatoDuracion(minutos: number): string {
  const total = Math.max(0, Math.round(minutos));
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** "Sec. 12A · Noche · 1 h 30 min: ocultar la cartelería moderna". */
export function lineaSecuencia(secuencia: SecuenciaLocalizacion): string {
  const numero = secuencia.numero ? `Sec. ${secuencia.numero}` : "Sec. sin número";
  const partes = [numero, etiquetaEfecto(secuencia.efecto)];
  if (secuencia.minutos !== null) partes.push(formatoDuracion(secuencia.minutos));
  const ambientacion = secuencia.ambientacion.trim().replace(/\s+/g, " ");
  return `${partes.join(" · ")}${ambientacion ? `: ${ambientacion}` : ""}`;
}

export interface ResumenSecuencias {
  total: number;
  /** Suma de los tiempos estimados (minutos). */
  minutos: number;
  /** Cuántas secuencias tienen tiempo estimado. */
  conTiempo: number;
  porEfecto: Record<EfectoSecuencia, number>;
  /** Una línea por secuencia, en el orden de la lista. */
  lineas: string[];
}

export function resumenSecuencias(valor: unknown): ResumenSecuencias {
  const secuencias = leerSecuencias(valor);
  const porEfecto: Record<EfectoSecuencia, number> = { dia: 0, noche: 0, atardecer: 0 };
  let minutos = 0;
  let conTiempo = 0;
  for (const secuencia of secuencias) {
    porEfecto[secuencia.efecto] += 1;
    if (secuencia.minutos !== null) {
      minutos += secuencia.minutos;
      conTiempo += 1;
    }
  }
  return { total: secuencias.length, minutos, conTiempo, porEfecto, lineas: secuencias.map(lineaSecuencia) };
}

/** "3 secuencias (12, 12A, 45) · 4 h 30 min · Día / Noche". */
export function fraseResumenSecuencias(resumen: ResumenSecuencias, secuencias: readonly SecuenciaLocalizacion[] = []): string {
  if (resumen.total === 0) return "";
  const partes = [`${resumen.total} ${resumen.total === 1 ? "secuencia" : "secuencias"}`];
  const numeros = secuencias.map((s) => s.numero).filter(Boolean);
  if (numeros.length > 0) partes[0] += ` (${numeros.slice(0, 6).join(", ")}${numeros.length > 6 ? "…" : ""})`;
  if (resumen.minutos > 0) partes.push(formatoDuracion(resumen.minutos));
  const efectos = EFECTOS_SECUENCIA.filter((e) => resumen.porEfecto[e.id] > 0).map((e) => e.corta);
  if (efectos.length > 0) partes.push(efectos.join(" / "));
  return partes.join(" · ");
}

/** Resumen compacto para jornadas y pases; undefined si no hay secuencias. */
export interface ResumenSecuenciasCompacto {
  total: number;
  minutos: number;
  frase: string;
  lineas: string[];
}

export function resumenSecuenciasOpcional(valor: unknown): ResumenSecuenciasCompacto | undefined {
  const secuencias = leerSecuencias(valor);
  if (secuencias.length === 0) return undefined;
  const resumen = resumenSecuencias(secuencias);
  return { total: resumen.total, minutos: resumen.minutos, frase: fraseResumenSecuencias(resumen, secuencias), lineas: resumen.lineas };
}
