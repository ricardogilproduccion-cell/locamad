// Datos de gestión de una localización que solo viven en el navegador (localStorage).

export type NivelSonido = "optimo" | "medio" | "complejo";
export type NivelEpoca = "limpio" | "leve" | "dificil";
export type AmbitoEspacio = "Interior" | "Exterior" | "Mixto";
export type CategoriaFiscal = 1 | 2 | 3;

export interface GestionLocalizacion {
  contacto: string;
  telefono: string;
  tarifaRodaje: string;
  tarifaMontaje: string;
  seguro: string;
  horario: string;
  sonido: NivelSonido | "";
  epoca: NivelEpoca | "";
  ambito: AmbitoEspacio | "";
  accesoCarga: boolean;
  categoriaFiscal: CategoriaFiscal;
  // Datos técnicos inferidos automáticamente al guardar desde internet (pendientes de revisar).
  estimado: boolean;
}

export type TonoSemaforo = "verde" | "ambar" | "rojo";

export const clasesTonoSemaforo: Record<TonoSemaforo, string> = {
  verde: "bg-[#e1f0e5] text-[#2c6b44]",
  ambar: "bg-[#fbf0d2] text-[#8a6410]",
  rojo: "bg-[#f1e3e0] text-[#9a4338]",
};

export const OPCIONES_SONIDO: ReadonlyArray<{ id: NivelSonido; etiqueta: string; corta: string; tono: TonoSemaforo }> = [
  { id: "optimo", etiqueta: "Óptimo (silencioso)", corta: "Sonido óptimo", tono: "verde" },
  { id: "medio", etiqueta: "Medio (tráfico moderado)", corta: "Sonido medio", tono: "ambar" },
  { id: "complejo", etiqueta: "Complejo (arteria principal, terrazas o ruta aérea)", corta: "Sonido complejo", tono: "rojo" },
];

export const OPCIONES_EPOCA: ReadonlyArray<{ id: NivelEpoca; etiqueta: string; corta: string; tono: TonoSemaforo }> = [
  { id: "limpio", etiqueta: "Limpio (sin elementos modernos)", corta: "Época limpia", tono: "verde" },
  {
    id: "leve",
    etiqueta: "Requiere intervención leve (retirada de señales, bolardos o contenedores)",
    corta: "Época: intervención leve",
    tono: "ambar",
  },
  { id: "dificil", etiqueta: "Difícil (mobiliario moderno fijo)", corta: "Época difícil", tono: "rojo" },
];

export const SEGUROS_RC = ["600.000 €", "1.200.000 €"] as const;

export const formatoEuros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

export function parseImporte(valor: string | undefined) {
  if (!valor?.trim()) return null;
  const numero = Number(valor);
  return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

export const esMapaDeObjetos = <T extends object>(valor: unknown): valor is Record<string, Partial<T>> =>
  typeof valor === "object" &&
  valor !== null &&
  !Array.isArray(valor) &&
  Object.values(valor).every((item) => typeof item === "object" && item !== null && !Array.isArray(item));
