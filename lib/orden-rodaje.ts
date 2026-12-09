// Orden de Rodaje / Call Sheet Express: consolida en un solo documento la operativa de una Hoja de Jornada (paradas en orden
// cronológico, secuencias, croquis logístico de basecamp y camiones, ventana solar, seguridad y contactos).
// Lógica pura, sin navegador. INTERNO: lleva contactos y logística sensible; el llamador no la ofrece a invitados, en vista de
// cliente ni en el Dossier de cliente (y el servidor quita `jornada.orden` a quien solo consulta; ver lib/privacidad.ts).
import { avisosAccesoPase, enlaceMapas } from "./pase-operativo";
import { alertasLogisticas, fechaLargaJornada, hhmm, tieneCoordenadas, type Jornada, type LocalizacionJornada, type ParadaCalculada } from "./jornada";
import { ORDEN_VACIA, type ContactoOrden, type OrdenJornada } from "./orden-jornada";
import { calcularLuzSolar, formatoHoraMadrid, formatoTramo } from "./solar";
import type { MemoriaTecnica } from "./documentos-rodaje";
import type { ContextoCover } from "./cover-sets";

/** Teléfono único de emergencias en España y en toda la UE. */
export const TELEFONO_EMERGENCIAS = "112";

export interface ResumenLogistico {
  frase: string;
  lineas: string[];
}

export interface LuzOrden {
  amanecer: string;
  ocaso: string;
  mediodiaSolar: string;
  doradaManana: string;
  doradaTarde: string;
  azulTarde: string;
  /** Punto del que sale el cálculo (nombre del set o de la base). */
  referencia: string;
}

export interface SetOrden {
  numero: number;
  nombre: string;
  direccion: string;
  /** "08:30" y "10:00": horario previsto en el set. */
  llegada: string;
  fin: string;
  duracionMin: number;
  /** Convocatoria específica del set, si la hay. */
  convocatoria: string | null;
  gps: string | null;
  enlaceMapa: string | null;
  secuencias: ResumenLogistico | null;
  croquis: ResumenLogistico | null;
  /** Plan B / Cover Set del set (distancia y permiso) y, si el set es Cover de otros, de quién. */
  cover: ResumenLogistico | null;
  /** Carga y descarga, base y acceso del set. */
  logistica: string[];
  /** Potencia y gálibo. */
  tecnica: string;
  avisos: string[];
  /** Contacto del espacio (propiedad o responsable en el set). */
  contacto: string | null;
  nota: string;
}

export interface SeguridadOrden {
  puntoEncuentro: string;
  base: { nombre: string; direccion: string; enlaceMapa: string | null } | null;
  /** ZBEDEP, zona SER, parques, y accesos de vehículos técnicos. */
  restricciones: string[];
  contactos: ContactoOrden[];
  hospital: { nombre: string; direccion: string; telefono: string; enlaceMapa: string | null };
}

export interface OrdenRodaje {
  titulo: string;
  proyecto: string;
  productora: string;
  fecha: string;
  fechaLarga: string;
  dia: { numero: number; total: number; texto: string };
  convocatoriaGeneral: string | null;
  sets: SetOrden[];
  luz: LuzOrden | null;
  seguridad: SeguridadOrden;
  notas: string;
}

export interface EntradaOrdenRodaje {
  proyecto: string;
  jornada: Jornada;
  paradas: readonly ParadaCalculada[];
  base: LocalizacionJornada | null;
  /** Día de rodaje por posición de la jornada entre las del proyecto, si no hay uno escrito a mano. */
  posicion: { numero: number; total: number };
  /** Datos de la configuración de documentos (productora y responsable de localizaciones). */
  config?: { productora?: string; responsable?: string; telefono?: string };
}

/** Lugar de la jornada entre las del proyecto, por fecha: "Día 3 de 12". */
export function posicionDeJornada(jornadas: readonly Pick<Jornada, "id" | "fecha">[], id: string): { numero: number; total: number } {
  const ordenadas = [...jornadas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
  const indice = ordenadas.findIndex((j) => j.id === id);
  return { numero: indice >= 0 ? indice + 1 : 1, total: Math.max(1, ordenadas.length) };
}

const unico = <T,>(lista: readonly T[]) => [...new Set(lista)];
const limpio = (texto: string) => texto.replace(/\s+/g, " ").trim();

/** Enlace de búsqueda de hospitales con urgencias cerca de un punto, o del hospital escrito. */
export function enlaceHospital(hospital: { nombre: string; direccion: string }, cerca: { latitud: number; longitud: number } | null): string | null {
  const consulta = limpio([hospital.nombre, hospital.direccion].filter(Boolean).join(", "));
  if (consulta) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(consulta)}`;
  if (cerca) return `https://www.google.com/maps/search/hospital+urgencias/@${cerca.latitud.toFixed(6)},${cerca.longitud.toFixed(6)},14z`;
  return null;
}

function luzDelDia(fecha: string, referencia: LocalizacionJornada | null): LuzOrden | null {
  if (!tieneCoordenadas(referencia)) return null;
  const luz = calcularLuzSolar(referencia.latitud, referencia.longitud, fecha);
  if (!luz) return null;
  const hora = (d: Date | null) => (d ? formatoHoraMadrid(d) : "—");
  return {
    amanecer: hora(luz.sunrise),
    ocaso: hora(luz.sunset),
    mediodiaSolar: hora(luz.solarNoon),
    doradaManana: formatoTramo(luz.goldenHourMorning),
    doradaTarde: formatoTramo(luz.goldenHourEvening),
    azulTarde: formatoTramo(luz.blueHourEvening),
    referencia: referencia.nombre,
  };
}

/**
 * Plan B / Cover Set de un set para la Orden de Rodaje (la etiqueta «Plan B / Cover Set» la pone quien lo pinta): frase con la
 * distancia y el permiso del Plan B, y líneas con las condiciones y los avisos. Si el set es Cover de otros, también lo dice.
 */
export function resumenCoverOrden(cover: ContextoCover | undefined): ResumenLogistico | null {
  if (!cover) return null;
  const lineas: string[] = [];
  let frase: string;
  if (cover.planB) {
    frase = cover.planB.frase.replace(/^Plan B: /, "");
    lineas.push(...cover.planB.avisos);
  } else if (cover.planBPerdido) {
    frase = "el Plan B vinculado ya no está en el catálogo";
  } else {
    frase = `este set es el Plan B de ${cover.esPlanBDe.map((d) => d.nombre).join(", ")}`;
  }
  if (cover.planB || cover.planBPerdido) {
    for (const de of cover.esPlanBDe) lineas.push(`También es el Plan B de ${de.nombre}${de.nota ? ` (${de.nota})` : ""}.`);
  } else {
    for (const de of cover.esPlanBDe) if (de.nota) lineas.push(`${de.nombre}: ${de.nota}`);
  }
  return { frase, lineas };
}

/** Un set por parada, en orden cronológico (las llegadas fijadas a mano pueden alterar el orden de la lista). */
function setsDe(paradas: readonly ParadaCalculada[]): SetOrden[] {
  const ordenadas = paradas.map((p, indice) => ({ p, indice })).sort((a, b) => a.p.llegada - b.p.llegada || a.indice - b.indice);
  return ordenadas.map(({ p }, i) => {
    const loc = p.loc;
    const o = loc?.operativa;
    const conGps = tieneCoordenadas(loc);
    const logistica = [
      (p.parada.cargaDescarga || o?.logistica?.cargaDescarga) && `Carga y descarga: ${limpio(p.parada.cargaDescarga || o?.logistica?.cargaDescarga || "")}`,
      (p.parada.baseProd || o?.logistica?.parkingBase) && `Base / basecamp: ${limpio(p.parada.baseProd || o?.logistica?.parkingBase || "")}`,
      p.parada.acceso && `Acceso y estacionamiento: ${limpio(p.parada.acceso)}`,
    ].filter((linea): linea is string => Boolean(linea));
    const tecnica = o
      ? [o.potenciaKw !== null ? `Potencia ${o.potenciaKw} kW` : "Potencia sin confirmar", o.galiboM !== null ? `Gálibo ${o.galiboM} m` : "Gálibo sin medir"].join(" · ")
      : "";
    return {
      numero: i + 1,
      nombre: loc?.nombre ?? "Localización no disponible",
      direccion: loc ? [loc.direccion, loc.distrito || loc.municipio].filter(Boolean).join(" · ") : "",
      llegada: hhmm(p.llegada),
      fin: hhmm(p.fin),
      duracionMin: p.parada.duracionMin,
      convocatoria: p.parada.convocatoria,
      gps: conGps ? `${loc.latitud.toFixed(6)}, ${loc.longitud.toFixed(6)}` : null,
      enlaceMapa: conGps ? enlaceMapas(loc.latitud, loc.longitud) : null,
      secuencias: o?.secuencias ? { frase: o.secuencias.frase, lineas: [...o.secuencias.lineas] } : null,
      croquis: o?.croquis ? { frase: o.croquis.frase, lineas: [...o.croquis.lineas] } : null,
      cover: resumenCoverOrden(o?.cover),
      logistica,
      tecnica,
      avisos: unico(p.avisos.map((aviso) => aviso.texto)),
      contacto: loc && (loc.contacto || loc.telefono) ? [loc.contacto, loc.telefono].filter(Boolean).join(" · ") : null,
      nota: p.parada.nota.trim(),
    };
  });
}

function restriccionesDe(paradas: readonly ParadaCalculada[]): string[] {
  const lineas: string[] = [];
  for (const p of paradas) {
    const loc = p.loc;
    if (!loc) continue;
    const avisos = tieneCoordenadas(loc)
      ? avisosAccesoPase({
          nombre: loc.nombre,
          direccion: loc.direccion,
          distrito: loc.distrito,
          municipio: loc.municipio,
          latitud: loc.latitud,
          longitud: loc.longitud,
          esZbedepCentro: loc.esZbedepCentro,
          aparcamientoSer: loc.aparcamientoSer,
          parquePatrimonio: loc.parquePatrimonio,
        })
      : alertasLogisticas(loc).filter((a) => a.tipo === "zbedep").map((a) => a.texto);
    for (const aviso of avisos) lineas.push(`${loc.nombre}: ${aviso}`);
    const o = loc.operativa;
    if (o && o.galiboM !== null && o.galiboM < 4) lineas.push(`${loc.nombre}: gálibo de ${o.galiboM} m, no entran camiones de 4 m.`);
    if (p.parada.acceso.trim()) lineas.push(`${loc.nombre}: ${limpio(p.parada.acceso)}`);
  }
  return unico(lineas);
}

/** Monta la Orden de Rodaje de una jornada. */
export function construirOrdenRodaje(entrada: EntradaOrdenRodaje): OrdenRodaje {
  const { jornada, paradas, base, posicion, config } = entrada;
  const orden: OrdenJornada = { ...ORDEN_VACIA, ...(jornada.orden ?? {}) };
  const sets = setsDe(paradas);
  const primeraConGps = paradas.map((p) => p.loc).find(tieneCoordenadas) ?? null;
  const referenciaLuz = primeraConGps ?? (tieneCoordenadas(base) ? base : null);
  const numero = orden.numeroDia ?? posicion.numero;
  const total = Math.max(orden.totalDias ?? posicion.total, numero);

  // Convocatoria general: la escrita o, si no, la más temprana de las convocatorias de los sets.
  const convocatorias = paradas.flatMap((p) => (p.parada.convocatoria ? [p.parada.convocatoria] : [])).sort();
  const convocatoriaGeneral = orden.convocatoriaGeneral ?? convocatorias[0] ?? null;

  const contactos: ContactoOrden[] = [...orden.contactos];
  const responsable = config?.responsable?.trim() ?? "";
  const telefonoResponsable = config?.telefono?.trim() ?? "";
  if ((responsable || telefonoResponsable) && !contactos.some((c) => c.telefono === telefonoResponsable && c.nombre === responsable)) {
    contactos.unshift({ id: "config-responsable", nombre: responsable, rol: "Responsable de localizaciones", telefono: telefonoResponsable });
  }

  return {
    titulo: jornada.titulo.trim() || "Jornada de rodaje",
    proyecto: entrada.proyecto,
    productora: orden.productora || config?.productora?.trim() || "",
    fecha: jornada.fecha,
    fechaLarga: fechaLargaJornada(jornada.fecha),
    dia: { numero, total, texto: `Día ${numero} de ${total}` },
    convocatoriaGeneral,
    sets,
    luz: luzDelDia(jornada.fecha, referenciaLuz),
    seguridad: {
      puntoEncuentro: orden.puntoEncuentro,
      base: base ? { nombre: base.nombre, direccion: [base.direccion, base.distrito || base.municipio].filter(Boolean).join(" · "), enlaceMapa: tieneCoordenadas(base) ? enlaceMapas(base.latitud, base.longitud) : null } : null,
      restricciones: restriccionesDe(paradas),
      contactos,
      hospital: {
        nombre: orden.hospital,
        direccion: orden.hospitalDireccion,
        telefono: orden.hospitalTelefono,
        enlaceMapa: enlaceHospital({ nombre: orden.hospital, direccion: orden.hospitalDireccion }, referenciaLuz),
      },
    },
    notas: orden.notas,
  };
}

const lineaContacto = (c: ContactoOrden) => [c.nombre, c.rol && `(${c.rol})`, c.telefono].filter(Boolean).join(" ");

// ---------------------------------------------------------------- Texto plano (portapapeles)
/** Orden de Rodaje en texto, para pegar en WhatsApp o en un correo del equipo. */
export function textoOrdenRodaje(orden: OrdenRodaje): string {
  const l: string[] = [`ORDEN DE RODAJE · ${orden.titulo}`, [orden.proyecto, orden.productora].filter(Boolean).join(" · ")];
  l.push(`${orden.fechaLarga} · ${orden.dia.texto}`, `Convocatoria general: ${orden.convocatoriaGeneral ?? "por confirmar"}`);
  if (orden.luz) {
    l.push("", `LUZ DEL DÍA (${orden.luz.referencia})`, `Amanecer ${orden.luz.amanecer} · Ocaso ${orden.luz.ocaso}`, `Hora dorada: ${orden.luz.doradaManana} y ${orden.luz.doradaTarde}`);
  }
  l.push("", "SETS DEL DÍA");
  if (orden.sets.length === 0) l.push("(Sin sets)");
  for (const s of orden.sets) {
    l.push(`${s.numero}. ${s.llegada}–${s.fin} · ${s.nombre}`);
    if (s.direccion) l.push(`   ${s.direccion}`);
    if (s.gps) l.push(`   GPS ${s.gps}`);
    if (s.enlaceMapa) l.push(`   Mapa: ${s.enlaceMapa}`);
    if (s.convocatoria) l.push(`   Convocatoria: ${s.convocatoria}`);
    if (s.secuencias) l.push(`   Secuencias: ${s.secuencias.frase}`, ...s.secuencias.lineas.map((x) => `     · ${x}`));
    if (s.croquis) l.push(`   Croquis logístico: ${s.croquis.frase}`, ...s.croquis.lineas.map((x) => `     · ${x}`));
    if (s.cover) l.push(`   Plan B / Cover Set: ${s.cover.frase}`, ...s.cover.lineas.map((x) => `     · ${x}`));
    for (const x of s.logistica) l.push(`   ${x}`);
    if (s.tecnica) l.push(`   ${s.tecnica}`);
    for (const x of s.avisos) l.push(`   ⚠ ${x}`);
    if (s.contacto) l.push(`   Contacto: ${s.contacto}`);
    if (s.nota) l.push(`   Nota: ${s.nota}`);
  }
  const seg = orden.seguridad;
  l.push("", "SEGURIDAD Y LOGÍSTICA");
  if (seg.puntoEncuentro) l.push(`Punto de encuentro: ${seg.puntoEncuentro}`);
  if (seg.base) l.push(`Base principal: ${seg.base.nombre}${seg.base.direccion ? ` (${seg.base.direccion})` : ""}${seg.base.enlaceMapa ? ` ${seg.base.enlaceMapa}` : ""}`);
  for (const r of seg.restricciones) l.push(`⚠ ${r}`);
  const hospital = [seg.hospital.nombre, seg.hospital.direccion, seg.hospital.telefono].filter(Boolean).join(" · ");
  l.push(`Urgencias de referencia: ${hospital || "por confirmar"}`, `Emergencias: ${TELEFONO_EMERGENCIAS}`);
  if (seg.contactos.length > 0) l.push("Contactos clave:", ...seg.contactos.map((c) => `  - ${lineaContacto(c)}`));
  if (orden.notas) l.push("", `Notas: ${orden.notas}`);
  return l.filter((linea, i, todas) => !(linea === "" && todas[i - 1] === "")).join("\n");
}

// ---------------------------------------------------------------- Documento (PDF)
/** La Orden de Rodaje como documento de la familia de memorias y contratos, para generar el PDF. */
export function documentoOrdenRodaje(orden: OrdenRodaje): MemoriaTecnica {
  const secciones: MemoriaTecnica["secciones"] = [];
  secciones.push({
    titulo: "Datos de la jornada",
    filas: [
      ["Proyecto", orden.proyecto || "—"],
      ["Productora", orden.productora || "—"],
      ["Fecha", orden.fechaLarga],
      ["Día de rodaje", orden.dia.texto],
      ["Convocatoria general", orden.convocatoriaGeneral ?? "Por confirmar"],
    ],
  });
  if (orden.luz) {
    secciones.push({
      titulo: "Ventana solar del día",
      filas: [
        ["Amanecer / ocaso", `${orden.luz.amanecer} / ${orden.luz.ocaso}`],
        ["Hora dorada de la mañana", orden.luz.doradaManana],
        ["Hora dorada de la tarde", orden.luz.doradaTarde],
        ["Hora azul de la tarde", orden.luz.azulTarde],
        ["Mediodía solar", orden.luz.mediodiaSolar],
      ],
    });
  }
  for (const s of orden.sets) {
    const filas: Array<[string, string]> = [["Dirección", s.direccion || "—"]];
    if (s.gps) filas.push(["GPS", s.gps]);
    if (s.enlaceMapa) filas.push(["Mapa", s.enlaceMapa]);
    if (s.convocatoria) filas.push(["Convocatoria", s.convocatoria]);
    if (s.secuencias) filas.push(["Secuencias", [s.secuencias.frase, ...s.secuencias.lineas].join("\n")]);
    if (s.croquis) filas.push(["Croquis logístico", [s.croquis.frase, ...s.croquis.lineas].join("\n")]);
    if (s.cover) filas.push(["Plan B / Cover Set", [s.cover.frase, ...s.cover.lineas].join("\n")]);
    for (const x of s.logistica) {
      const corte = x.indexOf(": ");
      filas.push(corte > 0 ? [x.slice(0, corte), x.slice(corte + 2)] : ["Logística", x]);
    }
    if (s.tecnica) filas.push(["Datos técnicos", s.tecnica]);
    if (s.contacto) filas.push(["Contacto en el espacio", s.contacto]);
    if (s.nota) filas.push(["Nota", s.nota]);
    secciones.push({ titulo: `Set ${s.numero} · ${s.llegada}–${s.fin} · ${s.nombre}`, filas, ...(s.avisos.length > 0 ? { avisos: s.avisos } : {}) });
  }
  const seg = orden.seguridad;
  const filasSeguridad: Array<[string, string]> = [];
  if (seg.puntoEncuentro) filasSeguridad.push(["Punto de encuentro", seg.puntoEncuentro]);
  if (seg.base) filasSeguridad.push(["Base principal", `${seg.base.nombre}${seg.base.direccion ? ` (${seg.base.direccion})` : ""}`]);
  filasSeguridad.push(["Urgencias de referencia", [seg.hospital.nombre, seg.hospital.direccion, seg.hospital.telefono].filter(Boolean).join(" · ") || "Por confirmar"]);
  filasSeguridad.push(["Emergencias", TELEFONO_EMERGENCIAS]);
  for (const c of seg.contactos) filasSeguridad.push([c.rol || "Contacto", [c.nombre, c.telefono].filter(Boolean).join(" · ") || "—"]);
  secciones.push({ titulo: "Seguridad y logística crítica", filas: filasSeguridad, ...(seg.restricciones.length > 0 ? { avisos: seg.restricciones } : {}) });
  if (orden.notas) secciones.push({ titulo: "Notas", parrafos: [orden.notas] });
  return {
    titulo: `Orden de rodaje · ${orden.titulo}`,
    destinatario: "Equipo de producción · Documento interno",
    secciones,
    firma: "",
    sinFirma: true,
    pie: "Documento interno de producción: no compartir con terceros ajenos al equipo. Horarios de traslado estimados sin tráfico en tiempo real.",
  };
}
