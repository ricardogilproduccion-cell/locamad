import type { Localizacion } from "@/app/components/ExploradorLocalizaciones";
import { CHECKLIST_SCOUTING, nivelVerificacion, type GestionLocalizacion } from "./gestion-localizacion";
import { PREFIJO_FOTOS_SUPABASE } from "./supabase";
import { MAX_EXTRA_CARACTERES } from "./lotes-sync";
import { leerValoraciones } from "./valoracion-cliente";

/** Fila de la tabla `locations` de Supabase (ver supabase/sync_schema.sql). */
export interface FilaLocation {
  id: string;
  title: string;
  category: string | null;
  district: string | null;
  address: string | null;
  municipality: string | null;
  lat: number;
  lng: number;
  status: string;
  project_id: string | null;
  power_kw: number | null;
  clearance_m: number | null;
  has_basecamp: boolean;
  has_water: boolean;
  verification_status: string;
  zbedep: boolean;
  photos: string[];
  /** Ids de las casillas marcadas del checklist de scouting técnico. */
  checklist: string[];
  notes: string | null;
  /** Resto de datos de la ficha y de la gestión local que no tienen columna propia. */
  extra: Record<string, unknown>;
}

export const ESTADOS_VALIDOS = ["PROPUESTA", "PENDIENTE", "APROBADA", "DESCARTADA", "CONTRATADA"] as const;
export const VERIFICACIONES_VALIDAS = ["estimado", "visitado", "verificado"] as const;
export const MAX_FOTOS_SINCRONIZADAS = 8;

// ---------- Fotos ----------

export const esFotoDataUrl = (foto: string) => foto.startsWith("data:image/") && !foto.startsWith("data:image/svg+xml");
// URLs https cualquiera (p. ej. Vercel Blob) o las del bucket de Supabase (que en local pueden ser http).
export const esFotoRemota = (foto: string) =>
  /^https:\/\//i.test(foto) || (PREFIJO_FOTOS_SUPABASE !== null && foto.startsWith(PREFIJO_FOTOS_SUPABASE));
/** Solo se sincronizan las fotos remotas y las locales pendientes de subir; los placeholders y rutas relativas no. */
export const esFotoSincronizable = (foto: string) => esFotoRemota(foto) || esFotoDataUrl(foto);

// ---------- Localización -> fila ----------

// Campos de la ficha que se guardan en `extra` (el resto tiene columna propia).
const CAMPOS_EXTRA_FICHA = [
  "estilo",
  "titularidad",
  "aseosDisponibles",
  "metrosLineales",
  "desgloseVehiculos",
  "tipoEstacionamiento",
  "afeccionTrafico",
  "notasPermisos",
  "nivelRuidoDb",
  "orientacionLuz",
  "esZbe",
  "aparcamientoSer",
  "valoracion",
] as const satisfies ReadonlyArray<keyof Localizacion>;

// De la gestión local, dos viajan en columnas propias (verification_status y checklist); las valoraciones del cliente
// las escribe solo el servidor (extra.clienteFeedback) y no se suben.
const GESTION_SIN_EXTRA = new Set(["verificacion", "checklist", "clienteFeedback"]);

const aJsonSeguro = (valor: unknown): unknown => {
  try {
    return JSON.parse(JSON.stringify(valor ?? null));
  } catch {
    return null;
  }
};

export function localizacionAFila(
  localizacion: Localizacion,
  gestion: Partial<GestionLocalizacion> | undefined,
  estado: string,
  notas: string | undefined,
): FilaLocation {
  const extraFicha: Record<string, unknown> = {};
  for (const campo of CAMPOS_EXTRA_FICHA) {
    const valor = localizacion[campo];
    if (valor !== null && valor !== undefined) extraFicha[campo] = aJsonSeguro(valor);
  }
  const extraGestion: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(gestion ?? {})) {
    if (GESTION_SIN_EXTRA.has(clave) || valor === undefined) continue;
    extraGestion[clave] = aJsonSeguro(valor);
  }
  return {
    id: localizacion.id,
    title: localizacion.nombre,
    category: localizacion.tipoEspacio || null,
    district: localizacion.distritoBarrio,
    address: localizacion.direccion || null,
    municipality: localizacion.municipio || null,
    lat: localizacion.latitud,
    lng: localizacion.longitud,
    status: (ESTADOS_VALIDOS as readonly string[]).includes(estado) ? estado : "PROPUESTA",
    project_id: localizacion.asignaciones[0]?.proyectoId ?? null,
    power_kw: localizacion.potenciaElectricaKw,
    clearance_m: localizacion.galiboCamionesM,
    has_basecamp: localizacion.espacioBaseProd,
    has_water: localizacion.tomaAgua,
    verification_status: nivelVerificacion(gestion?.verificacion),
    zbedep: localizacion.esZbedepCentro,
    photos: localizacion.fotos.filter(esFotoSincronizable).slice(0, MAX_FOTOS_SINCRONIZADAS),
    checklist: (gestion?.checklist ?? []).filter((id) => CHECKLIST_SCOUTING.some((item) => item.id === id)),
    notes: notas?.trim() ? notas : null,
    extra: { ficha: extraFicha, gestion: extraGestion },
  };
}

// ---------- Fila -> localización ----------

const objeto = (valor: unknown): Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};

export interface DatosDesdeFila {
  /** Campos de la ficha para aplicar sobre la localización existente (o crear una nueva). */
  ficha: Partial<Localizacion>;
  gestion: Partial<GestionLocalizacion>;
  estado: string;
  notas: string;
}

export function datosDesdeFila(fila: FilaLocation): DatosDesdeFila {
  const extra = objeto(fila.extra);
  const ficha = objeto(extra.ficha);
  const gestion = objeto(extra.gestion);
  const parcial: Partial<Localizacion> = {
    nombre: fila.title,
    tipoEspacio: fila.category ?? "",
    distritoBarrio: fila.district,
    direccion: fila.address ?? "",
    municipio: fila.municipality ?? "Madrid",
    latitud: fila.lat,
    longitud: fila.lng,
    potenciaElectricaKw: fila.power_kw,
    galiboCamionesM: fila.clearance_m,
    espacioBaseProd: fila.has_basecamp,
    tomaAgua: fila.has_water,
    esZbedepCentro: fila.zbedep,
    fotos: fila.photos,
  };
  for (const campo of CAMPOS_EXTRA_FICHA) {
    if (campo in ficha) (parcial as Record<string, unknown>)[campo] = ficha[campo];
  }
  return {
    ficha: parcial,
    gestion: {
      ...(gestion as Partial<GestionLocalizacion>),
      verificacion: nivelVerificacion(fila.verification_status),
      checklist: fila.checklist,
      ...(Array.isArray(extra.clienteFeedback) ? { clienteFeedback: leerValoraciones(extra.clienteFeedback) } : {}),
    },
    estado: fila.status,
    notas: fila.notes ?? "",
  };
}

/** Localización completa con valores por defecto (para filas que no existen todavía en el catálogo local). */
export function localizacionDesdeFila(fila: FilaLocation): Localizacion {
  const { ficha } = datosDesdeFila(fila);
  return {
    id: fila.id,
    nombre: fila.title,
    tipoEspacio: "",
    estilo: null,
    direccion: "",
    municipio: "Madrid",
    distritoBarrio: null,
    latitud: fila.lat,
    longitud: fila.lng,
    titularidad: "Por confirmar",
    potenciaElectricaKw: null,
    tomaAgua: false,
    aseosDisponibles: false,
    galiboCamionesM: null,
    espacioBaseProd: false,
    metrosLineales: null,
    desgloseVehiculos: null,
    tipoEstacionamiento: null,
    afeccionTrafico: null,
    notasPermisos: null,
    nivelRuidoDb: null,
    orientacionLuz: null,
    esZbe: fila.zbedep,
    esZbedepCentro: fila.zbedep,
    aparcamientoSer: "LIBRE",
    fotos: [],
    asignaciones: [],
    valoracion: 0,
    estado: fila.status,
    contactos: [],
    permisos: [],
    ...ficha,
  } as Localizacion;
}

// ---------- Firma (detección de cambios sin bucles de eco) ----------

const ordenado = (valor: unknown): unknown => {
  if (Array.isArray(valor)) return valor.map(ordenado);
  if (typeof valor === "object" && valor !== null) {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, ordenado(v)]),
    );
  }
  return valor;
};

/**
 * Huella de los datos que viajan en ambos sentidos. `project_id` queda fuera a propósito: las asignaciones
 * a proyecto se gestionan en la base de datos principal y no se reescriben al recibir una fila remota, así
 * que incluirlo haría que dos dispositivos se reenviaran la fila indefinidamente.
 */
export function firmaFila(fila: FilaLocation): string {
  const { project_id: _proyecto, ...resto } = fila;
  void _proyecto;
  const texto = JSON.stringify(ordenado(resto));
  // FNV-1a de 32 bits: suficiente para detectar cambios y barato de guardar en localStorage.
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(16)}-${texto.length}`;
}

// ---------- Validación de filas recibidas por la API ----------

const texto = (valor: unknown, max: number): string | null | undefined => {
  if (valor === null || valor === undefined) return null;
  return typeof valor === "string" && valor.length <= max ? valor : undefined;
};
const numero = (valor: unknown, min: number, max: number): number | null | undefined => {
  if (valor === null || valor === undefined) return null;
  return typeof valor === "number" && Number.isFinite(valor) && valor >= min && valor <= max ? valor : undefined;
};

/** Valida una fila procedente del cliente antes de escribirla con la clave de servicio. */
export function validarFila(bruto: unknown): FilaLocation | null {
  const f = objeto(bruto);
  if (typeof f.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(f.id)) return null;
  if (typeof f.title !== "string" || f.title.trim().length === 0 || f.title.length > 200) return null;
  const lat = numero(f.lat, -90, 90);
  const lng = numero(f.lng, -180, 180);
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null;
  if (typeof f.status !== "string" || !(ESTADOS_VALIDOS as readonly string[]).includes(f.status)) return null;
  if (typeof f.verification_status !== "string" || !(VERIFICACIONES_VALIDAS as readonly string[]).includes(f.verification_status)) return null;
  if (typeof f.has_basecamp !== "boolean" || typeof f.has_water !== "boolean" || typeof f.zbedep !== "boolean") return null;

  const category = texto(f.category, 200);
  const district = texto(f.district, 200);
  const address = texto(f.address, 400);
  const municipality = texto(f.municipality, 200);
  const project_id = texto(f.project_id, 100);
  const notes = texto(f.notes, 5000);
  const power_kw = numero(f.power_kw, 0, 100000);
  const clearance_m = numero(f.clearance_m, 0, 100);
  if ([category, district, address, municipality, project_id, notes, power_kw, clearance_m].some((v) => v === undefined)) return null;

  if (!Array.isArray(f.photos) || f.photos.length > MAX_FOTOS_SINCRONIZADAS) return null;
  // Solo URLs remotas (https o el bucket de Supabase): el base64 se sube antes y nunca se guarda en la tabla.
  if (!f.photos.every((foto) => typeof foto === "string" && foto.length <= 600 && esFotoRemota(foto))) return null;
  if (!Array.isArray(f.checklist) || f.checklist.length > 30 || !f.checklist.every((id) => typeof id === "string" && id.length <= 60)) return null;

  const extra = objeto(f.extra);
  if (JSON.stringify(extra).length > MAX_EXTRA_CARACTERES) return null;

  return {
    id: f.id,
    title: f.title.trim(),
    category: category ?? null,
    district: district ?? null,
    address: address ?? null,
    municipality: municipality ?? null,
    lat,
    lng,
    status: f.status,
    project_id: project_id ?? null,
    power_kw: power_kw ?? null,
    clearance_m: clearance_m ?? null,
    has_basecamp: f.has_basecamp,
    has_water: f.has_water,
    verification_status: f.verification_status,
    zbedep: f.zbedep,
    photos: f.photos as string[],
    checklist: f.checklist as string[],
    notes: notes ?? null,
    extra,
  };
}

/** Convierte lo leído de Supabase (puede traer nulos o tipos laxos) en una fila canónica. */
export function filaDesdeSupabase(bruto: unknown): FilaLocation | null {
  const f = objeto(bruto);
  const aNumero = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const lat = aNumero(f.lat);
  const lng = aNumero(f.lng);
  if (typeof f.id !== "string" || typeof f.title !== "string" || lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    id: f.id,
    title: f.title,
    category: typeof f.category === "string" ? f.category : null,
    district: typeof f.district === "string" ? f.district : null,
    address: typeof f.address === "string" ? f.address : null,
    municipality: typeof f.municipality === "string" ? f.municipality : null,
    lat,
    lng,
    status: typeof f.status === "string" ? f.status : "PROPUESTA",
    project_id: typeof f.project_id === "string" ? f.project_id : null,
    power_kw: aNumero(f.power_kw),
    clearance_m: aNumero(f.clearance_m),
    has_basecamp: f.has_basecamp === true,
    has_water: f.has_water === true,
    verification_status: typeof f.verification_status === "string" ? f.verification_status : "estimado",
    zbedep: f.zbedep === true,
    photos: Array.isArray(f.photos) ? f.photos.filter((x): x is string => typeof x === "string") : [],
    checklist: Array.isArray(f.checklist) ? f.checklist.filter((x): x is string => typeof x === "string") : [],
    notes: typeof f.notes === "string" ? f.notes : null,
    extra: objeto(f.extra),
  };
}
