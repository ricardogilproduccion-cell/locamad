// Portada de una ficha sin fotografía: elige la silueta arquitectónica según el tipo de espacio.
// Es puro (sin React) para poder probarlo; el dibujo vive en app/components/PortadaArquitectonica.tsx.

export type TipologiaPortada = "patio" | "azotea" | "industrial" | "comercio" | "vivienda" | "institucional" | "calle" | "parque" | "generica";

const sinTildes = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const REGLAS: ReadonlyArray<{ tipologia: TipologiaPortada; patron: RegExp }> = [
  { tipologia: "azotea", patron: /azotea|atico|terraza|mirador|rooftop/ },
  { tipologia: "patio", patron: /patio|claustro|jardin interior|corrala|palacio|palacete/ },
  { tipologia: "industrial", patron: /nave|industrial|fabrica|taller|almacen|garaje|parking|aparcamiento|hangar|matadero/ },
  { tipologia: "comercio", patron: /comerci|tienda|bar\b|cafe|restaurante|farmacia|hostel|local|mercado|taberna|cine|teatro|hotel|libreria/ },
  { tipologia: "institucional", patron: /comisaria|juzgado|hospital|clinica|colegio|escuela|universidad|biblioteca|museo|iglesia|ayuntamiento|oficina|institu|estacion|metro|banco|cuartel|carcel/ },
  { tipologia: "vivienda", patron: /vivienda|piso|casa|apartamento|loft|chalet|duplex|residen/ },
  { tipologia: "parque", patron: /parque|jardin|plaza|bosque|rio|campo|estanque/ },
  { tipologia: "calle", patron: /calle|via\b|avenida|paseo|callejon|puente|esquina|exterior|ronda/ },
];

/** Tipología de portada para una categoría (y, si la categoría no basta, el nombre). Nunca falla: devuelve "generica". */
export function tipologiaPortada(categoria: string | null | undefined, nombre: string | null | undefined = ""): TipologiaPortada {
  const porCategoria = sinTildes(categoria ?? "");
  const porNombre = sinTildes(nombre ?? "");
  const regla = REGLAS.find((r) => r.patron.test(porCategoria)) ?? REGLAS.find((r) => r.patron.test(porNombre));
  return regla?.tipologia ?? "generica";
}

export const NOMBRE_TIPOLOGIA: Record<TipologiaPortada, string> = {
  patio: "Patio",
  azotea: "Azotea",
  industrial: "Industrial",
  comercio: "Comercio",
  vivienda: "Vivienda",
  institucional: "Institucional",
  calle: "Calle",
  parque: "Parque",
  generica: "Localización",
};
