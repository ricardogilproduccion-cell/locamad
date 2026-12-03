// Planificador de scouting: varias jornadas por proyecto, cada una con sus paradas en orden.
// Se guarda en localStorage y en public.hojas_jornada sin cambiar el esquema: una fila por proyecto, y el documento
// completo ({ version: 2, jornadas, borradas }) dentro de la columna jsonb `paradas`.

import { formatearKm, trasladoUrbano } from "./direccion";
import { diagnosticoEntorno } from "./entorno-rodaje";
import { calcularLuzSolar, fechaIsoMadrid, formatoHoraMadrid } from "./solar";
import type { MotivoPlazo } from "./plazos-tramitacion";
import { evaluarTramite } from "./tramite-permiso";

export const DURACION_POR_DEFECTO_MIN = 45;
export const HORA_INICIO_POR_DEFECTO = "09:00";
export const MAX_PARADAS = 30;
const MAX_JORNADAS_PLAN = 40;
const MAX_NOTA = 500;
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
}

export interface Jornada {
  id: string;
  titulo: string;
  /** YYYY-MM-DD */
  fecha: string;
  /** Hora de la primera parada cuando no tiene una fijada. */
  horaInicio: string;
  paradas: ParadaRuta[];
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
  return {
    id: j.id,
    titulo: typeof j.titulo === "string" ? j.titulo.slice(0, MAX_TITULO) : "",
    fecha,
    horaInicio: typeof j.horaInicio === "string" && HORA.test(j.horaInicio) ? j.horaInicio : HORA_INICIO_POR_DEFECTO,
    paradas,
    actualizada: instante(j.actualizada),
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
  const nuevas = [...new Set(ids)].filter((id) => !presentes.has(id)).map((id) => ({ id, llegada: null, duracionMin: DURACION_POR_DEFECTO_MIN, nota: "" }));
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

function avisosDe(loc: LocalizacionJornada, fecha: string, llegada: number, fin: number): AvisoRuta[] {
  const avisos: AvisoRuta[] = [];
  const entorno = diagnosticoEntorno(
    { ...loc, distritoBarrio: loc.distrito, afeccionTrafico: null },
    loc.parquePatrimonio,
  );
  // Permiso de rodaje pendiente o fuera de plazo (solo hay datos operativos para quien gestiona).
  if (loc.operativa?.tramite !== undefined) {
    const alerta = evaluarTramite(loc.operativa.tramite);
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
    if (libreDesde !== null && llegada < posible) {
      avisos.unshift({ tono: "alerta", texto: `No llegas a las ${hhmm(llegada)}: contando el traslado, no antes de las ${hhmm(posible)}.` });
    }
    resultado.push({ parada, loc, llegada, fin, traslado, desdeId: traslado ? (anterior?.id ?? null) : null, avisos });
    libreDesde = fin;
    if (tieneCoordenadas(loc)) anterior = loc;
  }
  return resultado;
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
export function textoJornada(proyecto: string, jornada: Jornada, paradas: readonly ParadaCalculada[]): string {
  const lineas = [`HOJA DE RUTA · ${jornada.titulo}`, `${proyecto} · ${fechaLargaJornada(jornada.fecha)}`, ""];
  paradas.forEach((p, i) => {
    if (p.traslado) lineas.push(`   ↓ ${p.traslado.minutos} min · ${formatearKm(p.traslado.km)}`);
    lineas.push(`${i + 1}. ${hhmm(p.llegada)}–${hhmm(p.fin)} · ${p.loc?.nombre ?? "Localización no disponible"}`);
    if (p.loc) {
      lineas.push(`   ${p.loc.direccion}${p.loc.distrito ? ` (${p.loc.distrito})` : ""}`);
      const contacto = [p.loc.contacto, p.loc.telefono].filter(Boolean).join(" · ");
      if (contacto) lineas.push(`   Contacto: ${contacto}`);
    }
    for (const aviso of p.avisos) lineas.push(`   ⚠ ${aviso.texto}`);
    if (p.parada.nota.trim()) lineas.push(`   Nota: ${p.parada.nota.trim()}`);
  });
  if (paradas.length === 0) lineas.push("(Sin paradas)");
  const puntos = paradas.map((p) => p.loc).filter(tieneCoordenadas);
  const tramos = tramosRuta(puntos, PUNTOS_POR_ENLACE_MOVIL);
  tramos.forEach((tramo, i) => lineas.push("", `${tramos.length > 1 ? `Ruta, tramo ${i + 1} de ${tramos.length}` : "Ruta"}: ${urlRutaGoogle(tramo)}`));
  return lineas.join("\n");
}
