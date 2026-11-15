// Valores técnicos iniciales ESTIMADOS según el tipo de lugar. Son una hipótesis de trabajo
// para el scouting: deben revisarse y ajustarse al visitar la localización.

export const ETIQUETA_ESTIMADO = "(Estimado - revisar en scouting)";

export interface EstimacionTecnica {
  galiboCamionesM: number | null; // null = sin límite de altura
  potenciaElectricaKw: number;
  espacioBaseProd: boolean;
  tomaAgua: boolean;
  ambito: "Interior" | "Exterior" | "Mixto";
  motivo: string;
}

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const REGLAS: Array<{ patron: RegExp; valores: EstimacionTecnica }> = [
  {
    patron: /nave|industrial|fabrica|almacen|taller|poligono/,
    valores: { galiboCamionesM: 4.5, potenciaElectricaKw: 50, espacioBaseProd: true, tomaAgua: true, ambito: "Mixto", motivo: "Nave / industrial" },
  },
  {
    patron: /estacion|aparcamiento|parking|tunel|gasolinera/,
    valores: { galiboCamionesM: 2.4, potenciaElectricaKw: 30, espacioBaseProd: false, tomaAgua: false, ambito: "Mixto", motivo: "Estación / parking" },
  },
  {
    patron: /via publica|exterior|plaza|calle|pasaje|escalinata|viaducto|mirador|paseo|parque/,
    valores: { galiboCamionesM: null, potenciaElectricaKw: 0, espacioBaseProd: false, tomaAgua: false, ambito: "Exterior", motivo: "Vía pública / plaza (requiere permiso de ocupación)" },
  },
  {
    patron: /institucional|ministerio|facultad|universidad|oficina|cultural/,
    valores: { galiboCamionesM: 4, potenciaElectricaKw: 50, espacioBaseProd: true, tomaAgua: true, ambito: "Mixto", motivo: "Institucional" },
  },
  {
    patron: /palacete|palacio|embajada|teatro|biblioteca|historic|clasico/,
    valores: { galiboCamionesM: 3.5, potenciaElectricaKw: 30, espacioBaseProd: false, tomaAgua: true, ambito: "Interior", motivo: "Palacete / histórico" },
  },
  {
    patron: /local|comercial|taberna|bar|cafe|restaurante|hosteleria|tienda/,
    valores: { galiboCamionesM: 3.2, potenciaElectricaKw: 15, espacioBaseProd: false, tomaAgua: true, ambito: "Interior", motivo: "Local / hostelería" },
  },
];

// Devuelve null si el tipo no se reconoce (no se estima nada).
export function estimarDatosTecnicos(tipoEspacio: string, nombre = ""): EstimacionTecnica | null {
  // Se prioriza el tipo de espacio; el nombre solo desempata cuando el tipo es genérico.
  const porTipo = sinTildes(tipoEspacio);
  const regla =
    REGLAS.find((candidata) => candidata.patron.test(porTipo)) ??
    REGLAS.find((candidata) => candidata.patron.test(sinTildes(nombre)));
  return regla ? regla.valores : null;
}
