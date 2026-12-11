// Historial de actividad de una ficha (INTERNO): cambios de estado, permisos, presupuesto, envíos a jornada y galería.
// Vive en locations.extra.gestion.historial. Nunca sale del equipo de gestión: lib/privacidad.ts solo deja pasar claves de
// una lista blanca y esta no está en ella, así que invitados, ?vista=cliente y el Dossier de cliente no la reciben.
import { parseImporte, type GestionLocalizacion } from "./gestion-localizacion";
import { PERMISO_ESTADOS } from "./propiedad-permisos";
import { etiquetaEstadoTramite, etiquetaOrganismo, leerTramite } from "./tramite-permiso";
import { leerCostes } from "./costes-localizacion";
import { leerCoverSet } from "./cover-sets";
import { leerSecuencias } from "./secuencias-localizacion";
import { etiquetaNivel, leerRadar } from "./epoca-anacronismos";
import { CHECKLIST_CIERRE, etiquetaEstadoFianza, leerCierre, type EstadoFianza } from "./cierre-localizacion";
import { etiquetaContrato, etiquetaPoliza, leerDocumental, type EstadoContrato, type EstadoPoliza } from "./estado-documental";
import { etiquetaPrioridad, leerPrioridad } from "./prioridad-candidato";

export type TipoHistorial = "estado" | "permiso" | "presupuesto" | "jornada" | "galeria" | "cover" | "secuencias" | "epoca" | "cierre" | "prioridad" | "cliente";

export interface EntradaHistorial {
  /** Instante del cambio (ISO). */
  t: string;
  tipo: TipoHistorial;
  /** Texto ya redactado para mostrar. */
  texto: string;
  /** Quién lo hizo (nombre visible del usuario), si se conoce. */
  autor?: string;
  /** Campo que cambió; sirve para agrupar ráfagas (teclear una tarifa no genera una entrada por letra). */
  campo?: string;
  antes?: string;
  despues?: string;
}

export type NuevaEntrada = Omit<EntradaHistorial, "t" | "autor">;

export const MAX_ENTRADAS_HISTORIAL = 40;
export const MAX_TEXTO_HISTORIAL = 160;
/** Los cambios seguidos del mismo campo y de la misma persona dentro de esta ventana se funden en uno. */
export const VENTANA_AGRUPAR_MS = 10 * 60_000;

const TIPOS: readonly TipoHistorial[] = ["estado", "permiso", "presupuesto", "jornada", "galeria", "cover", "secuencias", "epoca", "cierre", "prioridad", "cliente"];
const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);
const recortar = (valor: unknown, max: number) => (typeof valor === "string" ? valor.trim().slice(0, max) : "");
const fechaIso = (valor: unknown) => typeof valor === "string" && /^\d{4}-\d{2}-\d{2}T/.test(valor) && !Number.isNaN(Date.parse(valor));

/** Normaliza lo guardado: solo tipos conocidos, textos recortados y a lo sumo MAX_ENTRADAS_HISTORIAL entradas, de la más antigua a la más nueva. */
export function leerHistorial(valor: unknown): EntradaHistorial[] {
  if (!Array.isArray(valor)) return [];
  const salida: EntradaHistorial[] = [];
  for (const bruta of valor) {
    if (!esObjeto(bruta) || !fechaIso(bruta.t) || !TIPOS.includes(bruta.tipo as TipoHistorial)) continue;
    const texto = recortar(bruta.texto, MAX_TEXTO_HISTORIAL);
    if (!texto) continue;
    const entrada: EntradaHistorial = { t: bruta.t as string, tipo: bruta.tipo as TipoHistorial, texto };
    const autor = recortar(bruta.autor, 40);
    if (autor) entrada.autor = autor;
    const campo = recortar(bruta.campo, 40);
    if (campo) entrada.campo = campo;
    if (typeof bruta.antes === "string") entrada.antes = bruta.antes.slice(0, 80);
    if (typeof bruta.despues === "string") entrada.despues = bruta.despues.slice(0, 80);
    salida.push(entrada);
  }
  return salida.sort((a, b) => Date.parse(a.t) - Date.parse(b.t)).slice(-MAX_ENTRADAS_HISTORIAL);
}

/** Une dos historiales (el local y el que llega de otro dispositivo) sin repetir entradas. */
export function fusionarHistorial(a: unknown, b: unknown): EntradaHistorial[] {
  const vistas = new Set<string>();
  const unidas: EntradaHistorial[] = [];
  for (const entrada of [...leerHistorial(a), ...leerHistorial(b)]) {
    const clave = `${entrada.t}|${entrada.tipo}|${entrada.texto}`;
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    unidas.push(entrada);
  }
  return leerHistorial(unidas);
}

// ---------- Redacción de los cambios ----------

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
const importe = (texto: string) => {
  const numero = parseImporte(texto);
  return numero === null ? "—" : euros.format(numero);
};
const fecha = (valor: string) => (valor ? valor.split("-").reverse().join("/") : "—");
const permisoLegado = (id: string) => PERMISO_ESTADOS.find(([clave]) => clave === id)?.[1] ?? "—";

interface DefinicionCampo {
  tipo: TipoHistorial;
  etiqueta: string;
  formato: (valor: string) => string;
  /** Sin valores: «Referencia de expediente actualizada». */
  sinValores?: boolean;
  /** Redacción propia a partir de los valores guardados (los campos compuestos, como secuencias o el radar de época). */
  redactar?: (antes: string, despues: string) => string;
}

/** Huella corta de un contenido: detecta que algo cambió sin copiar el texto al historial. */
function huella(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i += 1) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const numeroDe = (valor: string, posicion: number) => Number(valor.split("|")[posicion]) || 0;

const CAMPOS: Record<string, DefinicionCampo> = {
  "tramite.estado": { tipo: "permiso", etiqueta: "Permiso", formato: (v) => etiquetaEstadoTramite(v) || "—" },
  "tramite.organismo": { tipo: "permiso", etiqueta: "Organismo tramitador", formato: (v) => etiquetaOrganismo(v) || "—" },
  "tramite.fechaLimite": { tipo: "permiso", etiqueta: "Fecha límite del permiso", formato: fecha },
  "tramite.expediente": { tipo: "permiso", etiqueta: "Referencia de expediente", formato: (v) => v || "—", sinValores: true },
  "tramite.fechaPresentacion": { tipo: "permiso", etiqueta: "Presentado en sede", formato: fecha },
  "tramite.plazoHabiles": { tipo: "permiso", etiqueta: "Plazo legal estimado", formato: (v) => (v ? `${v} días hábiles` : "—") },
  "tramite.ayuntamiento": { tipo: "permiso", etiqueta: "Oficina tramitadora", formato: (v) => v || "—" },
  permisoEstado: { tipo: "permiso", etiqueta: "Permiso", formato: permisoLegado },
  tarifaRodaje: { tipo: "presupuesto", etiqueta: "Tarifa de rodaje", formato: importe },
  tarifaMontaje: { tipo: "presupuesto", etiqueta: "Tarifa de montaje", formato: importe },
  "costes.tasas": { tipo: "presupuesto", etiqueta: "Tasas y vía pública", formato: importe },
  "costes.fianza": { tipo: "presupuesto", etiqueta: "Fianza", formato: importe },
  "costes.extra": { tipo: "presupuesto", etiqueta: "Costes extra", formato: importe },
  "cover.apta": {
    tipo: "cover",
    etiqueta: "Cover Set",
    formato: (v) => v,
    redactar: (_antes, despues) => (despues ? "Cover Set: marcada como apta" : "Cover Set: ya no figura como apta"),
  },
  "cover.planB": {
    tipo: "cover",
    etiqueta: "Plan B",
    formato: (v) => v,
    redactar: (antes, despues) => (!antes ? "Plan B vinculado" : !despues ? "Plan B quitado" : "Plan B cambiado"),
  },
  secuencias: {
    tipo: "secuencias",
    etiqueta: "Secuencias",
    formato: (v) => v,
    redactar: (antes, despues) => {
      const a = numeroDe(antes, 0);
      const d = numeroDe(despues, 0);
      return a === d ? `Secuencias editadas (${d})` : `Secuencias: ${a} → ${d}`;
    },
  },
  anacronismos: {
    tipo: "epoca",
    etiqueta: "Radar de época",
    formato: (v) => v,
    redactar: (antes, despues) => {
      const [nivelA = "", , corregirA = "0"] = antes.split("|");
      const [nivelD = "", , corregirD = "0"] = despues.split("|");
      const nivel = (valor: string) => etiquetaNivel(valor as Parameters<typeof etiquetaNivel>[0]);
      if (nivelA !== nivelD) return `Época: ${nivel(nivelA)} → ${nivel(nivelD)}`;
      if (corregirA !== corregirD) return `Radar de época: ${corregirD} por corregir`;
      return "Radar de época actualizado";
    },
  },
  "cierre.fianza": {
    tipo: "cierre",
    etiqueta: "Estado de la fianza",
    formato: (v) => (v ? etiquetaEstadoFianza(v as EstadoFianza) : "—"),
  },
  "cierre.checklist": {
    tipo: "cierre",
    etiqueta: "Acta de cierre",
    formato: (v) => v,
    redactar: (_antes, despues) => `Acta de cierre: ${numeroDe(despues, 0)}/${CHECKLIST_CIERRE.length} puntos`,
  },
  "cierre.incidencias": {
    tipo: "cierre",
    etiqueta: "Incidencias de cierre",
    formato: (v) => v,
    redactar: (_antes, despues) => (despues.startsWith("1|") ? "Incidencias de cierre actualizadas" : "Incidencias de cierre borradas"),
  },
  "documental.contrato": { tipo: "cierre", etiqueta: "Contrato", formato: (v) => etiquetaContrato(v as EstadoContrato) },
  "documental.poliza": { tipo: "cierre", etiqueta: "Póliza / RC", formato: (v) => etiquetaPoliza(v as EstadoPoliza) },
  prioridad: {
    tipo: "prioridad",
    etiqueta: "Prioridad",
    formato: (v) => etiquetaPrioridad(leerPrioridad(v)),
  },
};

function textoDeCambio(campo: string, antes: string, despues: string): string {
  const definicion = CAMPOS[campo];
  if (!definicion) return "";
  if (definicion.redactar) return definicion.redactar(antes, despues);
  if (definicion.sinValores) return `${definicion.etiqueta} ${despues ? "actualizada" : "borrada"}`;
  return `${definicion.etiqueta}: ${definicion.formato(antes)} → ${definicion.formato(despues)}`;
}

/** Valor de cada campo vigilado, como texto. */
function valoresVigilados(gestion: Partial<GestionLocalizacion> | undefined): Record<string, string> {
  const tramite = leerTramite(gestion?.tramite);
  const costes = leerCostes(gestion?.costes);
  const cover = leerCoverSet(gestion?.coverSet);
  const secuencias = leerSecuencias(gestion?.secuencias);
  const radar = leerRadar(gestion?.anacronismos);
  const cierre = leerCierre(gestion?.cierre);
  return {
    "tramite.estado": tramite.estado ?? "",
    "tramite.organismo": tramite.organismo ?? "",
    "tramite.fechaLimite": tramite.fechaLimite ?? "",
    "tramite.expediente": tramite.expediente ?? "",
    "tramite.fechaPresentacion": tramite.fechaPresentacion ?? "",
    "tramite.plazoHabiles": tramite.plazoHabiles ? String(tramite.plazoHabiles) : "",
    "tramite.ayuntamiento": tramite.ayuntamiento ?? "",
    permisoEstado: gestion?.permisoEstado ?? "",
    tarifaRodaje: (gestion?.tarifaRodaje ?? "").trim(),
    tarifaMontaje: (gestion?.tarifaMontaje ?? "").trim(),
    "costes.tasas": costes.tasas ?? "",
    "costes.fianza": costes.fianza ?? "",
    "costes.extra": costes.extra ?? "",
    "cover.apta": cover.apta ? "sí" : "",
    "cover.planB": cover.planB?.id ?? "",
    secuencias: `${secuencias.length}|${huella(JSON.stringify(secuencias))}`,
    anacronismos: `${radar.nivel}|${radar.aFavor.length}|${radar.corregir.length}|${huella(JSON.stringify(radar))}`,
    "cierre.fianza": cierre.fianza,
    "cierre.checklist": `${cierre.checklist.length}|${huella(cierre.checklist.join(","))}`,
    "cierre.incidencias": `${cierre.incidencias.trim() ? 1 : 0}|${huella(cierre.incidencias)}`,
    "documental.contrato": leerDocumental(gestion?.documental).contrato,
    "documental.poliza": leerDocumental(gestion?.documental).poliza,
    prioridad: leerPrioridad(gestion?.prioridad),
  };
}

export interface CambioDetectado {
  campo: string;
  antes: string;
  despues: string;
}

/** Cambios de permiso y presupuesto entre dos versiones de la gestión de una ficha. */
export function cambiosDeGestion(antes: Partial<GestionLocalizacion> | undefined, despues: Partial<GestionLocalizacion> | undefined): CambioDetectado[] {
  const a = valoresVigilados(antes);
  const d = valoresVigilados(despues);
  const cambios = Object.keys(CAMPOS).flatMap((campo) => (a[campo] === d[campo] ? [] : [{ campo, antes: a[campo], despues: d[campo] }]));
  // El estado antiguo del permiso se deriva del trámite: si el trámite cambió, no se cuenta dos veces.
  return cambios.some((c) => c.campo.startsWith("tramite.")) ? cambios.filter((c) => c.campo !== "permisoEstado") : cambios;
}

export interface ContextoHistorial {
  ahora: Date;
  autor?: string;
}

/** Añade una entrada, fundiéndola con la anterior si es el mismo campo y la misma persona dentro de la ventana. */
export function registrarEntrada(historial: unknown, nueva: NuevaEntrada, contexto: ContextoHistorial): EntradaHistorial[] {
  const lista = leerHistorial(historial);
  const t = contexto.ahora.toISOString();
  const autor = contexto.autor?.trim().slice(0, 40) || undefined;
  const texto = nueva.texto.trim().slice(0, MAX_TEXTO_HISTORIAL);
  if (!texto) return lista;
  const entrada: EntradaHistorial = { ...nueva, texto, t, ...(autor ? { autor } : {}) };

  if (nueva.campo) {
    for (let i = lista.length - 1; i >= 0; i -= 1) {
      const previa = lista[i];
      if (previa.campo !== nueva.campo) continue;
      if (previa.autor !== autor || contexto.ahora.getTime() - Date.parse(previa.t) > VENTANA_AGRUPAR_MS) break;
      // Ráfaga del mismo campo: se conserva el valor de partida y se actualiza el de llegada.
      const antes = previa.antes ?? nueva.antes;
      const resto = [...lista.slice(0, i), ...lista.slice(i + 1)];
      // Si el valor final vuelve al de partida, no hay nada que contar.
      if (antes !== undefined && nueva.despues !== undefined && antes === nueva.despues && CAMPOS[nueva.campo]?.sinValores !== true) return resto;
      const redactado = antes !== undefined && nueva.despues !== undefined ? textoDeCambio(nueva.campo, antes, nueva.despues) : "";
      return leerHistorial([...resto, { ...entrada, antes, texto: redactado || texto }]);
    }
  }
  return leerHistorial([...lista, entrada]);
}

/** Historial resultante de aplicar un cambio de gestión (permisos y presupuesto) sobre `antes`. */
export function historialTrasCambioGestion(antes: Partial<GestionLocalizacion> | undefined, cambios: Partial<GestionLocalizacion>, contexto: ContextoHistorial): EntradaHistorial[] {
  let historial: unknown = antes?.historial;
  for (const cambio of cambiosDeGestion(antes, { ...antes, ...cambios })) {
    const texto = textoDeCambio(cambio.campo, cambio.antes, cambio.despues);
    if (!texto) continue;
    // Del expediente solo se anota que cambió: su número no se copia al historial.
    const oculto = CAMPOS[cambio.campo].sinValores === true;
    const marca = (valor: string) => (oculto ? (valor ? "sí" : "") : valor);
    historial = registrarEntrada(historial, { tipo: CAMPOS[cambio.campo].tipo, texto, campo: cambio.campo, antes: marca(cambio.antes), despues: marca(cambio.despues) }, contexto);
  }
  return leerHistorial(historial);
}

export const entradaDeEstado = (antes: string, despues: string, etiquetar: (estado: string) => string): NuevaEntrada => ({
  tipo: "estado",
  texto: `Estado: ${etiquetar(antes)} → ${etiquetar(despues)}`,
  campo: "estado",
  antes,
  despues,
});

export const entradaDeJornada = (titulo: string, fechaJornada: string): NuevaEntrada => ({
  tipo: "jornada",
  texto: `Enviada a la jornada «${titulo.trim().slice(0, 60) || "Jornada"}»${fechaJornada ? ` (${fecha(fechaJornada)})` : ""}`,
});

/** Qué cambió entre dos listas de fotos: añadidas, quitadas, nueva portada o nuevo orden. Vacío si no cambió nada. */
export function entradasDeGaleria(antes: readonly string[], despues: readonly string[]): NuevaEntrada[] {
  const conjuntoAntes = new Set(antes);
  const conjuntoDespues = new Set(despues);
  const anadidas = despues.filter((foto) => !conjuntoAntes.has(foto)).length;
  const quitadas = antes.filter((foto) => !conjuntoDespues.has(foto)).length;
  const plural = (n: number, uno: string, varias: string) => `${n} ${n === 1 ? uno : varias}`;
  const entradas: NuevaEntrada[] = [];
  if (anadidas > 0) entradas.push({ tipo: "galeria", texto: `Galería: ${plural(anadidas, "foto añadida", "fotos añadidas")}` });
  if (quitadas > 0) entradas.push({ tipo: "galeria", texto: `Galería: ${plural(quitadas, "foto quitada", "fotos quitadas")}` });
  if (anadidas === 0 && quitadas === 0) {
    // Mismas fotos: solo puede haber cambiado el orden (la primera es la portada).
    if (antes.length === despues.length && antes.some((foto, i) => foto !== despues[i])) {
      entradas.push({ tipo: "galeria", texto: antes[0] !== despues[0] ? "Galería: portada cambiada" : "Galería: fotos reordenadas", campo: "galeria.orden" });
    }
  }
  return entradas;
}

/** `cambios` listos para guardar: si alteran permisos o presupuesto, llevan además el historial actualizado. */
export function cambiosConHistorial(antes: Partial<GestionLocalizacion> | undefined, cambios: Partial<GestionLocalizacion>, contexto: ContextoHistorial): Partial<GestionLocalizacion> {
  if (cambiosDeGestion(antes, { ...antes, ...cambios }).length === 0) return cambios;
  return { ...cambios, historial: historialTrasCambioGestion(antes, cambios, contexto) };
}

/** Gestión local con las entradas añadidas al historial. */
export function gestionConEntradas(actual: Partial<GestionLocalizacion> | undefined, entradas: readonly NuevaEntrada[], contexto: ContextoHistorial): Partial<GestionLocalizacion> {
  if (entradas.length === 0) return actual ?? {};
  return { ...actual, historial: entradas.reduce<EntradaHistorial[]>((historial, entrada) => registrarEntrada(historial, entrada, contexto), leerHistorial(actual?.historial)) };
}
