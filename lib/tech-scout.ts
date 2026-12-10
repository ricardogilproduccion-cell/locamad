// Tech Scout: notas por departamento y checklist de viabilidad técnica. SOLO equipo interno.
// Se guardan en locations.extra.gestion (notasDepartamento, techScout) y NO están en las listas blancas de
// lib/privacidad.ts ni de lib/presentacion-cliente.ts: ni invitados, ni ?vista=cliente, ni el Dossier de cliente los reciben.
import type { GestionLocalizacion } from "./gestion-localizacion";
import { PERMISO_TIPOS, type PermisoTipo } from "./propiedad-permisos";

// ---------- Notas por departamento ----------

export const DEPARTAMENTOS_NOTAS = [
  { id: "direccion", etiqueta: "Dirección", ayuda: "Intención de puesta en escena, planos posibles, qué la hace valiosa" },
  { id: "fotografia", etiqueta: "Fotografía", ayuda: "Luz natural, orientación, necesidades de iluminación y ópticas" },
  { id: "arte", etiqueta: "Arte", ayuda: "Mobiliario a retirar, época, intervenciones y decoración" },
  { id: "produccion", etiqueta: "Producción / Sonido", ayuda: "Accesos, base, comedor, ruido ambiente y ventanas de silencio" },
] as const;

export type DepartamentoNota = (typeof DEPARTAMENTOS_NOTAS)[number]["id"];
export type NotasDepartamento = Partial<Record<DepartamentoNota, string>>;

export const MAX_NOTA_DEPARTAMENTO = 800;

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Solo departamentos conocidos y textos no vacíos. */
export function leerNotasDepartamento(valor: unknown): NotasDepartamento {
  if (!esObjeto(valor)) return {};
  const salida: NotasDepartamento = {};
  for (const { id } of DEPARTAMENTOS_NOTAS) {
    const texto = valor[id];
    if (typeof texto === "string" && texto.trim()) salida[id] = texto.slice(0, MAX_NOTA_DEPARTAMENTO);
  }
  return salida;
}

export function conNotaDepartamento(notas: unknown, id: DepartamentoNota, texto: string): NotasDepartamento {
  const copia: NotasDepartamento = { ...leerNotasDepartamento(notas) };
  if (texto.trim()) copia[id] = texto.slice(0, MAX_NOTA_DEPARTAMENTO);
  else delete copia[id];
  return copia;
}

export const hayNotasDepartamento = (notas: unknown) => Object.keys(leerNotasDepartamento(notas)).length > 0;

// ---------- Checklist de viabilidad ----------

export type EstadoViabilidad = "ok" | "revisar" | "no";

export const ESTADOS_VIABILIDAD: ReadonlyArray<{ id: EstadoViabilidad; etiqueta: string; tono: "verde" | "ambar" | "rojo" }> = [
  { id: "ok", etiqueta: "Viable", tono: "verde" },
  { id: "revisar", etiqueta: "A revisar", tono: "ambar" },
  { id: "no", etiqueta: "Problema", tono: "rojo" },
];

export const CHECKS_VIABILIDAD = [
  { id: "camiones", etiqueta: "Acceso de camiones y gálibo", ayuda: "Giro de calle, altura libre y espacio para tráileres" },
  { id: "corriente", etiqueta: "Toma de corriente o grupo electrógeno", ayuda: "Potencia disponible o sitio y tiro de manguera para el grupo" },
  { id: "ruido", etiqueta: "Ruido y sonido directo", ayuda: "Tráfico, terrazas, obras, rutas aéreas y control del silencio" },
  { id: "permiso", etiqueta: "Tipo de permiso requerido", ayuda: "Quién autoriza el rodaje en este emplazamiento" },
] as const;

export type CheckViabilidad = (typeof CHECKS_VIABILIDAD)[number]["id"];

// ---------- Visita técnica por departamento ----------

export const DEPARTAMENTOS_VISITA = [
  {
    id: "foto",
    etiqueta: "Fotografía / Eléctricos",
    puntos: [
      { id: "foto.sol", etiqueta: "Sol y orientación a la hora de rodaje" },
      { id: "foto.toma", etiqueta: "Toma eléctrica o sitio para el grupo" },
      { id: "foto.tiradas", etiqueta: "Cuadro accesible y tiradas de cable" },
    ],
  },
  {
    id: "sonido",
    etiqueta: "Sonido Directo",
    puntos: [
      { id: "sonido.ruido", etiqueta: "Ruido ambiente y tráfico a la hora de rodaje" },
      { id: "sonido.acustica", etiqueta: "Acústica y reverberación del interior" },
      { id: "sonido.fuentes", etiqueta: "Fuentes controlables (neveras, climatización, obras)" },
    ],
  },
  {
    id: "arte",
    etiqueta: "Arte / Ambientación",
    puntos: [
      { id: "arte.suelos", etiqueta: "Protección de suelos y paredes" },
      { id: "arte.patrimonio", etiqueta: "Elementos protegidos o de patrimonio" },
      { id: "arte.mobiliario", etiqueta: "Mobiliario a retirar y dónde guardarlo" },
    ],
  },
  {
    id: "accesos",
    etiqueta: "Localizaciones / Accesos",
    puntos: [
      { id: "accesos.corte", etiqueta: "Corte de calle, vado o reserva de estacionamiento" },
      { id: "accesos.carga", etiqueta: "Carga, descarga y paso de material" },
      { id: "accesos.base", etiqueta: "Base, aseos y comedor" },
    ],
  },
] as const;

const PUNTOS_VISITA: readonly string[] = DEPARTAMENTOS_VISITA.flatMap((d) => d.puntos.map((p) => p.id));

export interface TechScout {
  checks: Partial<Record<CheckViabilidad, EstadoViabilidad>>;
  permisoTipo?: PermisoTipo;
  /** Puntos ya verificados en la visita técnica (ids de DEPARTAMENTOS_VISITA, en su orden). */
  puntos?: string[];
}

const ESTADOS = new Set<string>(ESTADOS_VIABILIDAD.map((e) => e.id));
const TIPOS_PERMISO = new Set<string>(PERMISO_TIPOS.map(([id]) => id));

/** Normaliza lo guardado: solo checks y estados conocidos. */
export function leerTechScout(valor: unknown): TechScout {
  if (!esObjeto(valor)) return { checks: {} };
  const checks: TechScout["checks"] = {};
  const origen = esObjeto(valor.checks) ? valor.checks : {};
  for (const { id } of CHECKS_VIABILIDAD) {
    const estado = origen[id];
    if (typeof estado === "string" && ESTADOS.has(estado)) checks[id] = estado as EstadoViabilidad;
  }
  const salida: TechScout = { checks };
  if (typeof valor.permisoTipo === "string" && TIPOS_PERMISO.has(valor.permisoTipo)) salida.permisoTipo = valor.permisoTipo as PermisoTipo;
  if (Array.isArray(valor.puntos)) {
    const marcados = new Set(valor.puntos);
    const puntos = PUNTOS_VISITA.filter((id) => marcados.has(id));
    if (puntos.length > 0) salida.puntos = puntos;
  }
  return salida;
}

/** Marca o desmarca un punto de la visita técnica. */
export function conPunto(techScout: unknown, punto: string, verificado: boolean): TechScout {
  const actual = leerTechScout(techScout);
  const puntos = new Set(actual.puntos ?? []);
  if (verificado) puntos.add(punto);
  else puntos.delete(punto);
  return leerTechScout({ ...actual, puntos: [...puntos] });
}

export interface AvanceVisita {
  hechos: number;
  total: number;
  porcentaje: number;
  departamentos: { id: string; hechos: number; total: number; porcentaje: number }[];
}

const porciento = (hechos: number, total: number) => Math.round((hechos / total) * 100);

export function avanceVisita(techScout: unknown): AvanceVisita {
  const marcados = new Set(leerTechScout(techScout).puntos ?? []);
  const departamentos = DEPARTAMENTOS_VISITA.map((d) => {
    const hechos = d.puntos.filter((p) => marcados.has(p.id)).length;
    return { id: d.id, hechos, total: d.puntos.length, porcentaje: porciento(hechos, d.puntos.length) };
  });
  const hechos = departamentos.reduce((suma, d) => suma + d.hechos, 0);
  return { hechos, total: PUNTOS_VISITA.length, porcentaje: porciento(hechos, PUNTOS_VISITA.length), departamentos };
}

/** Pulsar el estado ya marcado lo quita. */
export function conCheck(techScout: unknown, id: CheckViabilidad, estado: EstadoViabilidad): TechScout {
  const actual = leerTechScout(techScout);
  const checks = { ...actual.checks };
  if (checks[id] === estado) delete checks[id];
  else checks[id] = estado;
  return { ...actual, checks };
}

export function conPermisoTipo(techScout: unknown, tipo: string): TechScout {
  const actual = leerTechScout(techScout);
  const { permisoTipo: _anterior, ...resto } = actual;
  void _anterior;
  return TIPOS_PERMISO.has(tipo) ? { ...resto, permisoTipo: tipo as PermisoTipo } : resto;
}

export interface ResumenViabilidad {
  ok: number;
  revisar: number;
  no: number;
  sinValorar: number;
  total: number;
  nivel: "neutro" | "verde" | "ambar" | "rojo";
}

export function resumenViabilidad(techScout: unknown): ResumenViabilidad {
  const { checks } = leerTechScout(techScout);
  const valores = CHECKS_VIABILIDAD.map(({ id }) => checks[id]);
  const ok = valores.filter((v) => v === "ok").length;
  const revisar = valores.filter((v) => v === "revisar").length;
  const no = valores.filter((v) => v === "no").length;
  const total = CHECKS_VIABILIDAD.length;
  const sinValorar = total - ok - revisar - no;
  const nivel = no > 0 ? "rojo" : ok + revisar + no === 0 ? "neutro" : revisar > 0 || sinValorar > 0 ? "ambar" : "verde";
  return { ok, revisar, no, sinValorar, total, nivel };
}

// ---------- Duplicar como sub-set ----------

/** Lo que se hereda de la localización origen al crear un sub-set: emplazamiento y logística base. */
export interface BaseSubset {
  tipoEspacio: string;
  estilo: string | null;
  direccion: string;
  municipio: string;
  distritoBarrio: string | null;
  latitud: number;
  longitud: number;
  potenciaElectricaKw: number | null;
  galiboCamionesM: number | null;
  espacioBaseProd: boolean;
  tomaAgua: boolean;
  esZbedepCentro: boolean;
  orientacionLuz?: string | null;
}

/**
 * Claves de gestión que SÍ se copian a un sub-set: datos del emplazamiento y de logística base.
 * Fuera quedan fotos, pies, contactos, tarifas, permisos, notas internas, checklist y verificación:
 * el sub-set arranca limpio de lo que pertenece al decorado y no al lugar.
 */
export const GESTION_HEREDADA = [
  "ambito", "accesoCarga", "categoriaFiscal", "orientacionFachada", "ubicacionPendiente", "entorno",
  "cargaDescarga", "vehiculosTecnicos", "parkingBase", "camionesOk", "corrienteDisponible", "silencioControlable",
] as const;

export function construirSubset(
  origen: { id: string; nombre: string } & BaseSubset,
  gestionOrigen: Partial<GestionLocalizacion> | undefined,
  nombreSubset: string,
  fotoRelleno: string,
): { datos: BaseSubset & { nombre: string; fotos: string[] }; gestion: Partial<GestionLocalizacion> } {
  const nombre = nombreSubset.trim() || `${origen.nombre} · Sub-set`;
  const heredada: Record<string, unknown> = {};
  const fuente = (gestionOrigen ?? {}) as Record<string, unknown>;
  for (const clave of GESTION_HEREDADA) if (fuente[clave] !== undefined) heredada[clave] = fuente[clave];
  const gestion: Partial<GestionLocalizacion> = { ...heredada, estimado: true, verificacion: "estimado", subsetDe: origen.id };
  return {
    datos: {
      nombre,
      tipoEspacio: origen.tipoEspacio,
      estilo: origen.estilo,
      direccion: origen.direccion,
      municipio: origen.municipio,
      distritoBarrio: origen.distritoBarrio,
      latitud: origen.latitud,
      longitud: origen.longitud,
      potenciaElectricaKw: origen.potenciaElectricaKw,
      galiboCamionesM: origen.galiboCamionesM,
      espacioBaseProd: origen.espacioBaseProd,
      tomaAgua: origen.tomaAgua,
      esZbedepCentro: origen.esZbedepCentro,
      ...(origen.orientacionLuz !== undefined ? { orientacionLuz: origen.orientacionLuz } : {}),
      fotos: [fotoRelleno],
    },
    gestion,
  };
}
