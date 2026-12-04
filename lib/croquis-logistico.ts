// Croquis logístico de set: puntos tácticos (set, base, camiones, reserva de estacionamiento, corte de calle) colocados
// sobre el mapa con coordenadas reales. Se guardan dentro de gestion.croquis (el JSONB locations.extra.gestion que ya
// existe): no hay columnas nuevas en Supabase.
// INTERNO: es información operativa del equipo de gestión. No está en la lista blanca de lib/privacidad.ts, así que no
// sale para invitados ni en la vista de cliente ni en el Dossier de cliente.

export type TipoPuntoCroquis = "set" | "base" | "camiones" | "reserva" | "corte";
export type SubtipoCamion = "camara" | "electricos" | "arte";

export interface PuntoCroquis {
  id: string;
  tipo: TipoPuntoCroquis;
  latitud: number;
  longitud: number;
  /** Nota corta: horario de ocupación, restricción de acceso, metros… */
  nota: string;
  /** Metros lineales estimados (solo en reservas de estacionamiento / carga y descarga). */
  metros?: number;
  /** Solo en camiones técnicos. */
  subtipo?: SubtipoCamion;
}

export interface CroquisLogistico {
  puntos: PuntoCroquis[];
}

export const CROQUIS_VACIO: CroquisLogistico = { puntos: [] };
export const MAX_PUNTOS_CROQUIS = 40;
export const MAX_NOTA_PUNTO = 140;
export const MAX_METROS_PUNTO = 500;

export const TIPOS_PUNTO_CROQUIS: ReadonlyArray<{ id: TipoPuntoCroquis; etiqueta: string; corta: string; color: string; sigla: string }> = [
  { id: "set", etiqueta: "Set / Cámara", corta: "Set", color: "#14362B", sigla: "S" },
  { id: "base", etiqueta: "Base de Producción (Basecamp)", corta: "Base", color: "#7A5C8F", sigla: "B" },
  { id: "camiones", etiqueta: "Camiones técnicos", corta: "Camiones", color: "#3D6F8A", sigla: "C" },
  { id: "reserva", etiqueta: "Reserva de estacionamiento / Carga y descarga", corta: "Reserva", color: "#C27A2C", sigla: "R" },
  { id: "corte", etiqueta: "Corte de calle / Control de acceso", corta: "Corte", color: "#B23A2B", sigla: "X" },
];

export const SUBTIPOS_CAMION: ReadonlyArray<{ id: SubtipoCamion; etiqueta: string }> = [
  { id: "camara", etiqueta: "Cámara" },
  { id: "electricos", etiqueta: "Eléctricos" },
  { id: "arte", etiqueta: "Arte" },
];

const TIPOS = new Set<string>(TIPOS_PUNTO_CROQUIS.map((tipo) => tipo.id));
const SUBTIPOS = new Set<string>(SUBTIPOS_CAMION.map((subtipo) => subtipo.id));

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);
const coordenadaValida = (latitud: unknown, longitud: unknown): latitud is number =>
  typeof latitud === "number" && typeof longitud === "number" && Number.isFinite(latitud) && Number.isFinite(longitud) && Math.abs(latitud) <= 90 && Math.abs(longitud) <= 180;

export const usaMetros = (tipo: TipoPuntoCroquis) => tipo === "reserva";

/** Valida lo leído de localStorage, de Supabase o de una copia importada (puede venir con cualquier forma). */
export function leerCroquis(valor: unknown): CroquisLogistico {
  if (!esObjeto(valor) || !Array.isArray(valor.puntos)) return CROQUIS_VACIO;
  const puntos: PuntoCroquis[] = [];
  const vistos = new Set<string>();
  for (const bruto of valor.puntos) {
    if (puntos.length >= MAX_PUNTOS_CROQUIS) break;
    if (!esObjeto(bruto) || typeof bruto.id !== "string" || !bruto.id || vistos.has(bruto.id)) continue;
    if (typeof bruto.tipo !== "string" || !TIPOS.has(bruto.tipo)) continue;
    if (!coordenadaValida(bruto.latitud, bruto.longitud)) continue;
    const tipo = bruto.tipo as TipoPuntoCroquis;
    const punto: PuntoCroquis = {
      id: bruto.id.slice(0, 40),
      tipo,
      latitud: bruto.latitud as number,
      longitud: bruto.longitud as number,
      nota: typeof bruto.nota === "string" ? bruto.nota.slice(0, MAX_NOTA_PUNTO) : "",
    };
    if (usaMetros(tipo) && typeof bruto.metros === "number" && Number.isFinite(bruto.metros) && bruto.metros > 0) {
      punto.metros = Math.min(MAX_METROS_PUNTO, Math.round(bruto.metros * 10) / 10);
    }
    if (tipo === "camiones" && typeof bruto.subtipo === "string" && SUBTIPOS.has(bruto.subtipo)) punto.subtipo = bruto.subtipo as SubtipoCamion;
    vistos.add(punto.id);
    puntos.push(punto);
  }
  return { puntos };
}

export const nuevoIdPunto = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export function nuevoPunto(tipo: TipoPuntoCroquis, latitud: number, longitud: number): PuntoCroquis {
  return { id: nuevoIdPunto(), tipo, latitud, longitud, nota: "", ...(tipo === "camiones" ? { subtipo: "camara" as const } : {}) };
}

// ---------- Edición (funciones puras: devuelven un croquis nuevo) ----------

export function anadirPunto(croquis: CroquisLogistico, punto: PuntoCroquis): CroquisLogistico {
  if (croquis.puntos.length >= MAX_PUNTOS_CROQUIS) return croquis;
  return leerCroquis({ puntos: [...croquis.puntos, punto] });
}

/** Aplica cambios a un punto y vuelve a validarlo (recorta notas, descarta metros en tipos que no los usan…). */
export function cambiarPunto(croquis: CroquisLogistico, id: string, cambios: Partial<Omit<PuntoCroquis, "id">>): CroquisLogistico {
  return leerCroquis({ puntos: croquis.puntos.map((punto) => (punto.id === id ? { ...punto, ...cambios } : punto)) });
}

export const quitarPunto = (croquis: CroquisLogistico, id: string): CroquisLogistico => ({ puntos: croquis.puntos.filter((punto) => punto.id !== id) });

/** Desplaza un punto unos metros al norte/este (negativos: sur/oeste). */
export function desplazarPunto(punto: Pick<PuntoCroquis, "latitud" | "longitud">, norteM: number, esteM: number): { latitud: number; longitud: number } {
  return {
    latitud: punto.latitud + norteM / 111320,
    longitud: punto.longitud + esteM / (111320 * Math.max(0.01, Math.cos((punto.latitud * Math.PI) / 180))),
  };
}

/** Distancia en metros entre dos coordenadas (haversine). */
export function distanciaMetrosGeo(a: { latitud: number; longitud: number }, b: { latitud: number; longitud: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitud - a.latitud) * rad;
  const dLng = (b.longitud - a.longitud) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitud * rad) * Math.cos(b.latitud * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Posición de un punto nuevo: alrededor de la localización, sin pisar a los que ya hay. */
export function posicionInicial(centro: { latitud: number; longitud: number }, existentes: readonly PuntoCroquis[]): { latitud: number; longitud: number } {
  const n = existentes.length;
  const radio = 18 + 6 * Math.floor(n / 8);
  const angulo = ((n % 8) * Math.PI) / 4;
  return desplazarPunto(centro, radio * Math.cos(angulo), radio * Math.sin(angulo));
}

// ---------- Textos y resumen ----------

export const etiquetaTipo = (tipo: TipoPuntoCroquis) => TIPOS_PUNTO_CROQUIS.find((t) => t.id === tipo)?.etiqueta ?? tipo;
export const colorTipo = (tipo: TipoPuntoCroquis) => TIPOS_PUNTO_CROQUIS.find((t) => t.id === tipo)?.color ?? "#14362B";
export const etiquetaSubtipo = (subtipo: SubtipoCamion | undefined) => SUBTIPOS_CAMION.find((s) => s.id === subtipo)?.etiqueta ?? "";

const metrosTexto = (valor: number) => String(Math.round(valor * 10) / 10).replace(".", ",");

/** "Camiones técnicos · Eléctricos (12 m): no entrar antes de las 7:00". */
export function lineaPunto(punto: PuntoCroquis): string {
  const corta = TIPOS_PUNTO_CROQUIS.find((t) => t.id === punto.tipo)?.etiqueta ?? punto.tipo;
  const subtipo = punto.tipo === "camiones" && punto.subtipo ? ` · ${etiquetaSubtipo(punto.subtipo)}` : "";
  const metros = punto.metros ? ` (${metrosTexto(punto.metros)} m)` : "";
  const nota = punto.nota.trim() ? `: ${punto.nota.trim()}` : "";
  return `${corta}${subtipo}${metros}${nota}`;
}

export interface ResumenCroquis {
  total: number;
  /** Suma de los metros lineales de las reservas de estacionamiento / carga y descarga. */
  metrosReserva: number;
  porTipo: Record<TipoPuntoCroquis, number>;
  /** Una línea por punto, en el orden del croquis. */
  lineas: string[];
}

export function resumenCroquis(valor: unknown): ResumenCroquis {
  const { puntos } = leerCroquis(valor);
  const porTipo: Record<TipoPuntoCroquis, number> = { set: 0, base: 0, camiones: 0, reserva: 0, corte: 0 };
  let metrosReserva = 0;
  for (const punto of puntos) {
    porTipo[punto.tipo] += 1;
    metrosReserva += punto.metros ?? 0;
  }
  return { total: puntos.length, metrosReserva: Math.round(metrosReserva * 10) / 10, porTipo, lineas: puntos.map(lineaPunto) };
}

/** Frase corta para jornadas y listados: "4 puntos · 1 base · 2 camiones · 18 m de reserva". */
export function fraseResumenCroquis(resumen: ResumenCroquis): string {
  if (resumen.total === 0) return "";
  const partes = [`${resumen.total} ${resumen.total === 1 ? "punto" : "puntos"}`];
  for (const tipo of TIPOS_PUNTO_CROQUIS) {
    const n = resumen.porTipo[tipo.id];
    if (n > 0) partes.push(`${n} ${tipo.corta.toLowerCase()}`);
  }
  if (resumen.metrosReserva > 0) partes.push(`${metrosTexto(resumen.metrosReserva)} m de reserva`);
  return partes.join(" · ");
}

/** Resumen compacto para jornadas y documentos; undefined si el croquis está vacío. */
export interface ResumenCroquisCompacto {
  total: number;
  metrosReserva: number;
  frase: string;
  lineas: string[];
  /** Los puntos con sus coordenadas (para el pase operativo). */
  puntos: PuntoCroquis[];
}

export function resumenCroquisOpcional(valor: unknown): ResumenCroquisCompacto | undefined {
  const resumen = resumenCroquis(valor);
  return resumen.total === 0 ? undefined : { total: resumen.total, metrosReserva: resumen.metrosReserva, frase: fraseResumenCroquis(resumen), lineas: resumen.lineas, puntos: leerCroquis(valor).puntos };
}
