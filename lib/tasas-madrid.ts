/**
 * Estimación orientativa de tasas municipales de ocupación de vía pública
 * (Ordenanza Fiscal, Ayuntamiento de Madrid). Contrastar con la liquidación oficial antes de presupuestar.
 */

export type CategoriaFiscal = 1 | 2 | 3;
export type CorteCarril = "ninguno" | "intermitente" | "total";

export const TASA_BASE_EXPEDIENTE_EUR = 48;
export const TARIFA_M_DIA_EUR: Record<CategoriaFiscal, number> = { 1: 1.65, 2: 1.2, 3: 0.85 };
// Suplemento orientativo por día de corte (no fijado en la ordenanza consultada: ajustar aquí).
export const SUPLEMENTO_CORTE_DIA_EUR: Record<CorteCarril, number> = { ninguno: 0, intermitente: 40, total: 90 };

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function categoriaFiscalPorDistrito(localizacion: {
  distritoBarrio: string | null;
  esZbedepCentro: boolean;
}): CategoriaFiscal {
  const distrito = sinTildes(localizacion.distritoBarrio ?? "");
  if (
    localizacion.esZbedepCentro ||
    /centro|salamanca|chamberi|palacio|embajadores|cortes|justicia|universidad|\bsol\b/.test(distrito)
  ) {
    return 1;
  }
  if (/arganzuela|retiro|tetuan|chamartin/.test(distrito)) return 2;
  return 3;
}

export interface DesgloseTasas {
  tasaBase: number;
  reserva: number;
  suplementoCorte: number;
  total: number;
}

export function calcularTasasOcupacion(entrada: {
  metros: number;
  jornadas: number;
  categoria: CategoriaFiscal;
  corte: CorteCarril;
}): DesgloseTasas {
  const { metros, jornadas, categoria, corte } = entrada;
  const tasaBase = metros > 0 ? TASA_BASE_EXPEDIENTE_EUR : 0;
  const reserva = metros * TARIFA_M_DIA_EUR[categoria] * jornadas;
  const suplementoCorte = metros > 0 ? SUPLEMENTO_CORTE_DIA_EUR[corte] * jornadas : 0;
  return { tasaBase, reserva, suplementoCorte, total: tasaBase + reserva + suplementoCorte };
}
