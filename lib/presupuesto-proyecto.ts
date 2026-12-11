import { parseImporte } from "./gestion-localizacion";
import { desgloseCoste } from "./costes-localizacion";
import { calcularPlazo, detectarCondiciones, motivoPlazo, type MotivoPlazo, type ResultadoPlazo } from "./plazos-tramitacion";
import { situacionPermiso } from "./tramite-permiso";
import type { GestionLocalizacion } from "./gestion-localizacion";
import { calcularTasasOcupacion, categoriaFiscalPorDistrito, type CategoriaFiscal, type CorteCarril, type DesgloseTasas } from "./tasas-madrid";

/** Datos de la localización que intervienen en el presupuesto y en los plazos. */
export interface EntradaPresupuesto {
  id: string;
  nombre: string;
  estado: string;
  tipoEspacio: string;
  distritoBarrio: string | null;
  esZbedepCentro: boolean;
  afeccionTrafico: string | null;
  /** Metros lineales de reserva de vía pública ya calculados para la localización. */
  metrosReserva: number;
  /** Jornadas de rodaje previstas en la asignación al proyecto, si existen. */
  jornadasAsignadas: number | null;
}

/** Subconjunto de la gestión local que edita este panel. */
export interface GestionPresupuesto {
  tarifaRodaje?: string;
  tarifaMontaje?: string;
  categoriaFiscal?: CategoriaFiscal;
  fechaRodaje?: string;
  jornadasRodaje?: number;
  jornadasMontaje?: number;
  corteTotal?: boolean;
  parquePatrimonio?: boolean;
  /** Tasas reales, fianza y costes extra (ver lib/costes-localizacion.ts). */
  costes?: unknown;
  /** Estado del permiso: si ya está resuelto, no hay plazo de presentación que vigilar. */
  tramite?: GestionLocalizacion["tramite"];
  permisoEstado?: GestionLocalizacion["permisoEstado"];
}

export interface FilaPresupuesto {
  entrada: EntradaPresupuesto;
  motivo: MotivoPlazo;
  plazo: ResultadoPlazo;
  corteTotal: boolean;
  jornadasRodaje: number;
  jornadasMontaje: number;
  tarifaRodaje: number | null;
  tarifaMontaje: number | null;
  alquilerRodaje: number;
  alquilerMontaje: number;
  alquiler: number;
  categoria: CategoriaFiscal;
  metros: number;
  tasas: DesgloseTasas;
  total: number;
  /** Diferencia respecto a la media del conjunto (se rellena en `resumenPresupuesto`). */
  desviacion: number;
  desviacionPct: number | null;
}

export const MAX_JORNADAS = 60;
const jornadasValidas = (valor: unknown): number | null =>
  typeof valor === "number" && Number.isInteger(valor) && valor >= 0 && valor <= MAX_JORNADAS ? valor : null;

export function calcularFila(entrada: EntradaPresupuesto, gestion: GestionPresupuesto | undefined, hoy?: string): FilaPresupuesto {
  const g = gestion ?? {};
  const motivo = motivoPlazo(entrada, { corteTotal: g.corteTotal, parquePatrimonio: g.parquePatrimonio });
  const calculado = calcularPlazo(motivo, g.fechaRodaje, hoy);
  const permiso = situacionPermiso(g);
  // Los días del plazo legal se conservan: el semáforo del expediente los usa como plazo orientativo.
  const plazo: ResultadoPlazo = permiso === "concedido" || permiso === "denegado" ? { ...calculado, estado: permiso, limite: null, diasHabiles: null } : calculado;
  const corteTotal = g.corteTotal ?? detectarCondiciones(entrada).corteTotal;

  const tarifaRodaje = parseImporte(g.tarifaRodaje);
  const tarifaMontaje = parseImporte(g.tarifaMontaje);
  const jornadasRodaje = jornadasValidas(g.jornadasRodaje) ?? (entrada.jornadasAsignadas && entrada.jornadasAsignadas > 0 ? entrada.jornadasAsignadas : 1);
  const jornadasMontaje = jornadasValidas(g.jornadasMontaje) ?? 1;
  const alquilerRodaje = (tarifaRodaje ?? 0) * jornadasRodaje;
  const alquilerMontaje = (tarifaMontaje ?? 0) * jornadasMontaje;

  const categoria = g.categoriaFiscal ?? categoriaFiscalPorDistrito(entrada);
  const corte: CorteCarril = corteTotal ? "total" : "ninguno";
  // La reserva de vía pública se ocupa durante el montaje, el rodaje y el desmontaje.
  const tasas = calcularTasasOcupacion({ metros: entrada.metrosReserva, jornadas: jornadasRodaje + jornadasMontaje, categoria, corte });

  const alquiler = alquilerRodaje + alquilerMontaje;
  return {
    entrada,
    motivo,
    plazo,
    corteTotal,
    jornadasRodaje,
    jornadasMontaje,
    tarifaRodaje,
    tarifaMontaje,
    alquilerRodaje,
    alquilerMontaje,
    alquiler,
    categoria,
    metros: entrada.metrosReserva,
    tasas,
    total: alquiler + tasas.total,
    desviacion: 0,
    desviacionPct: null,
  };
}

export interface ResumenPresupuesto {
  filas: FilaPresupuesto[];
  totalAlquileres: number;
  totalAlquilerRodaje: number;
  totalAlquilerMontaje: number;
  totalTasas: number;
  total: number;
  media: number;
  /** Total menos el presupuesto previsto (positivo = por encima), o null si no hay objetivo. */
  desviacionObjetivo: number | null;
  sinTarifa: number;
  sinMetros: number;
}

export function resumenPresupuesto(filasBase: FilaPresupuesto[], objetivo: number | null): ResumenPresupuesto {
  const suma = (valor: (fila: FilaPresupuesto) => number) => filasBase.reduce((acumulado, fila) => acumulado + valor(fila), 0);
  const total = suma((f) => f.total);
  const media = filasBase.length > 0 ? total / filasBase.length : 0;
  const filas = filasBase.map((fila) => ({
    ...fila,
    desviacion: fila.total - media,
    desviacionPct: media > 0 ? ((fila.total - media) / media) * 100 : null,
  }));
  return {
    filas,
    totalAlquileres: suma((f) => f.alquiler),
    totalAlquilerRodaje: suma((f) => f.alquilerRodaje),
    totalAlquilerMontaje: suma((f) => f.alquilerMontaje),
    totalTasas: suma((f) => f.tasas.total),
    total,
    media,
    desviacionObjetivo: objetivo !== null ? total - objetivo : null,
    sinTarifa: filasBase.filter((f) => f.tarifaRodaje === null).length,
    sinMetros: filasBase.filter((f) => f.metros <= 0).length,
  };
}

/** Estados incluidos por defecto en el cuadro de mando: aprobadas, contratadas y en gestión. */
export const ESTADOS_PRESUPUESTO = ["APROBADA", "CONTRATADA", "PENDIENTE"] as const;

export interface Compromiso {
  /** Coste (alquileres, tasas y extras) de localizaciones aprobadas o contratadas. */
  comprometido: number;
  /** Coste de propuestas y localizaciones en gestión o valoración. */
  negociacion: number;
  /** Fianzas a depositar (no son coste: se devuelven) de las aprobadas y de las que están en gestión. */
  fianzaComprometida: number;
  fianzaNegociacion: number;
  /** Comprometido más en negociación. */
  total: number;
  aprobadas: number;
  enNegociacion: number;
  /** Sin tarifa por jornada ni de montaje. */
  sinTarifa: number;
  /** Solo con tarifa por hora o bloque: no se puede sumar sin saber cuántas. */
  porHoraOBloque: number;
}

/** Suma las tarifas registradas (tarifa × jornadas, igual que el panel; sin tasas municipales). */
export function resumenCompromiso(entradas: readonly EntradaPresupuesto[], gestion: Record<string, (GestionPresupuesto & { tarifaOtra?: string }) | undefined>): Compromiso {
  const suma: Compromiso = { comprometido: 0, negociacion: 0, fianzaComprometida: 0, fianzaNegociacion: 0, total: 0, aprobadas: 0, enNegociacion: 0, sinTarifa: 0, porHoraOBloque: 0 };
  for (const entrada of entradas) {
    const aprobada = entrada.estado === "APROBADA" || entrada.estado === "CONTRATADA";
    if (!aprobada && entrada.estado !== "PENDIENTE" && entrada.estado !== "PROPUESTA") continue;
    const g = gestion[entrada.id];
    const fila = calcularFila(entrada, g);
    // Alquileres + tasas reales + extras de localización; la fianza se cuenta aparte.
    const desglose = desgloseCoste({ tarifaRodaje: fila.tarifaRodaje, tarifaMontaje: fila.tarifaMontaje, jornadasRodaje: fila.jornadasRodaje, jornadasMontaje: fila.jornadasMontaje, costes: g?.costes });
    if (aprobada) {
      suma.aprobadas += 1;
      suma.comprometido += desglose.coste;
      suma.fianzaComprometida += desglose.fianza;
    } else {
      suma.enNegociacion += 1;
      suma.negociacion += desglose.coste;
      suma.fianzaNegociacion += desglose.fianza;
    }
    if (fila.tarifaRodaje === null && fila.tarifaMontaje === null) {
      if (parseImporte(g?.tarifaOtra) !== null) suma.porHoraOBloque += 1;
      else suma.sinTarifa += 1;
    }
  }
  suma.total = suma.comprometido + suma.negociacion;
  return suma;
}
