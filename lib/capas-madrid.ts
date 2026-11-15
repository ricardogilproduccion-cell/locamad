// Geometrías APROXIMADAS de las capas cartográficas de rodaje en Madrid ([latitud, longitud]).
// Son trazados orientativos para planificación; no sustituyen a la cartografía oficial del Ayuntamiento.

export type PuntoMapa = [number, number];

// Distrito Centro / ZBEDEP: Alberto Aguilera, Carranza, Sagasta, Génova, Paseo del Prado,
// Rondas de Atocha, Valencia, Toledo y Segovia, Bailén y Princesa.
export const PERIMETRO_ZBEDEP_CENTRO: PuntoMapa[] = [
  [40.426, -3.714], // Princesa / Plaza de España (oeste)
  [40.4283, -3.7095], // Alberto Aguilera
  [40.4287, -3.704], // Carranza
  [40.4283, -3.7], // Sagasta
  [40.4268, -3.6945], // Alonso Martínez
  [40.4255, -3.69], // Génova / Colón
  [40.4225, -3.6905], // Paseo de Recoletos
  [40.416, -3.6908], // Paseo del Prado
  [40.409, -3.691],
  [40.4066, -3.691], // Atocha
  [40.405, -3.699], // Ronda de Atocha
  [40.404, -3.7016], // Glorieta de Embajadores (Ronda de Valencia)
  [40.4055, -3.7075],
  [40.407, -3.7115], // Ronda de Toledo / Puerta de Toledo
  [40.41, -3.718], // Ronda de Segovia
  [40.4135, -3.7235], // Puente de Segovia
  [40.417, -3.721], // Bailén
  [40.421, -3.717],
  [40.4238, -3.7155],
];

// Anillo aproximado de la M-30 (Calle 30).
export const ANILLO_M30: PuntoMapa[] = [
  [40.477, -3.693],
  [40.472, -3.67],
  [40.456, -3.659],
  [40.438, -3.654],
  [40.42, -3.656],
  [40.4, -3.662],
  [40.388, -3.673],
  [40.379, -3.697],
  [40.388, -3.715],
  [40.4, -3.729],
  [40.415, -3.736],
  [40.435, -3.734],
  [40.452, -3.724],
  [40.469, -3.712],
];

export interface ZonaVerde {
  id: string;
  nombre: string;
  tipo: "poligono" | "circulo" | "linea";
  puntos?: PuntoMapa[];
  centro?: PuntoMapa;
  radioM?: number;
}

export const ZONAS_VERDES: ZonaVerde[] = [
  {
    id: "retiro",
    nombre: "Parque de El Retiro",
    tipo: "poligono",
    puntos: [
      [40.4215, -3.689],
      [40.422, -3.677],
      [40.413, -3.6745],
      [40.4085, -3.679],
      [40.4085, -3.687],
      [40.412, -3.691],
    ],
  },
  {
    id: "oeste",
    nombre: "Parque del Oeste",
    tipo: "poligono",
    puntos: [
      [40.435, -3.719],
      [40.4355, -3.723],
      [40.43, -3.729],
      [40.427, -3.7255],
      [40.43, -3.72],
    ],
  },
  {
    id: "casa-campo",
    nombre: "Casa de Campo",
    tipo: "poligono",
    puntos: [
      [40.437, -3.742],
      [40.433, -3.76],
      [40.417, -3.772],
      [40.406, -3.758],
      [40.411, -3.743],
      [40.423, -3.737],
    ],
  },
  {
    id: "madrid-rio",
    nombre: "Madrid Río",
    tipo: "linea",
    puntos: [
      [40.439, -3.7345],
      [40.431, -3.729],
      [40.421, -3.7255],
      [40.4143, -3.724],
      [40.404, -3.726],
      [40.3985, -3.719],
      [40.394, -3.712],
      [40.391, -3.703],
    ],
  },
  {
    id: "quinta-molinos",
    nombre: "Quinta de los Molinos",
    tipo: "circulo",
    centro: [40.448, -3.6415],
    radioM: 320,
  },
];

export const TEXTO_ZBEDEP =
  "ZBEDEP Distrito Centro: Requiere tramitación previa de matrículas (5-7 días hábiles) y restricciones a vehículos sin distintivo";
export const TEXTO_M30 =
  "Anillo M-30 (aprox.): interior = categoría fiscal 1ª/2ª y zona SER de estacionamiento regulado; exterior = categoría 3ª";
export const TEXTO_PARQUES =
  "Área de Medio Ambiente / Patrimonio: Requiere autorización específica de Parques y Jardines y tasas diferenciadas";
