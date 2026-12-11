// Filtros avanzados de producción y búsqueda rápida (Ctrl K): estado del permiso, requisitos logísticos (gálibo, kW, base,
// ZBEDEP) y verificación por departamento. Lógica pura y con pruebas; la interfaz solo decide qué mostrar.
//
// Privacidad: el estado del permiso es información INTERNA. Sin `interno`, esos criterios no se aplican ni se interpretan
// (quien solo consulta no puede deducir el estado de un permiso filtrando por él).
import { DEPARTAMENTOS_SCOUTING, NIVELES_VERIFICACION, nivelVerificacion, type GestionLocalizacion, type NivelVerificacion } from "./gestion-localizacion";
import { permisoEstadoValido } from "./propiedad-permisos";
import { evaluarTramite, permisoResuelto, tramiteSegunPermiso } from "./tramite-permiso";

export type PermisoFiltro = "aprobado" | "pendiente" | "en_tramite" | "condicionado" | "denegado" | "sin_registrar" | "vencido" | "con_aviso";

export const PERMISO_FILTROS: ReadonlyArray<{ id: PermisoFiltro; etiqueta: string; ayuda: string }> = [
  { id: "aprobado", etiqueta: "Permiso aprobado", ayuda: "Permiso de rodaje concedido" },
  { id: "pendiente", etiqueta: "Permiso pendiente", ayuda: "Pendiente de presentar o en trámite" },
  { id: "en_tramite", etiqueta: "En trámite", ayuda: "Presentado y esperando respuesta" },
  { id: "condicionado", etiqueta: "Condicionado", ayuda: "Concedido con condiciones" },
  { id: "denegado", etiqueta: "Denegado", ayuda: "Permiso denegado" },
  { id: "sin_registrar", etiqueta: "Sin registrar", ayuda: "Todavía no hay permiso anotado" },
  { id: "con_aviso", etiqueta: "Con aviso de plazo", ayuda: "Trámite pendiente, urgente o fuera de plazo" },
  { id: "vencido", etiqueta: "Fuera de plazo", ayuda: "Fecha límite de tramitación superada" },
];

export interface CriteriosProduccion {
  permisos: PermisoFiltro[];
  /** Altura libre mínima en metros. Las localizaciones sin gálibo medido se mantienen (no se sabe que fallen). */
  galiboMin: number | null;
  potenciaMin: number | null;
  base: boolean;
  zbedep: "con" | "sin" | null;
  verificacion: NivelVerificacion[];
  departamentos: string[];
}

export const CRITERIOS_VACIOS: CriteriosProduccion = { permisos: [], galiboMin: null, potenciaMin: null, base: false, zbedep: null, verificacion: [], departamentos: [] };

export interface DatosFiltrables {
  esZbedepCentro?: boolean;
  espacioBaseProd?: boolean;
  galiboCamionesM?: number | null;
  potenciaElectricaKw?: number | null;
  gestion?: Partial<GestionLocalizacion>;
}

/** Hoy en Madrid (YYYY-MM-DD) para evaluar plazos; se puede fijar en las pruebas. */
function cumplePermiso(filtro: PermisoFiltro, gestion: Partial<GestionLocalizacion> | undefined, hoy?: string): boolean {
  const estado = permisoEstadoValido(gestion?.permisoEstado);
  switch (filtro) {
    case "aprobado": return estado === "APROBADO";
    case "pendiente": return estado === "PENDIENTE" || estado === "EN_TRAMITE";
    case "en_tramite": return estado === "EN_TRAMITE";
    case "condicionado": return estado === "CONDICIONADO";
    case "denegado": return estado === "DENEGADO";
    case "sin_registrar": return estado === null;
    case "con_aviso": return evaluarTramite(tramiteSegunPermiso(gestion), hoy).requiereAtencion;
    case "vencido": return permisoResuelto(gestion) === null && evaluarTramite(gestion?.tramite, hoy).nivel === "vencido";
  }
}

export const hayCriterios = (c: CriteriosProduccion) =>
  c.permisos.length > 0 || c.galiboMin !== null || c.potenciaMin !== null || c.base || c.zbedep !== null || c.verificacion.length > 0 || c.departamentos.length > 0;

/** ¿Cumple la localización todos los criterios activos? (dentro de cada grupo de opciones basta una: «o»). */
export function cumpleCriterios(datos: DatosFiltrables, criterios: CriteriosProduccion, opciones: { interno: boolean; hoy?: string }): boolean {
  if (criterios.permisos.length > 0 && opciones.interno && !criterios.permisos.some((p) => cumplePermiso(p, datos.gestion, opciones.hoy))) return false;
  if (criterios.galiboMin !== null && datos.galiboCamionesM != null && datos.galiboCamionesM < criterios.galiboMin) return false;
  if (criterios.potenciaMin !== null && (datos.potenciaElectricaKw ?? 0) < criterios.potenciaMin) return false;
  if (criterios.base && !datos.espacioBaseProd) return false;
  if (criterios.zbedep === "con" && !datos.esZbedepCentro) return false;
  if (criterios.zbedep === "sin" && datos.esZbedepCentro) return false;
  if (criterios.verificacion.length > 0 && !criterios.verificacion.includes(nivelVerificacion(datos.gestion?.verificacion))) return false;
  if (criterios.departamentos.length > 0) {
    const marcados = datos.gestion?.departamentos ?? [];
    if (!criterios.departamentos.some((d) => marcados.includes(d))) return false;
  }
  return true;
}

// ---------------------------------------------------------------- Ctrl K: consulta con filtros
const sinAcentos = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const ALIAS_PERMISO: Record<string, PermisoFiltro> = {
  aprobado: "aprobado", aprobada: "aprobado", ok: "aprobado", concedido: "aprobado",
  pendiente: "pendiente", pendientes: "pendiente",
  tramite: "en_tramite", tramitando: "en_tramite", entramite: "en_tramite", en_tramite: "en_tramite",
  condicionado: "condicionado", condiciones: "condicionado",
  denegado: "denegado", denegada: "denegado", rechazado: "denegado",
  sin: "sin_registrar", sinregistrar: "sin_registrar", sin_registrar: "sin_registrar", vacio: "sin_registrar",
  vencido: "vencido", caducado: "vencido", caduca: "vencido", fuera: "vencido",
  aviso: "con_aviso", alerta: "con_aviso", urgente: "con_aviso",
};
const ALIAS_VERIFICACION: Record<string, NivelVerificacion> = {
  estimado: "estimado", escritorio: "estimado", pendiente: "estimado",
  visitado: "visitado", visita: "visitado",
  verificado: "verificado", set: "verificado", verificada: "verificado",
};
const CLAVES_PERMISO = new Set(["permiso", "permisos", "perm"]);
const CLAVES_GALIBO = new Set(["galibo", "altura"]);
const CLAVES_POTENCIA = new Set(["kw", "potencia", "electricidad"]);
const CLAVES_VERIFICACION = new Set(["verificacion", "verif", "ver"]);
const CLAVES_DEPARTAMENTO = new Set(["departamento", "depto", "dep", "dpto"]);
const AFIRMATIVO = new Set(["si", "s", "true", "1", "con", "yes", "y"]);
const NEGATIVO = new Set(["no", "n", "false", "0", "sin"]);

const numero = (valor: string): number | null => {
  const limpio = valor.replace(",", ".").replace(/(m|mts?|kw|kv?a)$/i, "").trim();
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isFinite(n) && n >= 0 && n <= 10_000 ? n : null;
};

export interface Interpretacion {
  /** Texto libre que queda tras quitar los filtros reconocidos. */
  texto: string;
  criterios: CriteriosProduccion;
  /** Una etiqueta legible por cada filtro reconocido (para mostrarlo como chip). */
  etiquetas: string[];
}

const unico = <T,>(lista: T[], valor: T) => (lista.includes(valor) ? lista : [...lista, valor]);

/**
 * Separa de lo escrito los filtros con formato `clave:valor` (permiso:pendiente, galibo:4, kw:30, base:si, zbedep:si|no,
 * sin:zbedep, verif:verificado, depto:arte) del texto libre. Lo que no se reconoce se conserva como texto.
 */
export function interpretarConsulta(entrada: string, opciones: { interno: boolean }): Interpretacion {
  let criterios: CriteriosProduccion = { ...CRITERIOS_VACIOS, permisos: [], verificacion: [], departamentos: [] };
  const etiquetas: string[] = [];
  const resto: string[] = [];

  for (const bruto of entrada.trim().split(/\s+/).filter(Boolean)) {
    const m = /^([^:=<>]+?)\s*(?:>=|=>|>|:|=)\s*(.+)$/.exec(bruto);
    if (!m) {
      resto.push(bruto);
      continue;
    }
    const clave = sinAcentos(m[1]);
    const valor = sinAcentos(m[2]);
    let reconocido = false;

    if (CLAVES_PERMISO.has(clave) && opciones.interno) {
      const filtro = ALIAS_PERMISO[valor];
      if (filtro) {
        criterios = { ...criterios, permisos: unico(criterios.permisos, filtro) };
        etiquetas.push(`Permiso: ${PERMISO_FILTROS.find((p) => p.id === filtro)?.etiqueta.toLowerCase().replace(/^permiso /, "")}`);
        reconocido = true;
      }
    } else if (CLAVES_GALIBO.has(clave)) {
      const n = numero(valor);
      if (n !== null) {
        criterios = { ...criterios, galiboMin: n };
        etiquetas.push(`Gálibo ≥ ${n} m`);
        reconocido = true;
      }
    } else if (CLAVES_POTENCIA.has(clave)) {
      const n = numero(valor);
      if (n !== null) {
        criterios = { ...criterios, potenciaMin: n };
        etiquetas.push(`≥ ${n} kW`);
        reconocido = true;
      }
    } else if (clave === "base" || clave === "baseprod") {
      if (AFIRMATIVO.has(valor)) { criterios = { ...criterios, base: true }; etiquetas.push("Base de producción"); reconocido = true; }
    } else if (clave === "zbedep") {
      if (AFIRMATIVO.has(valor)) { criterios = { ...criterios, zbedep: "con" }; etiquetas.push("ZBEDEP Centro"); reconocido = true; }
      else if (NEGATIVO.has(valor)) { criterios = { ...criterios, zbedep: "sin" }; etiquetas.push("Sin ZBEDEP Centro"); reconocido = true; }
    } else if (clave === "sin" && valor === "zbedep") {
      criterios = { ...criterios, zbedep: "sin" };
      etiquetas.push("Sin ZBEDEP Centro");
      reconocido = true;
    } else if (CLAVES_VERIFICACION.has(clave)) {
      const nivel = ALIAS_VERIFICACION[valor];
      if (nivel) {
        criterios = { ...criterios, verificacion: unico(criterios.verificacion, nivel) };
        etiquetas.push(`Verificación: ${NIVELES_VERIFICACION.find((n) => n.id === nivel)?.corta.split(" / ")[0].toLowerCase()}`);
        reconocido = true;
      }
    } else if (CLAVES_DEPARTAMENTO.has(clave)) {
      const depto = DEPARTAMENTOS_SCOUTING.find((d) => sinAcentos(d).startsWith(valor) && valor.length >= 2);
      if (depto) {
        criterios = { ...criterios, departamentos: unico(criterios.departamentos, depto) };
        etiquetas.push(`Departamento: ${depto}`);
        reconocido = true;
      }
    }
    if (!reconocido) resto.push(bruto);
  }
  return { texto: resto.join(" "), criterios, etiquetas };
}

/** Atajos que la paleta ofrece como chips (los permisos solo para el equipo de gestión). */
export function atajosFiltro(interno: boolean): string[] {
  return [
    ...(interno ? ["permiso:pendiente", "permiso:aprobado", "permiso:vencido"] : []),
    "galibo:4",
    "kw:30",
    "base:si",
    "zbedep:si",
    "zbedep:no",
    "verif:verificado",
    "verif:visitado",
  ];
}
