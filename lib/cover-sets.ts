// Cover Sets / Planes B de contingencia (lluvia, viento, ruido): una localización interior o cubierta se marca «Apta como Cover Set»
// y cualquier localización exterior o expuesta se vincula a otra del proyecto como su «Plan B». El vínculo lleva una nota breve con las
// condiciones o el tiempo de activación. Lógica pura, sin navegador.
//
// Los datos viven en la gestión de la localización (extra.gestion.coverSet), dentro del JSONB existente. INTERNO: coverSet no está en la
// lista blanca de privacidad (lib/privacidad.ts), así que no sale para invitados, vista=cliente ni el Dossier de cliente.
import { formatearKm, trasladoUrbano } from "./direccion";
import { etiquetaPermisoCorta } from "./propiedad-permisos";
import { evaluarTramite, permisoResuelto, tramiteSegunPermiso } from "./tramite-permiso";

export const MAX_NOTA_COVER = 160;
/** Minutos de traslado a partir de los cuales se avisa de que el Plan B queda lejos. */
export const COVER_LEJOS_MIN = 45;

export interface PlanB {
  /** Id de la localización que hace de Plan B. */
  id: string;
  /** Condiciones o tiempo de activación («Si llueve antes de las 08:00», «Avisar 2 h antes»). */
  nota: string;
}

export interface CoverSet {
  /** Esta localización (interior o cubierta) puede hacer de Cover Set de otras. */
  apta: boolean;
  /** Plan B de esta localización (exterior o expuesta). */
  planB: PlanB | null;
}

export const COVER_VACIO: CoverSet = { apta: false, planB: null };

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);
const limpiarNota = (texto: unknown) => (typeof texto === "string" ? texto.replace(/\s+/g, " ").trim().slice(0, MAX_NOTA_COVER) : "");
const idValido = (valor: unknown): valor is string => typeof valor === "string" && valor.length > 0 && valor.length <= 100;

/** Normaliza lo que venga de almacenamiento o de una copia de seguridad. */
export function leerCoverSet(valor: unknown): CoverSet {
  if (!esObjeto(valor)) return COVER_VACIO;
  const plan = esObjeto(valor.planB) && idValido(valor.planB.id) ? { id: valor.planB.id, nota: limpiarNota(valor.planB.nota) } : null;
  return { apta: valor.apta === true, planB: plan };
}

export const marcarApta = (cover: CoverSet, apta: boolean): CoverSet => (cover.apta === apta ? cover : { ...cover, apta });

/** Vincula el Plan B. Una localización no puede ser su propio Plan B; al cambiar de destino se conserva la nota. */
export function vincularPlanB(cover: CoverSet, id: string, propioId: string): CoverSet {
  if (!idValido(id) || id === propioId) return cover;
  if (cover.planB?.id === id) return cover;
  return { ...cover, planB: { id, nota: cover.planB?.nota ?? "" } };
}

export function cambiarNotaPlanB(cover: CoverSet, nota: string): CoverSet {
  if (!cover.planB) return cover;
  const limpia = limpiarNota(nota);
  return limpia === cover.planB.nota ? cover : { ...cover, planB: { ...cover.planB, nota: limpia } };
}

export const quitarPlanB = (cover: CoverSet): CoverSet => (cover.planB ? { ...cover, planB: null } : cover);

// ---------------------------------------------------------------- Resolución contra el catálogo
/** Lo mínimo que se necesita de cada localización del proyecto para resolver los vínculos. */
export interface EntradaCover {
  id: string;
  nombre: string;
  /** NaN o null si la ficha está sin ubicar: no sirve para medir distancias. */
  latitud: number;
  longitud: number;
  sinUbicar?: boolean;
  /** Estado del permiso de la ficha ("APROBADO", "PENDIENTE"…) y trámite del permiso. */
  permisoEstado?: string;
  tramite?: unknown;
  /** gestion.coverSet tal cual está guardado. */
  coverSet?: unknown;
  /** Estado en el proyecto ("DESCARTADA"…), para no proponer un Plan B ya descartado. */
  estado?: string;
}

export type NivelPermisoCover = "ok" | "aviso" | "alerta";

export interface PermisoCover {
  etiqueta: string;
  nivel: NivelPermisoCover;
}

/** Estado del permiso de un Cover Set: lo que hay que saber para confiar en él. */
export function permisoDeCover(entrada: Pick<EntradaCover, "permisoEstado" | "tramite">): PermisoCover {
  const resuelto = permisoResuelto(entrada);
  if (resuelto === "denegado") return { etiqueta: "Permiso denegado", nivel: "alerta" };
  if (resuelto === "concedido" && entrada.permisoEstado !== "CONDICIONADO") return { etiqueta: "Permiso aprobado", nivel: "ok" };
  const tramite = evaluarTramite(tramiteSegunPermiso(entrada));
  if (tramite.requiereAtencion) return { etiqueta: tramite.texto, nivel: tramite.nivel === "vencido" || tramite.nivel === "urgente" ? "alerta" : "aviso" };
  const etiqueta = etiquetaPermisoCorta(entrada.permisoEstado);
  return etiqueta ? { etiqueta: `Permiso ${etiqueta.toLowerCase()}`, nivel: "aviso" } : { etiqueta: "Permiso sin registrar", nivel: "aviso" };
}

const ubicada = (e: EntradaCover) => !e.sinUbicar && Number.isFinite(e.latitud) && Number.isFinite(e.longitud) && !(e.latitud === 0 && e.longitud === 0);

/** Distancia y tiempo estimado en vehículo entre dos localizaciones, o null si falta alguna ubicación. */
export function trasladoEntre(a: EntradaCover, b: EntradaCover): { km: number; minutos: number } | null {
  return ubicada(a) && ubicada(b) ? trasladoUrbano(a, b) : null;
}

export interface ResumenPlanB {
  id: string;
  nombre: string;
  nota: string;
  km: number | null;
  minutos: number | null;
  /** El destino está marcado como «Apta como Cover Set». */
  apta: boolean;
  permiso: PermisoCover;
  avisos: string[];
  /** Una línea lista para mostrar o imprimir. */
  frase: string;
}

export interface VinculoInverso {
  id: string;
  nombre: string;
  nota: string;
}

/** Todo lo que una localización tiene que ver con los Cover Sets: su Plan B y de quién es Plan B. */
export interface ContextoCover {
  planB: ResumenPlanB | null;
  /** El vínculo apunta a una localización que ya no está en el catálogo. */
  planBPerdido: boolean;
  esPlanBDe: VinculoInverso[];
}

const duracion = (minutos: number) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, "0")} min`);

function resumirPlanB(origen: EntradaCover, destino: EntradaCover, nota: string): ResumenPlanB {
  const traslado = trasladoEntre(origen, destino);
  const apta = leerCoverSet(destino.coverSet).apta;
  const permiso = permisoDeCover(destino);
  const avisos: string[] = [];
  if (!apta) avisos.push(`«${destino.nombre}» no está marcada como apta como Cover Set.`);
  if (!traslado) avisos.push("Sin ubicación en alguna de las dos fichas: distancia sin estimar.");
  else if (traslado.minutos >= COVER_LEJOS_MIN) avisos.push(`El Plan B queda a ${duracion(traslado.minutos)}: activarlo con antelación.`);
  if (permiso.nivel === "alerta") avisos.push(`Plan B con el permiso en riesgo: ${permiso.etiqueta.toLowerCase()}.`);
  else if (permiso.nivel === "aviso") avisos.push(`${permiso.etiqueta} en el Plan B: confirmarlo antes de depender de él.`);
  const partes = [
    `Plan B: ${destino.nombre}`,
    traslado ? `${formatearKm(traslado.km)} · ≈ ${duracion(traslado.minutos)}` : "distancia sin estimar",
    permiso.etiqueta,
  ];
  if (nota) partes.push(nota);
  return { id: destino.id, nombre: destino.nombre, nota, km: traslado?.km ?? null, minutos: traslado?.minutos ?? null, apta, permiso, avisos, frase: partes.join(" · ") };
}

/** Vínculos de una localización con el catálogo; undefined si no tiene ninguno (nada que mostrar). */
export function contextoCover(id: string, catalogo: readonly EntradaCover[]): ContextoCover | undefined {
  const origen = catalogo.find((e) => e.id === id);
  if (!origen) return undefined;
  const cover = leerCoverSet(origen.coverSet);
  const destino = cover.planB ? catalogo.find((e) => e.id === cover.planB?.id) : undefined;
  const esPlanBDe = catalogo
    .filter((e) => e.id !== id && leerCoverSet(e.coverSet).planB?.id === id)
    .map((e) => ({ id: e.id, nombre: e.nombre, nota: leerCoverSet(e.coverSet).planB?.nota ?? "" }));
  const planBPerdido = Boolean(cover.planB && !destino);
  if (!cover.planB && esPlanBDe.length === 0) return undefined;
  return { planB: cover.planB && destino ? resumirPlanB(origen, destino, cover.planB.nota) : null, planBPerdido, esPlanBDe };
}

export interface CandidatoPlanB {
  id: string;
  nombre: string;
  apta: boolean;
  km: number | null;
  minutos: number | null;
  permiso: PermisoCover;
}

/** Localizaciones que se pueden elegir como Plan B: primero las marcadas como aptas y, dentro de cada grupo, las más cercanas. */
export function candidatosPlanB(id: string, catalogo: readonly EntradaCover[]): CandidatoPlanB[] {
  const origen = catalogo.find((e) => e.id === id);
  if (!origen) return [];
  return catalogo
    .filter((e) => e.id !== id && e.estado !== "DESCARTADA")
    .map((e) => {
      const traslado = trasladoEntre(origen, e);
      return { id: e.id, nombre: e.nombre, apta: leerCoverSet(e.coverSet).apta, km: traslado?.km ?? null, minutos: traslado?.minutos ?? null, permiso: permisoDeCover(e) };
    })
    .sort((a, b) => Number(b.apta) - Number(a.apta) || (a.km ?? Infinity) - (b.km ?? Infinity) || a.nombre.localeCompare(b.nombre, "es"));
}

/** Aviso blando según el ámbito de la ficha (Interior / Exterior / Mixto): nunca bloquea, solo orienta. */
export function avisoAmbito(ambito: string | undefined, cover: CoverSet): string | null {
  if (ambito === "Exterior" && cover.apta) return "Esta ficha es exterior: márcala como Cover Set solo si dispone de una zona cubierta utilizable.";
  if (ambito === "Interior" && cover.planB) return "Esta ficha es interior: normalmente no necesita un Plan B de lluvia.";
  return null;
}

/** Quita el vínculo de las fichas que apuntan a una localización eliminada. Devuelve los ids de las fichas afectadas. */
export function fichasQueApuntanA(idEliminado: string, catalogo: readonly Pick<EntradaCover, "id" | "coverSet">[]): string[] {
  return catalogo.filter((e) => leerCoverSet(e.coverSet).planB?.id === idEliminado).map((e) => e.id);
}
