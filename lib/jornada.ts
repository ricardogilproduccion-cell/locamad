// Planificador de scouting: varias jornadas por proyecto, cada una con sus paradas en orden.
// Se guarda en localStorage y en public.hojas_jornada sin cambiar el esquema: una fila por proyecto, y el documento
// completo ({ version: 2, jornadas, borradas }) dentro de la columna jsonb `paradas`.

import { formatearKm, trasladoUrbano } from "./direccion";
import { diagnosticoEntorno } from "./entorno-rodaje";
import { calcularLuzSolar, fechaIsoMadrid, formatoHoraMadrid } from "./solar";
import type { MotivoPlazo } from "./plazos-tramitacion";
import { PERMISO_ESTADOS, PERMISO_TIPOS } from "./propiedad-permisos";
import { etiquetaOrganismo, evaluarTramite, leerTramite, permisoResuelto, tramiteSegunPermiso } from "./tramite-permiso";
import type { ResumenCroquisCompacto } from "./croquis-logistico";
import type { ResumenSecuenciasCompacto } from "./secuencias-localizacion";
import { leerOrdenOpcional, type OrdenJornada } from "./orden-jornada";
import type { ContextoCover } from "./cover-sets";

export const DURACION_POR_DEFECTO_MIN = 45;
export const HORA_INICIO_POR_DEFECTO = "09:00";
export const MAX_PARADAS = 30;
const MAX_JORNADAS_PLAN = 40;
const MAX_NOTA = 500;
/** Longitud máxima de los datos operativos de set (punto de carga, base) y de las instrucciones de acceso. */
export const MAX_DATO_OPERATIVO = 200;
export const MAX_ACCESO = 500;
const MAX_TITULO = 80;
// Marca de las jornadas convertidas desde el formato antiguo: cualquier edición posterior gana.
const ANTIGUA = "1970-01-01T00:00:00.000Z";

export interface ParadaRuta {
  /** Id de la localización. */
  id: string;
  /** Hora de llegada fijada ("HH:MM"); null = calculada a partir de la anterior. */
  llegada: string | null;
  duracionMin: number;
  nota: string;
  /**
   * DATOS OPERATIVOS DE SET (INTERNOS: solo equipo de gestión; planDeConsulta los vacía para invitados y no existen en vista de cliente).
   * Hora prevista de convocatoria del equipo en la localización ("HH:MM"), punto de carga/descarga, base de producción y
   * acceso / estacionamiento de vehículos técnicos.
   */
  convocatoria: string | null;
  cargaDescarga: string;
  baseProd: string;
  acceso: string;
}

export interface Jornada {
  id: string;
  titulo: string;
  /** YYYY-MM-DD */
  fecha: string;
  /** Hora de la primera parada cuando no tiene una fijada. */
  horaInicio: string;
  paradas: ParadaRuta[];
  /** Localización que hace de base de producción de la jornada (origen y regreso de la ruta). INTERNO. */
  baseId: string | null;
  /**
   * Datos de la Orden de Rodaje / Call Sheet (convocatoria general, punto de encuentro, hospital, contactos…). INTERNO:
   * planDeConsulta lo quita para invitados y no existe en vista de cliente. Ausente si no se ha rellenado nada.
   */
  orden?: OrdenJornada;
  /** Instante del último cambio (ISO): al sincronizar gana la versión más reciente de cada jornada. */
  actualizada: string;
}

export interface PlanProyecto {
  jornadas: Jornada[];
  /** Jornadas eliminadas y cuándo, para que no reaparezcan desde otro dispositivo. */
  borradas: Record<string, string>;
}

export const planVacio = (): PlanProyecto => ({ jornadas: [], borradas: {} });

// ---------------------------------------------------------------- Lectura y validación
const objeto = (valor: unknown): Record<string, unknown> =>
  typeof valor === "object" && valor !== null && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};

const ID = /^[A-Za-z0-9_-]{1,100}$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const fechaValida = (valor: unknown) => (typeof valor === "string" && FECHA.test(valor) && !Number.isNaN(Date.parse(`${valor}T12:00:00Z`)) ? valor : null);
const instante = (valor: unknown) => (typeof valor === "string" && !Number.isNaN(Date.parse(valor)) ? new Date(valor).toISOString() : ANTIGUA);
const texto = (valor: unknown, maximo: number) => (typeof valor === "string" ? valor.trim().slice(0, maximo) : "");
const duracion = (valor: unknown) =>
  typeof valor === "number" && Number.isFinite(valor) ? Math.min(480, Math.max(5, Math.round(valor))) : DURACION_POR_DEFECTO_MIN;

function leerParada(bruto: unknown): ParadaRuta | null {
  const p = objeto(bruto);
  if (typeof p.id !== "string" || !ID.test(p.id)) return null;
  return {
    id: p.id,
    llegada: typeof p.llegada === "string" && HORA.test(p.llegada) ? p.llegada : null,
    duracionMin: duracion(p.duracionMin),
    nota: typeof p.nota === "string" ? p.nota.slice(0, MAX_NOTA) : "",
    convocatoria: typeof p.convocatoria === "string" && HORA.test(p.convocatoria) ? p.convocatoria : null,
    cargaDescarga: texto(p.cargaDescarga, MAX_DATO_OPERATIVO),
    baseProd: texto(p.baseProd, MAX_DATO_OPERATIVO),
    acceso: texto(p.acceso, MAX_ACCESO),
  };
}

function leerJornada(bruto: unknown): Jornada | null {
  const j = objeto(bruto);
  const fecha = fechaValida(j.fecha);
  if (typeof j.id !== "string" || !ID.test(j.id) || !fecha) return null;
  const vistas = new Set<string>();
  const paradas = (Array.isArray(j.paradas) ? j.paradas : [])
    .map(leerParada)
    .filter((parada): parada is ParadaRuta => parada !== null && !vistas.has(parada.id) && Boolean(vistas.add(parada.id)))
    .slice(0, MAX_PARADAS);
  const orden = leerOrdenOpcional(j.orden);
  return {
    id: j.id,
    titulo: typeof j.titulo === "string" ? j.titulo.slice(0, MAX_TITULO) : "",
    fecha,
    horaInicio: typeof j.horaInicio === "string" && HORA.test(j.horaInicio) ? j.horaInicio : HORA_INICIO_POR_DEFECTO,
    paradas,
    baseId: typeof j.baseId === "string" && ID.test(j.baseId) ? j.baseId : null,
    actualizada: instante(j.actualizada),
    // Al final, igual que al añadirla a una jornada en memoria: así mismoPlan no ve diferencias de orden de claves.
    ...(orden ? { orden } : {}),
  };
}

const ordenarJornadas = (jornadas: Jornada[]) => jornadas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));

export function leerPlan(bruto: unknown): PlanProyecto {
  const plan = objeto(bruto);
  const borradas: Record<string, string> = {};
  for (const [id, cuando] of Object.entries(objeto(plan.borradas))) {
    if (ID.test(id) && typeof cuando === "string" && !Number.isNaN(Date.parse(cuando))) borradas[id] = new Date(cuando).toISOString();
  }
  const jornadas = (Array.isArray(plan.jornadas) ? plan.jornadas : []).map(leerJornada).filter((j): j is Jornada => j !== null);
  return { jornadas: ordenarJornadas(jornadas).slice(-MAX_JORNADAS_PLAN), borradas };
}

const ORDEN_FRANJAS_ANTIGUAS = ["manana", "mediodia", "tarde", "noche"];
const INICIO_FRANJA_ANTIGUA = ["09:00", "13:00", "16:30", "19:30"];

/** Hoja antigua por franjas ({ fecha, visitaMin, paradas: { id: { franja, orden, nota } } }) como una jornada más. */
export function planDesdeHojaAntigua(bruto: unknown): PlanProyecto {
  const hoja = objeto(bruto);
  const paradas = Object.entries(objeto(hoja.paradas))
    .map(([id, valor]) => ({ id, franja: ORDEN_FRANJAS_ANTIGUAS.indexOf(String(objeto(valor).franja)), datos: objeto(valor) }))
    .filter((p) => ID.test(p.id) && p.franja >= 0)
    .sort((a, b) => a.franja - b.franja || Number(a.datos.orden ?? 0) - Number(b.datos.orden ?? 0));
  if (paradas.length === 0) return planVacio();
  return leerPlan({
    jornadas: [
      {
        id: "inicial",
        titulo: "Jornada de scouting",
        fecha: fechaValida(hoja.fecha) ?? fechaIsoMadrid(),
        horaInicio: INICIO_FRANJA_ANTIGUA[paradas[0].franja],
        paradas: paradas.map((p) => ({ id: p.id, llegada: null, duracionMin: hoja.visitaMin, nota: p.datos.nota })),
        baseId: null,
        actualizada: ANTIGUA,
      },
    ],
  });
}

/** Planes guardados en el navegador o en una copia de seguridad (clave: id de proyecto o "todos"). */
export function leerPlanes(bruto: unknown, leer: (valor: unknown) => PlanProyecto = leerPlan): Record<string, PlanProyecto> {
  const resultado: Record<string, PlanProyecto> = {};
  for (const [clave, valor] of Object.entries(objeto(bruto))) {
    const plan = leer(valor);
    if (plan.jornadas.length > 0 || Object.keys(plan.borradas).length > 0) resultado[clave.slice(0, 100)] = plan;
  }
  return resultado;
}

// ---------------------------------------------------------------- Sincronización
export const documentoDePlan = (plan: PlanProyecto) => ({ version: 2, jornadas: plan.jornadas, borradas: plan.borradas });

/** Contenido de la columna `paradas`: el documento actual o la hoja antigua de una sola jornada. */
export function planDesdeFila(fila: { fecha?: unknown; visita_min?: unknown; paradas?: unknown }): PlanProyecto {
  const documento = objeto(fila.paradas);
  return documento.version === 2 ? leerPlan(documento) : planDesdeHojaAntigua({ fecha: fila.fecha, visitaMin: fila.visita_min, paradas: documento });
}

/** Une dos versiones jornada a jornada: gana la más reciente y se respetan las eliminadas. */
export function fusionarPlanes(a: PlanProyecto, b: PlanProyecto): PlanProyecto {
  const borradas = { ...a.borradas };
  for (const [id, cuando] of Object.entries(b.borradas)) if (!borradas[id] || cuando > borradas[id]) borradas[id] = cuando;
  const porId = new Map<string, Jornada>();
  for (const jornada of [...a.jornadas, ...b.jornadas]) {
    const actual = porId.get(jornada.id);
    if (!actual || jornada.actualizada > actual.actualizada) porId.set(jornada.id, jornada);
  }
  const vivas = [...porId.values()].filter((j) => !(borradas[j.id] && borradas[j.id] >= j.actualizada));
  return { jornadas: ordenarJornadas(vivas), borradas };
}

export const mismoPlan = (a: PlanProyecto, b: PlanProyecto) => JSON.stringify(documentoDePlan(a)) === JSON.stringify(documentoDePlan(b));

// ---------------------------------------------------------------- Edición
const ahora = () => new Date().toISOString();

/** Quita una localización de todas las jornadas del plan (al eliminarla). Devuelve el mismo plan si no estaba. */
export function quitarLocalizacionDePlan(plan: PlanProyecto, localizacionId: string): PlanProyecto {
  if (!plan.jornadas.some((jornada) => jornada.paradas.some((parada) => parada.id === localizacionId))) return plan;
  const instante = ahora();
  return {
    ...plan,
    jornadas: plan.jornadas.map((jornada) =>
      jornada.paradas.some((parada) => parada.id === localizacionId)
        ? { ...jornada, paradas: jornada.paradas.filter((parada) => parada.id !== localizacionId), actualizada: instante }
        : jornada,
    ),
  };
}

export const nuevaJornada = (titulo: string, fecha: string): Jornada => ({
  id: `j-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  titulo: titulo.trim().slice(0, MAX_TITULO) || "Jornada de scouting",
  fecha: fechaValida(fecha) ?? fechaIsoMadrid(),
  horaInicio: HORA_INICIO_POR_DEFECTO,
  paradas: [],
  baseId: null,
  actualizada: ahora(),
});

/** Guarda la jornada (nueva o cambiada) marcando el momento del cambio. */
export function guardarJornada(plan: PlanProyecto, jornada: Jornada): PlanProyecto {
  const marcada = { ...jornada, actualizada: ahora() };
  return { ...plan, jornadas: ordenarJornadas([...plan.jornadas.filter((j) => j.id !== jornada.id), marcada]) };
}

export const eliminarJornada = (plan: PlanProyecto, id: string): PlanProyecto => ({
  jornadas: plan.jornadas.filter((j) => j.id !== id),
  borradas: { ...plan.borradas, [id]: ahora() },
});

export function anadirParadas(jornada: Jornada, ids: readonly string[]): Jornada {
  const presentes = new Set(jornada.paradas.map((p) => p.id));
  const nuevas = [...new Set(ids)].filter((id) => !presentes.has(id)).map((id) => ({ id, llegada: null, duracionMin: DURACION_POR_DEFECTO_MIN, nota: "", convocatoria: null, cargaDescarga: "", baseProd: "", acceso: "" }));
  return { ...jornada, paradas: [...jornada.paradas, ...nuevas].slice(0, MAX_PARADAS) };
}

export const quitarParada = (jornada: Jornada, id: string): Jornada => ({ ...jornada, paradas: jornada.paradas.filter((p) => p.id !== id) });

export const cambiarParada = (jornada: Jornada, id: string, cambios: Partial<ParadaRuta>): Jornada => ({
  ...jornada,
  paradas: jornada.paradas.map((p) => (p.id === id ? { ...p, ...cambios } : p)),
});

/** Lleva la parada de la posición `desde` a la posición `hasta`. */
export function moverParada(jornada: Jornada, desde: number, hasta: number): Jornada {
  if (desde === hasta || desde < 0 || hasta < 0 || desde >= jornada.paradas.length || hasta >= jornada.paradas.length) return jornada;
  const paradas = [...jornada.paradas];
  const [movida] = paradas.splice(desde, 1);
  paradas.splice(hasta, 0, movida);
  return { ...jornada, paradas };
}

// ---------------------------------------------------------------- Cálculo de la ruta
export interface LocalizacionJornada {
  id: string;
  nombre: string;
  tipoEspacio: string;
  direccion: string;
  distrito: string;
  municipio: string;
  latitud: number;
  longitud: number;
  esZbedepCentro: boolean;
  aparcamientoSer: string | null;
  parquePatrimonio?: boolean;
  /** Contacto y permiso (datos internos de producción). */
  contacto: string;
  telefono: string;
  email: string;
  permisoEstado: string;
  permisoTipo: string;
  permisoFecha: string;
  /**
   * Datos operativos para preparar la jornada (estado, potencia, gálibo, base, permiso, visita, contacto). Son INTERNOS:
   * solo se rellenan para quien gestiona; invitados y vista de cliente no los reciben.
   */
  operativa?: {
    estado: string;
    potenciaKw: number | null;
    galiboM: number | null;
    baseProd: boolean;
    motivoPermiso: MotivoPlazo;
    verificacion: string;
    tieneContacto: boolean;
    /** Trámite del permiso (organismo, estado, expediente y fecha límite). INTERNO. */
    tramite?: unknown;
    /** Puntos y metros del croquis logístico de la localización (ver lib/croquis-logistico.ts). INTERNO. */
    croquis?: ResumenCroquisCompacto;
    /** Secuencias y ambientación asignadas a la localización (ver lib/secuencias-localizacion.ts). INTERNO. */
    secuencias?: ResumenSecuenciasCompacto;
    /** Logística de rodaje de la ficha, como respaldo de lo escrito en la parada (pase operativo). INTERNO. */
    logistica?: { cargaDescarga: string; parkingBase: string };
    /** Plan B / Cover Set de la localización, con distancia y permiso (ver lib/cover-sets.ts). INTERNO. */
    cover?: ContextoCover;
  };
}

export interface AvisoRuta {
  tono: "alerta" | "aviso";
  texto: string;
}

export interface ParadaCalculada {
  parada: ParadaRuta;
  /** null si la localización ya no está en el catálogo de este dispositivo. */
  loc: LocalizacionJornada | null;
  /** Minutos desde medianoche. */
  llegada: number;
  fin: number;
  /** Traslado desde la parada anterior con coordenadas (null en la primera). */
  traslado: { km: number; minutos: number } | null;
  /** Id de la parada desde la que se mide ese traslado. */
  desdeId: string | null;
  avisos: AvisoRuta[];
}

export const aMinutos = (hora: string) => {
  const [h, m] = hora.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 9 * 60;
};
export const hhmm = (minutos: number) => `${String(Math.floor(minutos / 60) % 24).padStart(2, "0")}:${String(Math.round(minutos) % 60).padStart(2, "0")}`;

export const tieneCoordenadas = <T extends { latitud: number; longitud: number }>(l: T | null): l is T =>
  l !== null && Number.isFinite(l.latitud) && Number.isFinite(l.longitud) && !(l.latitud === 0 && l.longitud === 0);

const minutosDe = (fecha: Date | null | undefined) => (fecha ? aMinutos(formatoHoraMadrid(fecha)) : null);

/** Ocaso (minutos) en un punto y una fecha, o null si no se puede calcular. */
export const ocasoEn = (latitud: number, longitud: number, fecha: string) => minutosDe(calcularLuzSolar(latitud, longitud, fecha)?.sunset);

/** El trámite de una parada según la regla única del permiso (trámite y campo antiguo). */
const tramiteDeParada = (loc: LocalizacionJornada) => tramiteSegunPermiso({ tramite: loc.operativa?.tramite, permisoEstado: loc.permisoEstado });

/** Paradas cuyo permiso pide atención. Un denegado la pide, pero no cuenta como «fuera de plazo». */
export function permisosPorAtender(paradas: readonly { loc: LocalizacionJornada | null }[]) {
  const conAviso = paradas.flatMap(({ loc }) => {
    if (!loc?.operativa) return [];
    const mostrado = tramiteDeParada(loc);
    const alerta = evaluarTramite(mostrado);
    return alerta.requiereAtencion ? [{ loc, alerta, denegado: leerTramite(mostrado).estado === "denegado" }] : [];
  });
  return {
    paradas: conAviso,
    vencidos: conAviso.filter((c) => !c.denegado && c.alerta.nivel === "vencido").length,
    denegados: conAviso.filter((c) => c.denegado).length,
  };
}

const fechaDiaMes = (fecha: string) => fecha.split("-").reverse().join("/");

/** Línea de permiso de la hoja de jornada. Con el permiso resuelto no se imprime ninguna fecha límite. */
export function lineaPermiso(loc: LocalizacionJornada): string {
  const tramite = leerTramite(loc.operativa?.tramite);
  const mostrado = tramiteDeParada(loc);
  const alerta = evaluarTramite(mostrado);
  const resuelto = permisoResuelto({ tramite: loc.operativa?.tramite, permisoEstado: loc.permisoEstado });
  const yaDicho = resuelto === "denegado" && loc.permisoEstado === "DENEGADO";
  return [
    PERMISO_ESTADOS.find(([id]) => id === loc.permisoEstado)?.[1] ?? "Sin registrar",
    PERMISO_TIPOS.find(([id]) => id === loc.permisoTipo)?.[1],
    etiquetaOrganismo(tramite.organismo) || null,
    tramite.expediente ? `exp. ${tramite.expediente}` : null,
    !resuelto && loc.permisoFecha ? `límite ${fechaDiaMes(loc.permisoFecha)}` : null,
    alerta.requiereAtencion && !yaDicho ? `⚠ ${alerta.texto}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function avisosDe(loc: LocalizacionJornada, fecha: string, llegada: number, fin: number): AvisoRuta[] {
  const avisos: AvisoRuta[] = [];
  const entorno = diagnosticoEntorno(
    { ...loc, distritoBarrio: loc.distrito, afeccionTrafico: null },
    loc.parquePatrimonio,
  );
  // Permiso de rodaje pendiente o fuera de plazo (solo hay datos operativos para quien gestiona).
  if (loc.operativa) {
    const alerta = evaluarTramite(tramiteDeParada(loc));
    if (alerta.requiereAtencion) avisos.push({ tono: alerta.nivel === "vencido" || alerta.nivel === "urgente" ? "alerta" : "aviso", texto: alerta.texto });
  }
  if (entorno.zbedep) avisos.push({ tono: "alerta", texto: `ZBEDEP ${entorno.zbedep}: gestionar el acceso de vehículos.` });
  if (entorno.interiorM30 || entorno.aparcamiento) avisos.push({ tono: "aviso", texto: entorno.aparcamiento ?? "Zona SER (interior M-30): aparcamiento regulado." });
  if (entorno.parque || entorno.patrimonioManual) avisos.push({ tono: "aviso", texto: `${entorno.parque ?? "Parque / patrimonio histórico"}: requiere autorización específica.` });
  if (tieneCoordenadas(loc)) {
    const luz = calcularLuzSolar(loc.latitud, loc.longitud, fecha);
    const ocaso = minutosDe(luz?.sunset);
    const orto = minutosDe(luz?.sunrise);
    const dorada = minutosDe(luz?.goldenHourEvening.inicio);
    if (ocaso !== null && llegada >= ocaso) avisos.push({ tono: "alerta", texto: `Llegas con el sol ya puesto (ocaso ${hhmm(ocaso)}).` });
    else if (orto !== null && llegada < orto) avisos.push({ tono: "aviso", texto: `Llegas antes del amanecer (${hhmm(orto)}).` });
    else if (dorada !== null && ocaso !== null && fin > dorada && llegada < ocaso) avisos.push({ tono: "aviso", texto: `Coincide con la hora dorada (${hhmm(dorada)}–${hhmm(ocaso)}).` });
  }
  return avisos;
}

/** Horarios, traslados y avisos de una jornada, en el orden de sus paradas. */
export function calcularRuta(jornada: Jornada, localizaciones: readonly LocalizacionJornada[]): ParadaCalculada[] {
  const porId = new Map(localizaciones.map((l) => [l.id, l]));
  const resultado: ParadaCalculada[] = [];
  let libreDesde: number | null = null;
  let anterior: LocalizacionJornada | null = null;

  for (const parada of jornada.paradas) {
    const loc = porId.get(parada.id) ?? null;
    const traslado: ParadaCalculada["traslado"] = anterior && tieneCoordenadas(loc) ? trasladoUrbano(anterior, loc) : null;
    const posible: number = libreDesde === null ? aMinutos(jornada.horaInicio) : libreDesde + (traslado?.minutos ?? 0);
    const llegada: number = parada.llegada ? aMinutos(parada.llegada) : posible;
    const fin = llegada + parada.duracionMin;
    const avisos: AvisoRuta[] = loc ? avisosDe(loc, jornada.fecha, llegada, fin) : [];
    const convocatoria = parada.convocatoria ? aMinutos(parada.convocatoria) : null;
    if (convocatoria !== null && llegada > convocatoria) {
      avisos.unshift({ tono: "alerta", texto: `Convocatoria a las ${hhmm(convocatoria)}: llegas a las ${hhmm(llegada)}, después de la hora prevista.` });
    }
    if (libreDesde !== null && llegada < posible) {
      avisos.unshift({ tono: "alerta", texto: `No llegas a las ${hhmm(llegada)}: contando el traslado, no antes de las ${hhmm(posible)}.` });
    }
    resultado.push({ parada, loc, llegada, fin, traslado, desdeId: traslado ? (anterior?.id ?? null) : null, avisos });
    libreDesde = fin;
    if (tieneCoordenadas(loc)) anterior = loc;
  }
  return resultado;
}

// ---------------------------------------------------------------- Alertas logísticas de un vistazo
/** Altura libre mínima para entrar con camiones (coincide con el filtro «Gálibo ≥ 4 m»). */
export const GALIBO_CAMION_M = 4;

export type TipoAlerta = "zbedep" | "galibo" | "potencia" | "permiso";

export interface AlertaLogistica {
  tipo: TipoAlerta;
  /** alerta = hay que actuar; aviso = falta confirmar; ok = resuelto. */
  nivel: "alerta" | "aviso" | "ok";
  /** Texto breve para la insignia ("ZBEDEP", "Gálibo 3.2 m", "kW sin confirmar", "Permiso vencido"). */
  corto: string;
  texto: string;
}

const numeroCorto = (valor: number) => String(Math.round(valor * 100) / 100);

/**
 * Lo que condiciona la logística de una parada: ZBEDEP, gálibo, potencia y permiso. ZBEDEP sale de datos públicos; el resto
 * (gálibo, kW, permiso) viene de `operativa`, que solo existe para el equipo de gestión: sin ella no se emite nada de eso.
 */
export function alertasLogisticas(loc: LocalizacionJornada | null): AlertaLogistica[] {
  if (!loc) return [];
  const alertas: AlertaLogistica[] = [];
  const entorno = diagnosticoEntorno({ ...loc, distritoBarrio: loc.distrito, afeccionTrafico: null }, loc.parquePatrimonio);
  if (entorno.zbedep || loc.esZbedepCentro) {
    alertas.push({ tipo: "zbedep", nivel: "alerta", corto: "ZBEDEP", texto: `ZBEDEP ${entorno.zbedep ?? "Distrito Centro"}: gestionar el acceso de los vehículos.` });
  }
  const o = loc.operativa;
  if (!o) return alertas;

  if (o.galiboM === null) alertas.push({ tipo: "galibo", nivel: "aviso", corto: "Gálibo sin medir", texto: "Gálibo sin medir: confirmar el acceso de camiones." });
  else if (o.galiboM < GALIBO_CAMION_M) alertas.push({ tipo: "galibo", nivel: "alerta", corto: `Gálibo ${numeroCorto(o.galiboM)} m`, texto: `Gálibo de ${numeroCorto(o.galiboM)} m: no entran camiones de ${GALIBO_CAMION_M} m.` });
  else alertas.push({ tipo: "galibo", nivel: "ok", corto: `Gálibo ${numeroCorto(o.galiboM)} m`, texto: `Gálibo de ${numeroCorto(o.galiboM)} m: acceso de camiones posible.` });

  if (o.potenciaKw === null) alertas.push({ tipo: "potencia", nivel: "aviso", corto: "kW sin confirmar", texto: "Potencia eléctrica sin confirmar." });
  else alertas.push({ tipo: "potencia", nivel: "ok", corto: `${numeroCorto(o.potenciaKw)} kW`, texto: `Potencia disponible: ${numeroCorto(o.potenciaKw)} kW.` });

  const gestion = { tramite: o.tramite, permisoEstado: loc.permisoEstado };
  const resuelto = permisoResuelto(gestion);
  const tramite = evaluarTramite(tramiteDeParada(loc));
  if (resuelto === "denegado") {
    alertas.push({ tipo: "permiso", nivel: "alerta", corto: "Permiso denegado", texto: "El permiso de rodaje está denegado." });
  } else if (resuelto === "concedido") {
    if (loc.permisoEstado === "CONDICIONADO") alertas.push({ tipo: "permiso", nivel: "aviso", corto: "Permiso condicionado", texto: "Permiso concedido con condiciones." });
    else alertas.push({ tipo: "permiso", nivel: "ok", corto: "Permiso aprobado", texto: "Permiso de rodaje aprobado." });
  } else if (tramite.requiereAtencion) {
    const critico = tramite.nivel === "vencido" || tramite.nivel === "urgente";
    alertas.push({ tipo: "permiso", nivel: critico ? "alerta" : "aviso", corto: tramite.nivel === "vencido" ? "Permiso vencido" : tramite.nivel === "urgente" ? "Permiso urgente" : "Permiso pendiente", texto: tramite.texto });
  } else if (["PENDIENTE", "EN_TRAMITE"].includes(loc.permisoEstado)) {
    alertas.push({ tipo: "permiso", nivel: "aviso", corto: "Permiso pendiente", texto: "Permiso de rodaje en gestión." });
  } else {
    alertas.push({ tipo: "permiso", nivel: "aviso", corto: "Permiso sin registrar", texto: "Todavía no hay permiso registrado." });
  }
  return alertas;
}

export interface ResumenAlertas {
  /** Paradas con al menos una alerta (o aviso) de cada tipo. */
  alertas: Record<TipoAlerta, number>;
  avisos: Record<TipoAlerta, number>;
  /** Paradas sin ninguna alerta ni aviso. */
  limpias: number;
  total: number;
}

const porTipo = (): Record<TipoAlerta, number> => ({ zbedep: 0, galibo: 0, potencia: 0, permiso: 0 });

export function resumenAlertas(paradas: readonly Pick<ParadaCalculada, "loc">[]): ResumenAlertas {
  const resumen: ResumenAlertas = { alertas: porTipo(), avisos: porTipo(), limpias: 0, total: paradas.length };
  for (const { loc } of paradas) {
    const lista = alertasLogisticas(loc);
    for (const a of lista) {
      if (a.nivel === "alerta") resumen.alertas[a.tipo] += 1;
      else if (a.nivel === "aviso") resumen.avisos[a.tipo] += 1;
    }
    if (!lista.some((a) => a.nivel !== "ok")) resumen.limpias += 1;
  }
  return resumen;
}

export interface TramoRuta {
  km: number;
  minutos: number;
}

export interface ResumenRutaJornada {
  /** Base → primera parada, y última parada → base (null si no hay base o falta alguna coordenada). */
  salida: TramoRuta | null;
  regreso: TramoRuta | null;
  /** Kilómetros y minutos en coche de toda la jornada, incluidos los tramos con la base. */
  km: number;
  minutosCoche: number;
  /** Minutos desde medianoche a los que hay que salir de la base y a los que se vuelve a ella. */
  salidaBase: number | null;
  regresoBase: number | null;
}

/** Totales de la jornada con la base de producción como origen y regreso (si hay base con coordenadas). */
export function resumenRutaJornada(paradas: readonly ParadaCalculada[], base: LocalizacionJornada | null): ResumenRutaJornada {
  const entreParadas = { km: paradas.reduce((suma, p) => suma + (p.traslado?.km ?? 0), 0), minutos: paradas.reduce((suma, p) => suma + (p.traslado?.minutos ?? 0), 0) };
  const conCoordenadas = paradas.filter((p) => tieneCoordenadas(p.loc));
  const primera = conCoordenadas[0];
  const ultima = conCoordenadas[conCoordenadas.length - 1];
  const salida = tieneCoordenadas(base) && primera?.loc && tieneCoordenadas(primera.loc) ? trasladoUrbano(base, primera.loc) : null;
  const regreso = tieneCoordenadas(base) && ultima?.loc && tieneCoordenadas(ultima.loc) ? trasladoUrbano(ultima.loc, base) : null;
  return {
    salida,
    regreso,
    km: entreParadas.km + (salida?.km ?? 0) + (regreso?.km ?? 0),
    minutosCoche: entreParadas.minutos + (salida?.minutos ?? 0) + (regreso?.minutos ?? 0),
    salidaBase: salida && primera ? primera.llegada - salida.minutos : null,
    regresoBase: regreso && ultima ? ultima.fin + regreso.minutos : null,
  };
}

// ---------------------------------------------------------------- Google Maps
/** Puntos por enlace (origen + intermedios + destino): Google admite 9 intermedios, y 3 en navegadores móviles. */
export const PUNTOS_POR_ENLACE = 11;
export const PUNTOS_POR_ENLACE_MOVIL = 5;

type Punto = { latitud: number; longitud: number };

/** URL oficial de indicaciones. Con un solo punto, la ruta parte de la ubicación del dispositivo. */
export function urlRutaGoogle(puntos: readonly Punto[]) {
  const texto = (p: Punto) => `${p.latitud},${p.longitud}`;
  const parametros = new URLSearchParams({ api: "1", travelmode: "driving" });
  if (puntos.length > 1) parametros.set("origin", texto(puntos[0]));
  parametros.set("destination", texto(puntos[puntos.length - 1]));
  const intermedios = puntos.slice(1, -1);
  if (intermedios.length > 0) parametros.set("waypoints", intermedios.map(texto).join("|"));
  return `https://www.google.com/maps/dir/?${parametros.toString()}`;
}

/** Reparte la ruta en tramos encadenados (cada uno empieza donde termina el anterior). */
export function tramosRuta<T>(puntos: readonly T[], maximo: number): T[][] {
  if (puntos.length <= maximo) return puntos.length > 0 ? [[...puntos]] : [];
  const tramos: T[][] = [];
  for (let inicio = 0; inicio < puntos.length - 1; inicio += maximo - 1) tramos.push(puntos.slice(inicio, inicio + maximo));
  return tramos;
}

// ---------------------------------------------------------------- Texto
export const fechaLargaJornada = (fecha: string, locale = "es-ES") => {
  const d = new Date(`${fecha}T12:00:00`);
  return Number.isNaN(d.getTime()) ? fecha : d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};

/** Hoja de ruta en texto para WhatsApp o correo del equipo. */
export function textoJornada(proyecto: string, jornada: Jornada, paradas: readonly ParadaCalculada[], opciones: { interno?: boolean } = {}): string {
  const interno = opciones.interno ?? true;
  const lineas = [`HOJA DE RUTA · ${jornada.titulo}`, `${proyecto} · ${fechaLargaJornada(jornada.fecha)}`, ""];
  paradas.forEach((p, i) => {
    if (p.traslado) lineas.push(`   ↓ ${p.traslado.minutos} min · ${formatearKm(p.traslado.km)}`);
    lineas.push(`${i + 1}. ${hhmm(p.llegada)}–${hhmm(p.fin)} · ${p.loc?.nombre ?? "Localización no disponible"}`);
    if (p.loc) {
      lineas.push(`   ${p.loc.direccion}${p.loc.distrito ? ` (${p.loc.distrito})` : ""}`);
      const contacto = interno ? [p.loc.contacto, p.loc.telefono].filter(Boolean).join(" · ") : "";
      if (contacto) lineas.push(`   Contacto: ${contacto}`);
    }
    if (interno) {
      if (p.parada.convocatoria) lineas.push(`   Convocatoria: ${p.parada.convocatoria}`);
      if (p.parada.cargaDescarga) lineas.push(`   Carga / descarga: ${p.parada.cargaDescarga}`);
      if (p.parada.baseProd) lineas.push(`   Base de producción: ${p.parada.baseProd}`);
      if (p.parada.acceso) lineas.push(`   Acceso y estacionamiento: ${p.parada.acceso}`);
      const secuencias = p.loc?.operativa?.secuencias;
      if (secuencias) {
        lineas.push(`   Secuencias: ${secuencias.frase}`);
        for (const linea of secuencias.lineas) lineas.push(`     · ${linea}`);
      }
      const cover = p.loc?.operativa?.cover;
      if (cover?.planB) {
        lineas.push(`   ${cover.planB.frase}`);
        for (const aviso of cover.planB.avisos) lineas.push(`     · ${aviso}`);
      } else if (cover && cover.esPlanBDe.length > 0) {
        lineas.push(`   Cover Set de: ${cover.esPlanBDe.map((d) => d.nombre).join(", ")}`);
      }
      const croquis = p.loc?.operativa?.croquis;
      if (croquis) {
        lineas.push(`   Croquis logístico: ${croquis.frase}`);
        for (const linea of croquis.lineas) lineas.push(`     · ${linea}`);
      }
    }
    for (const aviso of p.avisos) lineas.push(`   ⚠ ${aviso.texto}`);
    if (interno && p.parada.nota.trim()) lineas.push(`   Nota: ${p.parada.nota.trim()}`);
  });
  if (paradas.length === 0) lineas.push("(Sin paradas)");
  const puntos = paradas.map((p) => p.loc).filter(tieneCoordenadas);
  const tramos = tramosRuta(puntos, PUNTOS_POR_ENLACE_MOVIL);
  tramos.forEach((tramo, i) => lineas.push("", `${tramos.length > 1 ? `Ruta, tramo ${i + 1} de ${tramos.length}` : "Ruta"}: ${urlRutaGoogle(tramo)}`));
  return lineas.join("\n");
}
