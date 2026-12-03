// Control económico de una localización: tarifa base por jornada (la de siempre), tasas y ocupación de vía pública,
// fianza y costes extra. Son DATOS INTERNOS de producción: viven en locations.extra.gestion.costes, no están en ninguna lista
// blanca de salida y nunca llegan a invitados, ?vista=cliente ni al Dossier de cliente. Lógica pura.
import { parseImporte } from "./gestion-localizacion";

export interface CostesLocalizacion {
  /** Tasas y ocupación de vía pública (importe real, € ). */
  tasas?: string;
  /** Fianza a depositar. No es un coste: se devuelve, pero inmoviliza liquidez. */
  fianza?: string;
  /** Costes extra de localización (limpieza, seguridad, vigilante, daños…). */
  extra?: string;
  extraConcepto?: string;
}

export const CAMPOS_IMPORTE = ["tasas", "fianza", "extra"] as const;
export type CampoImporte = (typeof CAMPOS_IMPORTE)[number];
export const MAX_CONCEPTO = 80;
const MAX_IMPORTE = 100_000_000;

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === "object" && valor !== null && !Array.isArray(valor);

/** Solo importes válidos (número no negativo y razonable) y concepto recortado. */
export function leerCostes(valor: unknown): CostesLocalizacion {
  if (!esObjeto(valor)) return {};
  const salida: CostesLocalizacion = {};
  for (const campo of CAMPOS_IMPORTE) {
    const bruto = valor[campo];
    const texto = typeof bruto === "number" ? String(bruto) : typeof bruto === "string" ? bruto.trim() : "";
    const numero = parseImporte(texto);
    if (numero !== null && numero <= MAX_IMPORTE) salida[campo] = texto;
  }
  if (typeof valor.extraConcepto === "string" && valor.extraConcepto.trim()) salida.extraConcepto = valor.extraConcepto.trim().slice(0, MAX_CONCEPTO);
  return salida;
}

/** Aplica un cambio. Mientras se escribe se admite un texto a medias («12,»): se normaliza solo al leer. */
export function conCoste(actual: unknown, campo: CampoImporte | "extraConcepto", texto: string): CostesLocalizacion {
  const base = { ...(esObjeto(actual) ? actual : {}) } as Record<string, unknown>;
  if (texto === "") delete base[campo];
  else base[campo] = campo === "extraConcepto" ? texto.slice(0, MAX_CONCEPTO) : texto.replace(",", ".");
  return base as CostesLocalizacion;
}

export const importe = (texto: string | undefined) => parseImporte(texto) ?? 0;

export interface EntradaCoste {
  tarifaRodaje: number | null;
  tarifaMontaje: number | null;
  jornadasRodaje: number;
  jornadasMontaje: number;
  costes: unknown;
}

export interface DesgloseCoste {
  tarifaJornada: number | null;
  jornadasRodaje: number;
  alquilerRodaje: number;
  alquilerMontaje: number;
  tasas: number;
  extra: number;
  /** Alquileres + tasas + extras. Sin la fianza. */
  coste: number;
  fianza: number;
  /** Sin ninguna tarifa de rodaje ni de montaje: el coste está incompleto. */
  sinTarifa: boolean;
}

export function desgloseCoste(entrada: EntradaCoste): DesgloseCoste {
  const costes = leerCostes(entrada.costes);
  const alquilerRodaje = (entrada.tarifaRodaje ?? 0) * entrada.jornadasRodaje;
  const alquilerMontaje = (entrada.tarifaMontaje ?? 0) * entrada.jornadasMontaje;
  const tasas = importe(costes.tasas);
  const extra = importe(costes.extra);
  return {
    tarifaJornada: entrada.tarifaRodaje,
    jornadasRodaje: entrada.jornadasRodaje,
    alquilerRodaje,
    alquilerMontaje,
    tasas,
    extra,
    coste: alquilerRodaje + alquilerMontaje + tasas + extra,
    fianza: importe(costes.fianza),
    sinTarifa: entrada.tarifaRodaje === null && entrada.tarifaMontaje === null,
  };
}

export type GrupoEconomico = "aprobadas" | "enGestion";

/** Aprobadas y contratadas cuentan como comprometidas; propuestas y en gestión, como en valoración. Las descartadas, no. */
export const grupoEconomico = (estado: string): GrupoEconomico | null =>
  estado === "APROBADA" || estado === "CONTRATADA" ? "aprobadas" : estado === "PENDIENTE" || estado === "PROPUESTA" ? "enGestion" : null;

export interface TotalGrupo {
  n: number;
  coste: number;
  tasas: number;
  extra: number;
  fianza: number;
  sinTarifa: number;
}

export interface ResumenEconomicoProyecto {
  aprobadas: TotalGrupo;
  enGestion: TotalGrupo;
  total: TotalGrupo;
}

const vacio = (): TotalGrupo => ({ n: 0, coste: 0, tasas: 0, extra: 0, fianza: 0, sinTarifa: 0 });

export function resumenEconomicoProyecto(entradas: readonly { estado: string; desglose: DesgloseCoste }[]): ResumenEconomicoProyecto {
  const resumen: ResumenEconomicoProyecto = { aprobadas: vacio(), enGestion: vacio(), total: vacio() };
  for (const { estado, desglose } of entradas) {
    const grupo = grupoEconomico(estado);
    if (!grupo) continue;
    for (const destino of [resumen[grupo], resumen.total]) {
      destino.n += 1;
      destino.coste += desglose.coste;
      destino.tasas += desglose.tasas;
      destino.extra += desglose.extra;
      destino.fianza += desglose.fianza;
      if (desglose.sinTarifa) destino.sinTarifa += 1;
    }
  }
  return resumen;
}
